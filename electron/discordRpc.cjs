const net = require('net');
const crypto = require('crypto');

// Discord Rich Presence lightweight native IPC bridge (Windows named pipes \\.\pipe\discord-ipc-0..9)
// Zero external dependencies; silently stays idle when Discord is not running.
// Application « DODEX » du portail Discord, la même que pour les comptes. Cet identifiant est public.
const DEFAULT_CLIENT_ID = '1586917174843416755';
const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;

function encodeFrame(op, payload) {
  const data = Buffer.from(JSON.stringify(payload), 'utf8');
  const header = Buffer.alloc(8);
  header.writeInt32LE(op, 0);
  header.writeInt32LE(data.length, 4);
  return Buffer.concat([header, data]);
}

function createDiscordRpc({ clientId = DEFAULT_CLIENT_ID } = {}) {
  let enabled = false;
  let socket = null;
  let connected = false;
  let handshakeReady = false;
  let lastActivity = null;
  let startedAt = Math.floor(Date.now() / 1000);
  let reconnectTimer = null;
  let connecting = false;
  let rxBuffer = Buffer.alloc(0);

  function scheduleReconnect() {
    if (!enabled || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (enabled && !connected && !connecting) {
        connect();
      }
    }, 20000);
  }

  function cleanupSocket() {
    connected = false;
    handshakeReady = false;
    connecting = false;
    rxBuffer = Buffer.alloc(0);
    if (socket) {
      try {
        socket.removeAllListeners();
        socket.destroy();
      } catch {}
      socket = null;
    }
  }

  function sendFrame(op, payload) {
    if (!socket || socket.destroyed) return false;
    try {
      socket.write(encodeFrame(op, payload));
      return true;
    } catch {
      cleanupSocket();
      scheduleReconnect();
      return false;
    }
  }

  function pushActivity(activity) {
    if (!handshakeReady || !socket || socket.destroyed) return;
    const args = activity
      ? {
          pid: process.pid,
          activity: {
            details: String(activity.details || 'DODEX — Compagnon Dofus 3').slice(0, 128),
            state: String(activity.state || 'En aventure sur Dofus 3 Unity').slice(0, 128),
            timestamps: { start: startedAt },
            instance: false,
          },
        }
      : { pid: process.pid, activity: null };

    sendFrame(OP_FRAME, {
      cmd: 'SET_ACTIVITY',
      args,
      nonce: crypto.randomUUID(),
    });
  }

  function onData(chunk) {
    rxBuffer = Buffer.concat([rxBuffer, chunk]);
    while (rxBuffer.length >= 8) {
      const op = rxBuffer.readInt32LE(0);
      const len = rxBuffer.readInt32LE(4);
      if (len < 0 || len > 1024 * 1024) {
        cleanupSocket();
        return;
      }
      if (rxBuffer.length < 8 + len) return;
      const body = rxBuffer.subarray(8, 8 + len).toString('utf8');
      rxBuffer = rxBuffer.subarray(8 + len);

      if (op === OP_CLOSE) {
        cleanupSocket();
        scheduleReconnect();
        return;
      }
      if (op === OP_FRAME) {
        try {
          const msg = JSON.parse(body);
          if (msg.evt === 'READY') {
            handshakeReady = true;
            if (lastActivity) pushActivity(lastActivity);
          }
        } catch {}
      }
    }
  }

  function tryPipe(index) {
    if (!enabled) {
      connecting = false;
      return;
    }
    if (index > 9) {
      connecting = false;
      scheduleReconnect();
      return;
    }
    const pipePath =
      process.platform === 'win32'
        ? `\\\\.\\pipe\\discord-ipc-${index}`
        : `${process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp'}/discord-ipc-${index}`;

    const s = net.createConnection(pipePath);
    let settled = false;

    const fail = () => {
      if (settled) return;
      settled = true;
      try {
        s.destroy();
      } catch {}
      tryPipe(index + 1);
    };

    s.once('error', fail);
    s.once('connect', () => {
      if (settled) return;
      settled = true;
      s.removeListener('error', fail);
      socket = s;
      connected = true;
      connecting = false;

      s.on('data', onData);
      s.on('error', () => {
        cleanupSocket();
        scheduleReconnect();
      });
      s.on('close', () => {
        cleanupSocket();
        scheduleReconnect();
      });

      sendFrame(OP_HANDSHAKE, { v: 1, client_id: clientId });
    });
  }

  function connect() {
    if (!enabled || connected || connecting) return;
    connecting = true;
    tryPipe(0);
  }

  return {
    setEnabled(flag) {
      const next = Boolean(flag);
      if (next === enabled) return this.getStatus();
      enabled = next;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (enabled) {
        startedAt = Math.floor(Date.now() / 1000);
        connect();
      } else {
        if (handshakeReady) pushActivity(null);
        cleanupSocket();
      }
      return this.getStatus();
    },

    setActivity(payload) {
      lastActivity = payload || null;
      if (!enabled) return false;
      if (handshakeReady) {
        pushActivity(lastActivity);
        return true;
      }
      if (!connected && !connecting) connect();
      return false;
    },

    getStatus() {
      return {
        enabled,
        connected: Boolean(enabled && connected && handshakeReady),
      };
    },

    destroy() {
      enabled = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (handshakeReady) pushActivity(null);
      cleanupSocket();
    },
  };
}

module.exports = { createDiscordRpc };
