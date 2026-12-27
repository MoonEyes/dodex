// Lance le vrai DODEX et lui fait lire les fausses fenêtres ouvertes par run.cjs.
const { app, BrowserWindow, desktopCapturer, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { QUANTITIES, QUESTS } = require('./panels.cjs');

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

const show = (page) => fs.writeFileSync(path.join(out, 'page.txt'), page);
/** Change la taille d'affichage de Windows tout de suite, comme dans ses paramètres. */
const setScale = (step) => execFileSync('powershell.exe', ['-NoProfile', '-Command',
  `Add-Type -Name U -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, int b, IntPtr c, uint d);'; [W.U]::SystemParametersInfo(0x9F, ${step}, [IntPtr]::Zero, 1)`]);

let listed;
/** Garde l'image du jeu telle que Windows la donne, pour rejouer une lecture ailleurs. */
const keep = async (name) => {
  const { Width: width, Height: height } = (await listed()).find((w) => w.MainWindowTitle === LYRA) ?? {};
  if (!width) return check('taille de la fenêtre connue', false, await listed());
  console.log(`INFO  taille de la fenêtre : ${width} x ${height}`);
  const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width, height } });
  const game = sources.find((s) => s.name === LYRA);
  if (game) fs.writeFileSync(path.join(out, `${name}.png`), game.thumbnail.toPNG());
};

