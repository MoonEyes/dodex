// IA locale de DODEX : installe le moteur llama.cpp et un modèle ouvert, puis les lance à la demande.
// Tout reste sur ce PC. Options du moteur : https://github.com/ggml-org/llama.cpp/tree/master/tools/server
const fs = require('fs');
const path = require('path');
const net = require('net');
const os = require('os');
const crypto = require('crypto');
const childProcess = require('child_process');
const { AiError } = require('./ai-error.cjs');

const SERVER = 'llama-server.exe';
const CONTEXT = 8192;

function createLocalAi({
  dir,
  catalog,
  fetch,
  spawn = childProcess.spawn,
  extract = extractZip,
  freeSpace = async (folder) => { const s = await fs.promises.statfs(folder); return s.bavail * s.bsize; },
  idleMs = 5 * 60000,
  startMs = 120000,
  onChange = () => {},
}) {
  const engineDir = path.join(dir, `moteur-${catalog.engine.version}`);
  const modelFile = path.join(dir, catalog.model.file);
  const totalBytes = catalog.engine.size + catalog.model.size;
  let install = null; // { controller, received, step, promise }
  let server = null; // { child, base, key, ready }
  let idleTimer = null;
  let active = 0;
  let failure = '';
  let starting = null;
  let stops = 0;

  const engineReady = () => fs.existsSync(path.join(engineDir, SERVER));
  const modelReady = () => { try { return fs.statSync(modelFile).size === catalog.model.size; } catch { return false; } };

  function status() {
    return {
      supported: process.platform === 'win32' && process.arch === 'x64',
      installed: engineReady() && modelReady(),
      model: catalog.model.name,
      totalBytes,
      progress: install ? { step: install.step, received: install.received } : null,
      paused: !install && fs.existsSync(`${modelFile}.part`),
      running: Boolean(server),
      error: failure,
    };
  }
  let lastNotice = 0;
  function changed(force = true) {
    if (!force && Date.now() - lastNotice < 250) return;
    lastNotice = Date.now();
    onChange(status());
  }

  // ---------- installation ----------
  /** Télécharge un fichier en reprenant là où il s'était arrêté, puis vérifie son empreinte. */
  async function download(file, target, base) {
    const part = `${target}.part`;
    const { signal } = install.controller;
    let have = 0;
    try { have = fs.statSync(part).size; } catch { /* premier essai */ }
    if (have > file.size) { fs.rmSync(part); have = 0; }
    if (have < file.size) {
      let res;
      try {
        res = await fetch(file.url, { signal, headers: have ? { Range: `bytes=${have}-` } : {} });
      } catch (error) {
        if (signal.aborted) throw error;
        throw new AiError('network', 'Le téléchargement n’a pas pu démarrer : vérifie ta connexion internet.');
      }
      if (!res.ok) throw new AiError('network', `Le téléchargement a été refusé (HTTP ${res.status}). Réessaie plus tard.`);
      if (have && res.status !== 206) have = 0;
      const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
      const closed = new Promise((resolve, reject) => { out.once('close', resolve); out.once('error', reject); });
      closed.catch(() => {});
      const reader = res.body.getReader();
      try {
        // Un réseau muet pendant 60 s compte comme une coupure.
        for (;;) {
          let timer;
          const chunk = await Promise.race([
            reader.read(),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('muet')), 60000); }),
          ]).finally(() => clearTimeout(timer));
          if (signal.aborted) throw new Error('arrêt');
          if (chunk.done) break;
          have += chunk.value.length;
          if (have > file.size) throw new AiError('failed', 'Le fichier reçu n’est pas celui attendu.');
          if (!out.write(chunk.value)) await Promise.race([new Promise((r) => out.once('drain', r)), closed]);
          install.received = base + have;
          changed(false);
        }
      } catch (error) {
        reader.cancel().catch(() => {});
        if (error instanceof AiError || signal.aborted) throw error;
        if (error.code === 'ENOSPC') throw new AiError('disk', 'Il n’y a plus assez de place sur le disque.');
        throw new AiError('network', 'Le téléchargement a été coupé. Relance : il reprendra au même endroit.');
      } finally {
        out.end();
        await closed;
      }
      if (have < file.size) throw new AiError('network', 'Le téléchargement a été coupé. Relance : il reprendra au même endroit.');
    }
    install.step = 'verify';
    changed();
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(part, { highWaterMark: 1 << 20, signal })) hash.update(chunk);
    if (hash.digest('hex') !== file.sha256) {
      fs.rmSync(part, { force: true });
      throw new AiError('failed', 'Le fichier reçu est abîmé : relance l’installation.');
    }
    fs.renameSync(part, target);
  }

  async function runInstall() {
    fs.mkdirSync(dir, { recursive: true });
    let have = 0;
    for (const name of fs.readdirSync(dir)) if (name.endsWith('.part')) have += fs.statSync(path.join(dir, name)).size;
    const need = (engineReady() ? 0 : catalog.engine.size * 5) + (modelReady() ? 0 : catalog.model.size) - have;
    const free = await freeSpace(dir).catch(() => Infinity);
    if (free < need + 500e6) throw new AiError('disk', `Il faut ${Math.ceil((need + 500e6) / 1e9)} Go libres sur le disque.`);

    if (!engineReady()) {
      install.step = 'engine';
      changed();
      const zip = path.join(dir, 'moteur.zip');
      await download(catalog.engine, zip, 0);
      const temp = `${engineDir}.tmp`;
      fs.rmSync(temp, { recursive: true, force: true });
      fs.mkdirSync(temp, { recursive: true });
      await extract(zip, temp);
      if (!fs.existsSync(path.join(temp, SERVER))) throw new AiError('failed', 'Le moteur reçu est incomplet : relance l’installation.');
      fs.rmSync(engineDir, { recursive: true, force: true });
      fs.renameSync(temp, engineDir);
      fs.rmSync(zip, { force: true });
    }
    install.received = catalog.engine.size;
    if (!modelReady()) {
      install.step = 'model';
      changed();
      await download(catalog.model, modelFile, catalog.engine.size);
    }
    // Un modèle ou un moteur d'une ancienne version de DODEX ne sert plus.
    for (const name of fs.readdirSync(dir)) {
      const old = (name.startsWith('moteur-') && name !== path.basename(engineDir)) || (/\.gguf(\.part)?$/.test(name) && name !== catalog.model.file);
      if (old) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
    }
    install.received = totalBytes;
    install.step = 'prepare';
    changed();
    await prepare(install.controller.signal);
  }

  /** La carte graphique compile ses programmes au premier calcul (jusqu'à une minute) : autant le faire avant la première question. */
  async function prepare(signal) {
    await use(async ({ base, key }) => {
      const messages = [{ role: 'user', content: `${'Dofus est un jeu de rôle. '.repeat(80)}Réponds « prêt ».` }];
      const res = await fetch(`${base}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ messages, max_tokens: 8, chat_template_kwargs: { enable_thinking: false } }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(startMs * 2)]),
      }).catch((error) => {
        if (signal.aborted) throw error;
        return null; // trop lent pour l'instant : la première question finira la préparation
      });
      await res?.text().catch(() => {});
    }, signal);
  }

  function start() {
    if (!status().supported) throw new AiError('unavailable', 'L’IA locale demande Windows 64 bits.');
    if (!install) {
      failure = '';
      install = { controller: new AbortController(), received: 0, step: 'engine' };
      const current = install;
      install.promise = runInstall()
        .catch((error) => {
          if (current.controller.signal.aborted) return;
          failure = error instanceof AiError ? error.message : `Installation impossible (${error.code || error.message}).`;
        })
        .finally(() => {
          install = null;
          changed();
        });
      changed();
    }
    return status();
  }

  async function cancel() {
    const current = install;
    current?.controller.abort();
    await current?.promise;
    return status();
  }

  async function remove() {
    await cancel();
    await stop();
    for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      if (/^moteur[-.]|\.gguf(\.part)?$/.test(name)) fs.rmSync(path.join(dir, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
    failure = '';
    changed();
    return status();
  }

  /** Fermeture de DODEX : pas le temps d'attendre. */
  function kill() {
    stops += 1;
    install?.controller.abort();
    server?.child.kill();
  }

  // ---------- moteur ----------
  const freePort = () => new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });

  async function launch(extra) {
    const port = await freePort();
    const key = crypto.randomBytes(24).toString('hex');
    // La veille sert si DODEX plante : le moteur orphelin rend alors la mémoire tout seul.
    // Le moteur choisit seul ce qui tient sur la carte graphique et y laisse 1 Go au jeu.
    const args = [
      '--model', modelFile, '--host', '127.0.0.1', '--port', String(port), '--ctx-size', String(CONTEXT), '--parallel', '1',
      '--fit-target', '1024', '--threads', String(Math.max(2, Math.floor(os.cpus().length / 4))), '--no-ui', '--offline', '--log-verbosity', '1', '--reasoning-budget', '0',
      '--sleep-idle-seconds', String(Math.round(idleMs / 1000) + 60), ...extra,
    ];
    const child = spawn(path.join(engineDir, SERVER), args, { cwd: engineDir, windowsHide: true, stdio: 'ignore', env: { ...process.env, LLAMA_API_KEY: key } });
    const current = { child, base: `http://127.0.0.1:${port}`, key };
    let ended = false;
    const gone = () => {
      ended = true;
      if (server === current) { server = null; changed(); }
    };
    child.once('exit', gone);
    child.once('error', gone);
    server = current;
    const limit = Date.now() + startMs;
    while (!ended && Date.now() < limit) {
      const ok = await fetch(`${current.base}/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
      if (ok) return current;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ended) child.kill();
    if (server === current) server = null;
    return null;
  }

  function ensure() {
    if (!status().installed) throw new AiError('not_installed', 'L’IA locale n’est pas encore installée.');
    if (server?.ready) return server.ready;
    const ready = (async () => {
      const asked = stops;
      let running = await launch([]);
      // Sans carte graphique compatible, le processeur prend le relais.
      if (!running && asked === stops) running = await launch(['--device', 'none']);
      if (!running) throw new AiError('failed', 'L’IA locale n’a pas pu démarrer. Ferme quelques programmes puis réessaie.');
      running.ready = ready;
      changed();
      return running;
    })();
    starting = ready.finally(() => { starting = null; });
    starting.catch(() => {});
    return ready;
  }
  /** Donne le moteur prêt à répondre, et le garde allumé tant qu'une réponse est en cours. */
  async function use(run, signal) {
    clearTimeout(idleTimer);
    active += 1;
    let onAbort;
    try {
      const cancelled = new Promise((_, reject) => {
        onAbort = () => reject(new AiError('cancelled', 'Réponse arrêtée.'));
        if (signal?.aborted) onAbort();
        else signal?.addEventListener('abort', onAbort);
      });
      cancelled.catch(() => {});
      const running = await Promise.race([starting || ensure(), cancelled]);
      return await run(running);
    } finally {
      signal?.removeEventListener('abort', onAbort);
      active -= 1;
      if (!active) {
        idleTimer = setTimeout(() => void stop(), idleMs);
        idleTimer.unref?.();
      }
    }
  }

  async function stop() {
    clearTimeout(idleTimer);
    stops += 1;
    const current = server;
    server = null;
    if (!current) return;
    const { child } = current;
    if (child.exitCode === null) {
      const done = new Promise((resolve) => { child.once('exit', resolve); setTimeout(resolve, 4000).unref?.(); });
      child.kill();
      await done;
    }
    changed();
  }

  return { status, start, cancel, remove, use, stop, kill };
}

/** Windows 10 et 11 savent ouvrir un zip avec leur propre tar. */
function extractZip(zip, target) {
  return new Promise((resolve, reject) => {
    const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    childProcess.execFile(tar, ['-xf', zip, '-C', target], { windowsHide: true, timeout: 120000 }, (error) => (error ? reject(new AiError('failed', 'Le moteur n’a pas pu être décompressé.')) : resolve()));
  });
}

module.exports = { createLocalAi };
