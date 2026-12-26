// Lance le vrai DODEX et lui fait lire les fausses fenêtres ouvertes par run.cjs.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const out = process.env.DODEX_CHECK_OUT;
const [LYRA, BORAK] = JSON.parse(process.env.DODEX_CHECK_TITLES);
app.setPath('userData', path.join(out, 'dodex'));
app.commandLine.appendSwitch('disable-renderer-backgrounding');
require('../../electron/main.cjs');

let failed = 0;
const check = (label, ok, seen) => {
  if (!ok) failed++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${ok ? '' : ` : ${JSON.stringify(seen)?.slice(0, 600)}`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (get, ok, ms) => {
  let value;
  for (const end = Date.now() + ms; Date.now() < end; await sleep(400)) {
    value = await get().catch((err) => err.message);
    if (ok(value)) break;
  }
  return value;
};
const text = (read) => (read?.lines ?? []).map((l) => l.text).join(' | ');

async function run() {
  await app.whenReady();
  const main = await until(async () => BrowserWindow.getAllWindows()[0], Boolean, 20000);
  await until(async () => main.webContents.isLoading(), (loading) => loading === false, 20000);
  const js = (code) => main.webContents.executeJavaScript(code, true);
  const api = (method, arg) => js(`window.krosmoAPI.${method}(${JSON.stringify(arg) ?? ''})`);

  const windows = await until(() => api('listDofusWindows'), (l) => l?.length >= 2, 40000);
  const titles = (windows ?? []).map?.((w) => w.MainWindowTitle).sort();
  check('les deux fenêtres sont listées, accents compris', JSON.stringify(titles) === JSON.stringify([BORAK, LYRA]), windows);
  const of = (name) => windows?.find?.((w) => w.MainWindowTitle.startsWith(name));

  for (const [title, name, level] of [[LYRA, 'Lyra', '187'], [BORAK, 'Borak', '42']]) {
    const read = await api('readDofusWindow', { title: of(name)?.MainWindowTitle, id: of(name)?.Id, fresh: true });
    check(`${title} : lue, niveau ${level}`, read.status === 'read' && text(read).includes(`Niveau ${level}`), { status: read.status, text: text(read) });
  }

  // Une autre application au même titre ne doit jamais être lue à la place du jeu
  const decoy = new BrowserWindow({ x: 0, y: 0, width: 1400, height: 860, title: LYRA });
  decoy.on('page-title-updated', (e) => e.preventDefault());
  await decoy.loadURL('data:text/html,<body style="font:30px Arial">Niveau 99');
  await sleep(800);
  const covered = await api('readDofusWindow', { title: of('Lyra')?.MainWindowTitle, id: of('Lyra')?.Id, fresh: true });
  check('fenêtre recouverte par un sosie : le jeu est lu, pas le sosie', text(covered).includes('Niveau 187') && !text(covered).includes('Niveau 99'), { status: covered.status, text: text(covered) });
  decoy.destroy();
  const crossed = await api('readDofusWindow', { title: of('Lyra')?.MainWindowTitle, id: of('Borak')?.Id, fresh: true });
  check('titre et processus qui ne vont pas ensemble : refusé', crossed.status === 'not-found', crossed.status);

  // Parcours du joueur : accueil, « Remplir avec Lyra », puis lecture jusqu'au champ Niveau
  const click = (pick) => js(`(() => { const b = ${pick}; b?.click(); return Boolean(b); })()`);
  const filled = await until(() => click(`[...document.querySelectorAll('button')].find((b) => /Remplir avec Lyra/.test(b.innerText))`), Boolean, 20000);
  check('l’accueil propose « Remplir avec Lyra »', filled === true, await js('document.body.innerText.slice(0, 400)'));
  if (filled === true) {
    for (let i = 0; i < 2; i++) {
      await sleep(600);
      await click(`[...document.querySelectorAll('button.dofus-btn-primary')].pop()`);
    }
    const shown = await until(() => js(`document.querySelector('#capture-level')?.value ?? null`), (v) => v === '187', 40000);
    check('le niveau se remplit seul dans la fenêtre de relecture', shown === '187', shown);
  }
  await api('stopDofusReading');
  const image = await main.webContents.capturePage();
  fs.writeFileSync(path.join(out, 'dodex.png'), image.toPNG());

  // Dernier cas : titre enregistré par une ancienne version, accent abîmé et autre numéro de version du jeu
  for (const [title, saved] of [[LYRA, LYRA], [BORAK, BORAK], [LYRA, 'Lyra - Cr\ufffd - 3.6.0.0 - Release']]) {
    const sent = await api('travel', { x: 4, y: -19, autoSend: true, preferredTitle: saved, autoConfirm: false, chatKey: ' ' });
    check(`/travel pour « ${saved} » vise ${title}`, sent.status === 'sent' && sent.targetWindow === title, sent);
  }
}

const limit = setTimeout(() => { console.log('ECHEC délai dépassé'); app.exit(1); }, 150000);
run().catch((err) => check('essai mené au bout', false, err.stack)).finally(() => {
  clearTimeout(limit);
  console.log(failed ? `${failed} échec(s)` : 'Tout est bon');
  setTimeout(() => app.exit(failed ? 1 : 0), 300);
});