async function run() {
  await app.whenReady();
  const main = await until(async () => BrowserWindow.getAllWindows()[0], Boolean, 20000);
  await until(async () => main.webContents.isLoading(), (loading) => loading === false, 20000);
  const js = (code) => main.webContents.executeJavaScript(code, true);
  const api = (method, arg) => js(`window.krosmoAPI.${method}(${JSON.stringify(arg) ?? ''})`);

  listed = () => api('listDofusWindows');
  const windows = await until(listed, (l) => l?.length >= 2, 40000);
  const titles = (windows ?? []).map?.((w) => w.MainWindowTitle).sort();
  check('les deux fenêtres sont listées, accents compris', JSON.stringify(titles) === JSON.stringify([BORAK, LYRA]), windows);
  const of = (name) => windows?.find?.((w) => w.MainWindowTitle.startsWith(name));

  for (const [title, name, level] of [[LYRA, 'Lyra', '187'], [BORAK, 'Borak', '42']]) {
    const read = await api('readDofusWindow', { title: of(name)?.MainWindowTitle, id: of(name)?.Id, handle: of(name)?.Handle, fresh: true });
    check(`${title} : lue, niveau ${level}`, read.status === 'read' && text(read).includes(`Niveau ${level}`), { status: read.status, text: text(read) });
  }

  // Une autre application au même titre ne doit jamais être lue à la place du jeu
  const decoy = new BrowserWindow({ x: 0, y: 0, width: 1400, height: 860, title: LYRA });
  decoy.on('page-title-updated', (e) => e.preventDefault());
  await decoy.loadURL('data:text/html,<body style="font:30px Arial">Niveau 99');
  await sleep(800);
  const covered = await api('readDofusWindow', { title: of('Lyra')?.MainWindowTitle, id: of('Lyra')?.Id, handle: of('Lyra')?.Handle, fresh: true });
  check('fenêtre recouverte par un sosie : le jeu est lu, pas le sosie', text(covered).includes('Niveau 187') && !text(covered).includes('Niveau 99'), { status: covered.status, text: text(covered) });
  decoy.destroy();
  const crossed = await api('readDofusWindow', { title: of('Lyra')?.MainWindowTitle, id: of('Borak')?.Id, handle: of('Borak')?.Handle, fresh: true });
  check('titre et processus qui ne vont pas ensemble : refusé', crossed.status === 'not-found', crossed.status);
  const replaced = await api('readDofusWindow', { title: of('Lyra')?.MainWindowTitle, id: of('Lyra')?.Id, handle: of('Borak')?.Handle, fresh: true });
  check('fenêtre remplacée dans le même processus : refusée', replaced.status === 'not-found', replaced.status);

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

    // Le joueur ouvre ses panneaux dans le jeu, l'un après l'autre
    const dialog = () => js(`document.querySelector('dialog[open]')?.innerText ?? ''`);
    show('quetes');
    const asked = await until(dialog, (t) => t.includes(`Ces ${QUESTS.length} quêtes sont-elles terminées`), 30000);
    check(`${QUESTS.length} quêtes lues et soumises au joueur`, asked.includes(`Ces ${QUESTS.length} quêtes`), asked);
    await click(`[...document.querySelectorAll('button')].find((b) => /Toutes terminées/.test(b.innerText))`);
    show('inventaire');
    const kamas = await until(() => js(`document.querySelector('#capture-kamas')?.value ?? null`), (v) => v === '12345678', 30000);
    check('les kamas se remplissent seuls', kamas === '12345678', kamas);
    await keep('jeu-inventaire');
    const icons = await until(dialog, (t) => t.includes(`${QUANTITIES.length} cases relevées`), 30000);
    check(`${QUANTITIES.length} cases relevées dans l’inventaire`, icons.includes(`${QUANTITIES.length} cases relevées`), icons);
    show('reduire');
    const reduced = await until(dialog, (t) => t.includes('est réduite'), 15000);
    check('jeu réduit : le message le dit', reduced.includes('est réduite'), reduced);
    show('agrandir');
    const back = await until(dialog, (t) => t.includes('Lecture en cours'), 15000);
    check('jeu rouvert : la lecture reprend', back.includes('Lecture en cours'), back);
    const button = `[...document.querySelectorAll('dialog[open] button')].find((b) => b.innerText.trim() === 'Valider')`;
    const ready = await until(() => js(`(() => { const b = ${button}; return b && { off: b.disabled, why: b.title, pending: document.querySelector('dialog[open]').innerText.match(/.*sont-elles terminées.*/)?.[0] }; })()`), (b) => b?.off === false, 15000);
    check('Valider est actif', ready?.off === false, ready);
    await click(button);
    await until(dialog, (t) => t === '', 8000);
    const saved = await js(`Object.values(localStorage).map((v) => { try { return JSON.parse(v); } catch { return null; } }).find((v) => Array.isArray(v) && v[0]?.completedQuestIds)?.find((p) => p.name === 'Lyra')`);
    check('Valider enregistre niveau et quêtes', saved?.level === 187 && QUESTS.every(([id]) => saved.completedQuestIds.includes(id)), saved && { level: saved.level, quests: saved.completedQuestIds.length });
  }
  await sleep(500);

  // Taille d'affichage de Windows : 100, 125 puis 150 %
  for (const [step, scale] of [[0, 1], [1, 1.25], [2, 1.5]]) {
    setScale(step);
    const seen = await until(async () => screen.getPrimaryDisplay().scaleFactor, (v) => v === scale, 6000);
    if (seen !== scale) { console.log(`INFO  affichage à ${scale * 100} % non applicable ici (${seen})`); continue; }
    await sleep(1500);
    // Lire seulement une fois la fausse fenêtre redessinée à cette échelle
    const width = await until(async () => (await listed()).find((w) => w.MainWindowTitle === LYRA)?.Width, (w) => w >= 1150 * scale, 10000);
    check(`affichage à ${scale * 100} % : la fenêtre d'essai a suivi`, width >= 1150 * scale, width);
    await sleep(500);
    const read = await until(() => api('readDofusWindow', { title: of('Lyra')?.MainWindowTitle, id: of('Lyra')?.Id, handle: of('Lyra')?.Handle, fresh: true }), (v) => v?.status === 'read', 20000);
    await keep(`jeu-${scale * 100}`);
    const quantities = read?.grids?.[0]?.slots.map((s) => s.qty) ?? [];
    const right = quantities.filter((q, i) => q === QUANTITIES[i]).length;
    // null ou « au moins » : à vérifier par le joueur. Seul un nombre faux donné pour sûr est une erreur
    const wrong = quantities.flatMap((q, i) => (typeof q === 'number' && q !== QUANTITIES[i] ? [[QUANTITIES[i], q]] : []));
    console.log(`INFO  affichage à ${scale * 100} % : ${quantities.length} cases, ${right} quantités justes, ${wrong.length} fausses ${JSON.stringify(wrong)}`);
    check(`affichage à ${scale * 100} % : ${QUANTITIES.length} cases, aucune quantité fausse`, quantities.length === QUANTITIES.length && !wrong.length && text(read).includes('Inventaire'), { status: read?.status, quantities, text: text(read) });
  }
  setScale(0);
  await api('stopDofusReading');
  const image = await main.webContents.capturePage();
  fs.writeFileSync(path.join(out, 'dodex.png'), image.toPNG());

  // Dernier cas : titre enregistré par une ancienne version, accent abîmé et autre numéro de version du jeu
  for (const [title, saved] of [[LYRA, LYRA], [BORAK, BORAK], [LYRA, 'Lyra - Cr\ufffd - 3.6.0.0 - Release']]) {
    const sent = await api('travel', { x: 4, y: -19, autoSend: true, preferredTitle: saved, autoConfirm: false, chatKey: ' ' });
    check(`/travel pour « ${saved} » vise ${title}`, sent.status === 'sent' && sent.targetWindow === title, sent);
  }
}

const limit = setTimeout(() => { console.log('ECHEC délai dépassé'); app.exit(1); }, 240000);
run().catch((err) => check('essai mené au bout', false, err.stack)).finally(() => {
  clearTimeout(limit);
  console.log(failed ? `${failed} échec(s)` : 'Tout est bon');
  setTimeout(() => app.exit(failed ? 1 : 0), 300);
});
