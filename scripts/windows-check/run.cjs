// Essai de bout en bout de la lecture d'écran sous Windows : node scripts/windows-check/run.cjs (après npm run build).
// Deux copies d'Electron nommées Dofus.exe jouent le rôle du jeu. Aucun vrai jeu, compte ou service en ligne n'est utilisé.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TITLES = ['Lyra - Crâ - 3.7.1.2 - Release', 'Borak - Féca - 3.7.1.2 - Release'];
const electron = require('electron');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-check-'));
const children = [];

function start(file, args, env = {}) {
  const child = spawn(file, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  return child;
}

async function main() {
  const dofus = path.join(out, 'jeu');
  fs.cpSync(path.dirname(electron), dofus, { recursive: true });
  const exe = path.join(dofus, `Dofus${path.extname(electron)}`);
  fs.renameSync(path.join(dofus, path.basename(electron)), exe);
  await Promise.all(TITLES.map((title, i) => new Promise((resolve, reject) => {
    const game = start(exe, ['--no-sandbox', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      `--user-data-dir=${path.join(out, `jeu-${i}`)}`, path.join(__dirname, 'game.cjs'), title, i ? '42' : '187'], { DODEX_CHECK_OUT: out });
    game.stdout.on('data', (d) => {
      if (String(d).includes('PRET')) resolve();
      if (String(d).includes('SAISIE')) console.log(`INFO  reçu par ${title.split(' - ')[0]} : ${String(d).trim()}`);
    });
    game.on('error', reject);
    setTimeout(() => reject(new Error(`fausse fenêtre absente : ${title}`)), 40000).unref();
  })));
  if (process.env.DODEX_CHECK_EXE) return checkInstalled(process.env.DODEX_CHECK_EXE);
  const dodex = start(electron, ['--no-sandbox', path.join(__dirname, 'app.cjs')], { DODEX_CHECK_OUT: out, DODEX_CHECK_TITLES: JSON.stringify(TITLES) });
  dodex.stdout.pipe(process.stdout);
  dodex.stderr.on('data', (d) => { if (/Lecture de la|TypeError|Cannot find/.test(d)) process.stderr.write(d); });
  return new Promise((resolve) => dodex.on('exit', (code) => resolve(code ?? 1)));
}

/** Appli installée : pilotée de l'extérieur, elle doit lire les fausses fenêtres avec les seuls fichiers de l'installeur. */
async function checkInstalled(exe) {
  const port = 9333;
  start(exe, [`--remote-debugging-port=${port}`]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    await sleep(500);
    page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!page) throw new Error('DODEX installé ne démarre pas');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const js = (expression) => new Promise((resolve) => {
    const mine = ++id;
    const onMessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id !== mine) return;
      socket.removeEventListener('message', onMessage);
      resolve(m.result?.result?.value);
    };
    socket.addEventListener('message', onMessage);
    socket.send(JSON.stringify({ id: mine, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  let failed = 0;
  const check = (label, ok, seen) => {
    if (!ok) failed++;
    console.log(`${ok ? 'OK   ' : 'ECHEC'} installé, ${label}${ok ? '' : ` : ${JSON.stringify(seen)?.slice(0, 400)}`}`);
  };
  let windows = [];
  for (let i = 0; i < 40 && windows.length < 2; i++) {
    await sleep(1000);
    windows = (await js('window.krosmoAPI?.listDofusWindows()')) ?? [];
  }
  check('les deux fenêtres sont listées', windows.length === 2, windows);
  const lyra = windows.find((w) => w.MainWindowTitle === TITLES[0]);
  const read = await js(`window.krosmoAPI.readDofusWindow(${JSON.stringify({ title: lyra?.MainWindowTitle, id: lyra?.Id, handle: lyra?.Handle, fresh: true })})`);
  const text = (read?.lines ?? []).map((l) => l.text).join(' | ');
  check('texte lu, niveau 187', text.includes('Niveau 187'), { status: read?.status, text });
  const update = await js('window.krosmoAPI.checkForUpdates()');
  check('aucune mise à jour proposée', update?.info?.hasUpdate === false, update);
  const shown = await js('document.body.innerText');
  check('accueil affiché', /Remplir avec Lyra/.test(shown ?? ''), shown);
  await js('window.krosmoAPI.stopDofusReading()');
  socket.close();
  return failed ? 1 : 0;
}

main().catch((err) => { console.error(err); return 1; }).then((code) => {
  for (const child of children) child.kill();
  const shots = process.env.DODEX_CHECK_SHOTS;
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    for (const file of fs.readdirSync(out)) if (file.endsWith('.png')) fs.copyFileSync(path.join(out, file), path.join(shots, file));
  }
  process.exit(code);
});
