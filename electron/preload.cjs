const { contextBridge, ipcRenderer } = require('electron');

const unityAssetsBaseUrl = (() => {
  try {
    return ipcRenderer.sendSync('unity:get-assets-url') || '';
  } catch {
    return '';
  }
})();

const appVersion = (() => {
  try {
    return ipcRenderer.sendSync('app:get-version') || 'inconnue';
  } catch {
    return 'inconnue';
  }
})();

contextBridge.exposeInMainWorld('krosmoAPI', {
  isElectron: true,
  appVersion,
  unityAssetsBaseUrl,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  close: () => ipcRenderer.invoke('window:close'),
  hide: () => ipcRenderer.invoke('window:hide'),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('window:set-always-on-top', flag),
  setOpacity: (val) => ipcRenderer.invoke('window:set-opacity', val),
  setZoom: (val) => ipcRenderer.invoke('window:set-zoom', val),
  setMode: (mode) => ipcRenderer.invoke('window:set-mode', mode),
  setHudSizePreset: (preset) => ipcRenderer.invoke('window:set-hud-preset', preset),
  snapHudEdge: (edge) => ipcRenderer.invoke('window:snap-hud-edge', edge),
  setClickThrough: (flag) => ipcRenderer.invoke('window:set-click-through', flag),
  setRespectReducedMotion: (flag) => ipcRenderer.invoke('window:set-respect-motion', flag),
  setMinimizeToTray: (flag) => ipcRenderer.invoke('window:set-minimize-to-tray', flag),
  setDiscordRpcEnabled: (flag) => ipcRenderer.invoke('discord:set-enabled', flag),
  setDiscordActivity: (payload) => ipcRenderer.invoke('discord:set-activity', payload),
  getDiscordRpcStatus: () => ipcRenderer.invoke('discord:get-status'),
  listDofusWindows: () => ipcRenderer.invoke('window:list-dofus'),
  travel: (payload) => ipcRenderer.invoke('travel:execute', payload),
  copyText: (text) => ipcRenderer.invoke('clipboard:copy', text),
  readClipboardText: () => ipcRenderer.invoke('clipboard:read'),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  account: {
    status: () => ipcRenderer.invoke('account:status'),
    signIn: () => ipcRenderer.invoke('account:sign-in'),
    cancelSignIn: () => ipcRenderer.invoke('account:cancel-sign-in'),
    signOut: () => ipcRenderer.invoke('account:sign-out'),
    deleteAccount: () => ipcRenderer.invoke('account:delete'),
    load: (known) => ipcRenderer.invoke('account:load', known),
    store: (payload) => ipcRenderer.invoke('account:store', payload),
  },
  ai: {
    status: () => ipcRenderer.invoke('ai:status'),
    signIn: (options) => ipcRenderer.invoke('ai:sign-in', options),
    cancelSignIn: () => ipcRenderer.invoke('ai:cancel-sign-in'),
    signOut: () => ipcRenderer.invoke('ai:sign-out'),
    useAccount: (clientId) => ipcRenderer.invoke('ai:use-account', clientId),
    ackWelcome: () => ipcRenderer.invoke('ai:ack-welcome'),
    setKey: (provider, key) => ipcRenderer.invoke('ai:set-key', { provider, key }),
    models: (query) => ipcRenderer.invoke('ai:models', query),
    chat: (payload) => ipcRenderer.invoke('ai:chat', payload),
    cancel: (requestId) => ipcRenderer.invoke('ai:cancel', requestId),
    onDelta: (cb) => {
      const listener = (_e, data) => cb(data);
      ipcRenderer.on('ai:delta', listener);
      return () => ipcRenderer.removeListener('ai:delta', listener);
    },
    local: {
      status: () => ipcRenderer.invoke('ai:local-status'),
      install: () => ipcRenderer.invoke('ai:local-install'),
      cancel: () => ipcRenderer.invoke('ai:local-cancel'),
      remove: () => ipcRenderer.invoke('ai:local-remove'),
      onChange: (cb) => {
        const listener = (_e, status) => cb(status);
        ipcRenderer.on('ai:local', listener);
        return () => ipcRenderer.removeListener('ai:local', listener);
      },
    },
  },
  fetchDplnGuide: (payload) => ipcRenderer.invoke('dpln:fetch-quest', payload),
  fetchDungeonGuide: (page) => ipcRenderer.invoke('dpln:fetch-dungeon', page),
  fetchTougliList: () => ipcRenderer.invoke('tougli:list-guides'),
  fetchTougliGuide: (slug) => ipcRenderer.invoke('tougli:get-guide', slug),
  openHintBubble: (payload) => ipcRenderer.invoke('hint:open-bubble', payload),
  closeHintBubble: () => ipcRenderer.invoke('hint:close-bubble'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: (payload) => ipcRenderer.invoke('update:download', payload),
  cancelUpdateDownload: () => ipcRenderer.invoke('update:cancel'),
  installUpdate: (filePath) => ipcRenderer.invoke('update:install', filePath),
  onUpdateProgress: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('update:progress', listener);
    return () => ipcRenderer.removeListener('update:progress', listener);
  },
  setKeybinds: (map) => ipcRenderer.invoke('window:set-keybinds', map),
  onHudShortcut: (cb) => {
    const listener = (_e, action) => cb(action);
    ipcRenderer.on('hud:shortcut', listener);
    return () => ipcRenderer.removeListener('hud:shortcut', listener);
  },
  onModeChanged: (cb) => {
    const listener = (_e, mode) => cb(mode);
    ipcRenderer.on('overlay:mode-changed', listener);
    return () => ipcRenderer.removeListener('overlay:mode-changed', listener);
  },
  onLockChanged: (cb) => {
    const listener = (_e, locked) => cb(locked);
    ipcRenderer.on('overlay:lock-changed', listener);
    return () => ipcRenderer.removeListener('overlay:lock-changed', listener);
  },
  onMaximizeChanged: (cb) => {
    const listener = (_e, maximized) => cb(maximized);
    ipcRenderer.on('window:maximize-changed', listener);
    return () => ipcRenderer.removeListener('window:maximize-changed', listener);
  },
});
