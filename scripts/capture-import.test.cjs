const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');
const ts = require('typescript');

const file = path.join(__dirname, '..', 'src', 'services', 'captureImport.ts');
const mod = new Module(file, module);
mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022' } }).outputText, file);
const { NO_FINDINGS, createMatcher, createReader, draftToPatch, isStorageGrid, pickDofusWindow, readWindowTitle, settleAchievements, settlePending, showsForeignItems, toDraft, checkDofusWindow, windowKey } = mod.exports;
const catalog = require('../src/data/captureCatalog.json');
const capture = require('../electron/capture.cjs');

const small = {
  quests: [[1, 'Le conquérant', [2]], [2, 'Il y a un os de Wabbit', [3]], [3, 'La première leçon', []], [4, 'Offrande à Fako', []]],
  achievements: [[10, 'Le double effet Gisgoul', [4]], [11, 'Goules', []], [12, 'Araknes', []], [13, 'Doublon', []], [14, 'Doublon', []]],
  items: [[100, 'Gelano', 9047], [102, 'Inventaire', 1], [101, 'Coiffe du Bouftou', 16041]],
};
const at = (text, row, x0 = 0, height = 14) => ({ text, x0, y0: row * 33, x1: x0 + text.length * 8, y1: row * 33 + height });
const screen = (...texts) => texts.map((t, i) => at(t, i));
const readAll = (frames, name = 'Lyra') => frames.reduce((f, lines) => createReader(small)(lines, f, name), NO_FINDINGS);
const draftOf = (findings, rejected) => toDraft(findings, small, rejected);

test('un nom abîmé par la lecture est retrouvé, un nom ambigu ou à chiffre différent ne l’est pas', () => {
  const match = createMatcher([[1, 'Le conquérant'], [2, 'Doublon parfait'], [3, 'Doublon parfait'], [4, 'Chapitre 1 : la forêt'], [5, 'Chapitre 2 : la forêt']]);
  assert.equal(match('Le conquèrant'), 1);
  assert.equal(match('@ Le conquerani'), 1);
  assert.equal(match('Doublon parfait'), null);
  assert.equal(match('Chapitre 3 : la forêt'), null);
  assert.equal(match('Chapitre 2 : la forèt'), 5);
  assert.equal(match('Une phrase quelconque'), null);
});

test('les quêtes sans onglet identifié attendent la réponse du joueur', () => {
  const found = readAll([screen('Quêtes', 'En cours', 'Terminées', 'Le conquérant', 'Offrande à Fako')]);
  assert.deepEqual(found.pendingQuests, [1, 4]);
  assert.deepEqual(draftOf(found).quests, []);
  assert.deepEqual(draftOf(settlePending(found, true)).quests.sort(), [1, 2, 3, 4]);
  // En cours : seuls les préalables sont faits
  assert.deepEqual(draftOf(settlePending(found, false)).quests.sort(), [2, 3]);
});

test('une quête vue en cours n’est jamais proposée comme terminée', () => {
  const found = readAll([screen('Quêtes', 'Terminées', 'Le conquérant'), screen('Quêtes', 'En cours', 'Le conquérant')]);
  assert.ok(!draftOf(found).quests.includes(1));
  assert.ok(draftOf(found).quests.includes(2));
});

test('un succès exige une preuve de réussite, et prouve alors ses quêtes', () => {
  const found = readAll([[
    at('Succès', 0), at('Le double effet Gisgoul', 1), at('5/5', 1, 400), at('Goules', 2), at('2/5', 2, 400), at('Araknes', 3),
  ]]);
  assert.deepEqual(found.achievements, [10]);
  assert.deepEqual(found.unprovenAchievements, [12]);
  assert.deepEqual(draftOf(found).quests, [4]);
  assert.deepEqual(readAll([[at('Succès', 0), at('Goules', 1), at('12/08/2026', 1, 400)]]).achievements, [11]);
});

test('les quêtes citées dans un panneau de succès sont ignorées', () => {
  const found = readAll([screen('Succès', 'Le conquérant', 'Terminées')]);
  assert.deepEqual([...found.quests, ...found.pendingQuests], []);
});

// Fenêtre « Quêtes » de Dofus 3 : positions relevées sur une image réelle, les trois onglets restent visibles
const tabs = [at('5 Quêtes', 0, 350), at('SUCCÈS U', 1, 260), at('QUÊTES Q', 1, 350), at('ALMANAX X', 1, 440)];
const categories = ['PROGRESSION GÉNÉRALE', 'GÉNÉRAL', 'DONJONS', 'MONSTRES', 'Goules'].flatMap((name, i) => [at(name, i + 3, 30), ...(i ? [at(`${i}4%`, i + 3, 200)] : [])]);

test('onglet Succès de Dofus 3 : le badge « EN COURS » contredit la réussite, les catégories sont ignorées', () => {
  const found = readAll([[...tabs, ...categories, at('Le double effet Gisgoul', 4, 300), at('Araknes EN COURS', 6, 300), at('Offrande à Fako', 8, 300)]]);
  assert.deepEqual(found.achievements, []);
  assert.deepEqual(found.unprovenAchievements, [10]);
  assert.deepEqual([...found.pendingQuests, ...found.activeQuests], []);
  assert.deepEqual(draftOf(settleAchievements(found)).achievements, [10]);
  // Badge lu à part, à côté du nom
  assert.deepEqual(readAll([[...tabs, ...categories, at('Araknes', 6, 300), at('EN COURS', 6, 380)]]).unprovenAchievements, []);
});

test('onglet Quêtes de Dofus 3 : lu comme des quêtes malgré l’onglet Succès visible', () => {
  const found = readAll([[...tabs, at('Le conquérant', 4, 300), at('EN COURS', 4, 420), at('Offrande à Fako', 6, 300)]]);
  assert.deepEqual(found.activeQuests, [1]);
  assert.deepEqual(found.pendingQuests, [4]);
});

test('les quêtes suivies à l’écran sont commencées et ne gênent pas l’inventaire', () => {
  const found = readAll([[
    at('QUÊTES SUIVIES (3)', 0, 30), at('Le conquérant', 1, 5), at('Il y a un os de Wabbit', 2, 5), at('Offrande à Fako', 3, 5),
    at('Inventaire', 1, 600), at('Visible : 122', 9, 700), at('195 514 k', 9.5, 700), at('22 468 %', 11, 720),
  ]]);
  assert.deepEqual(found.activeQuests, [1, 2, 4]);
  assert.deepEqual(found.pendingQuests, []);
  assert.equal(found.kamas, 22468);
  // Sans le montant du bas, la valeur estimée n'est pas prise pour les kamas
  assert.equal(readAll([[at('Inventaire', 1, 600), at('Visible : 122', 9, 700), at('195 514 k', 9.5, 700)]]).kamas, null);
});

test('quêtes suivies au titre illisible : reconnues au bord gauche, leurs objets demandés ne sont pas possédés', () => {
  const list = [at('SUIVTES ce) 8]', 0, 150), at('Le conquérant', 1, 20), at('xS {Gelano]', 2, 49), at('Gelano', 3, 49), at('Offrande à Fako V', 4, 20)];
  const found = readAll([[...list, at('Inventaire', 0, 1400), at('Coiffe du Bouftou', 5, 1400), at('[Gelano]', 6, 1400)]]);
  assert.deepEqual(found.activeQuests, [1, 4]);
  assert.deepEqual(found.items.map((i) => i.id), [101]);
  assert.deepEqual(readAll([[...tabs, at('Le conquérant', 4, 5), at('Offrande à Fako', 6, 5)]]).activeQuests, []);
});

test('quête suivie au nom coupé : reconnue si un seul nom commence ainsi, jamais depuis un objectif', () => {
  const read = createReader({ ...small, quests: [...small.quests, [5, 'Des donjons, encore des donjons', []], [6, 'Avis de recherche : Arakne', []], [7, 'Avis de recherche : Bouftou', []]] });
  const followed = (...lines) => read([at('QUÊTES SUIVIES (5)', 0, 40), ...lines], NO_FINDINGS, 'Lyra').activeQuests;
  assert.deepEqual(followed(at('Le conquérant', 1, 19), at('Des donjons, encore des', 3, 17)), [1, 5]);
  assert.deepEqual(followed(at('Le conquérant', 1, 19), at('Des donjons, encore des', 3, 44)), [1]);
  assert.deepEqual(followed(at('Le conquérant', 1, 19), at('Avis de recherche :', 3, 19), at('Des donjons', 5, 19)), [1]);
  assert.deepEqual(followed(at('Des donjons, encore des', 3, 19)), []);
});

test('défauts vus sur des images réelles : montant abîmé, badge collé, objets au concasseur', () => {
  // Le vrai montant, 241 421, est lu avec son symbole en chiffre de trop. Plus abîmé, ne pas se rabattre sur la valeur estimée
  assert.equal(readAll([[at('Inventaire', 0, 600), at('340 830%', 9, 700), at('241 4214', 11, 720)]]).kamas, 241421);
  assert.equal(readAll([[at('Inventaire', 0, 600), at('340 830%', 9, 700), at('241 4218', 11, 720)]]).kamas, null);
  // Deux lectures du même succès, dont une seule avec le badge
  const twice = readAll([[...tabs, ...categories, at('Le double effet Gisgoul', 4, 300), at('effet Gisgoul ENCOURS', 4, 380), at('Araknes ENCOURS', 6, 300)]]);
  assert.deepEqual(twice.unprovenAchievements, []);
  assert.deepEqual(readAll([screen('Concasseur', 'Inventaire', 'Gelano')]).items, []);
});

test('le bouton « Recettes » de l’inventaire n’est pas une fenêtre de recettes', () => {
  const inventory = [at('Inventaire', 0, 300), at('Toutes catégories', 1, 400), at('Aucun tri', 2, 300), at('RECETTES', 2, 420), at('Gelano', 5, 300)];
  assert.equal(showsForeignItems(inventory), false);
  assert.deepEqual(readAll([inventory]).items.map((i) => i.id), [100]);
  assert.equal(showsForeignItems([at('Recettes', 0, 300), at('Gelano', 5, 300)]), true);
  assert.equal(showsForeignItems([...inventory, at('Hôtel de vente', 0, 0)]), true);
});

test('les kamas viennent de l’inventaire, jamais du chat ni d’un prix', () => {
  assert.equal(readAll([screen('Inventaire', '12 345 678 kamas')]).kamas, 12345678);
  assert.equal(readAll([screen('Inventaire', 'Vends Gelano 500 000 kamas')]).kamas, null);
  assert.equal(readAll([screen('Hôtel de vente', 'Inventaire', '12 345 678 kamas')]).kamas, null);
  assert.equal(readAll([screen('Inventaire', '12 345 678', '1 234 / 5 000 pods')]).kamas, 12345678);
});

test('les objets ne sont pris que dans l’inventaire', () => {
  assert.deepEqual(readAll([screen('Inventaire', 'Gelano')]).items.map((i) => i.id), [100]);
  assert.deepEqual(readAll([screen('Gelano')]).items, []);
  assert.deepEqual(readAll([screen('Inventaire', 'Hôtel de vente', 'Gelano')]).items, []);
});

test('le panneau est reconnu par son bandeau de jeu ou par son contenu', () => {
  assert.deepEqual(readAll([screen('# Quêtes Q', 'Le conquérant')]).pendingQuests, [1]);
  assert.deepEqual(readAll([[at('Le conquérant', 0, 300), at('La première leçon', 1, 300), at('Offrande à Fako', 2, 300)]]).pendingQuests, [1, 3, 4]);
  assert.deepEqual(readAll([screen('Le conquérant')]).pendingQuests, []);
  assert.deepEqual(readAll([[at('Goules', 1), at('5/5', 1, 400), at('Araknes', 2), at('0/3', 2, 400)]]).unprovenAchievements, [11]);
  assert.deepEqual(readAll([screen('+ Inventaire (I)', 'Gelano')]).items.map((i) => i.id), [100]);
});

test('une fiche d’objet hors de l’inventaire ne vaut pas possession', () => {
  assert.deepEqual(readAll([screen('Gelano', 'Niv. 60', '5 pods', 'Effets')]).items, []);
});

test('la valeur estimée du sac n’est pas prise pour les kamas', () => {
  const kamas = at('6 813 455 K', 9);
  assert.equal(readAll([[at('INVENTAIRE', 0), kamas]]).kamas, 6813455);
  assert.equal(readAll([[at('INVENTAIRE', 0), at('1 519 907 165 K', 8), kamas]]).kamas, 6813455);
  assert.equal(readAll([[at('INVENTAIRE', 0), kamas, at('5 813 455 K', 9)]]).kamas, null);
});

test('le contraste local rend lisible un texte clair ou sombre sur fond coloré', () => {
  for (const [ink, ground] of [[240, 120], [30, 200]]) {
    const pixels = Buffer.alloc(60 * 60 * 4, ground);
    for (let y = 20; y < 40; y += 1) pixels.fill(ink, (y * 60 + 30) * 4, (y * 60 + 32) * 4);
    capture.localContrast(pixels, 60, 60, 12);
    assert.ok(pixels[(30 * 60 + 31) * 4] < 60, 'texte noir');
    assert.equal(pixels[(5 * 60 + 5) * 4], 255, 'fond blanc');
  }
});

test('le niveau n’est lu qu’à côté du nom du personnage', () => {
  assert.equal(readAll([[at('Lyra', 0), at('Niveau 187', 1)]]).level, 187);
  assert.equal(readAll([[at('Lyra', 0), at('Niveau 200', 20)]]).level, null);
  assert.equal(readAll([[at('Bouftou', 0), at('Niveau 12', 1)]]).level, null);
});

test('une ligne retirée ne revient pas et n’entraîne plus ses préalables', () => {
  const found = settlePending(readAll([screen('Quêtes', 'Le conquérant')]), true);
  assert.deepEqual(draftOf(found, new Set(['quests:1'])).quests, []);
});

test('la validation ajoute sans rien effacer', () => {
  const profile = { completedQuestIds: [99], completedAchievements: ['croc-duo'], ownedItems: [{ id: 7, name: 'Ancien' }] };
  const patch = draftToPatch(profile, { level: null, kamas: 0, quests: [1], achievements: [10], items: [{ id: 100, name: 'Gelano' }] });
  assert.deepEqual(patch, {
    completedQuestIds: [99, 1], completedAchievements: ['croc-duo', 'live-ach-10'],
    ownedItems: [{ id: 7, name: 'Ancien' }, { id: 100, name: 'Gelano' }], kamas: 0,
  });
});

test('le titre de la fenêtre donne le nom et la classe', () => {
  const classes = [{ id: 8, name: 'Iop' }, { id: 1, name: 'Féca' }];
  assert.deepEqual(readWindowTitle('Lyra - Feca - 3.7.1 - Release', classes), { name: 'Lyra', classId: 1 });
  assert.deepEqual(readWindowTitle('Dofus 3.7', classes), { name: '', classId: null });
});

test('le catalogue embarqué est complet et ses liens existent', () => {
  assert.ok(catalog.quests.length > 1900 && catalog.achievements.length > 2800 && catalog.items.length > 20000);
  const ids = new Set(catalog.quests.map(([id]) => id));
  for (const [, , needed] of [...catalog.quests, ...catalog.achievements]) for (const id of needed) assert.ok(ids.has(id));
});

test('un décor animé ne relance pas la lecture, une image unie est signalée', () => {
  const frame = Buffer.alloc(640 * 360 * 4, 40);
  const moved = Buffer.from(frame);
  for (let i = 0; i < 40; i += 1) moved[i * 4 + 1] = 200;
  const noise = Buffer.from(frame.map((v) => v + 5));
  assert.equal(capture.isSame(frame, noise), true);
  assert.equal(capture.isSame(frame, moved), false);
  assert.equal(capture.isSame(null, frame), false);
  assert.equal(capture.isBlank(frame), true);
  assert.equal(capture.isBlank(moved), false);
});

test('la capture n’agit jamais dans le jeu et n’écrit aucun fichier', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'electron', 'capture.cjs'), 'utf8');
  assert.doesNotMatch(source, /sendToHelper|SendKeys|clipboard|writeFile|https?:|fetch\(/);
});

test('seule la fenêtre du personnage est choisie sans demander', () => {
  const win = (Id, name) => ({ Id, Handle: Id * 10, ProcessName: 'Dofus', MainWindowTitle: `${name} - Feca - 3.7 - Release` });
  const lyra = { name: 'Lyra' };
  const [a, b] = [win(1, 'Lyra'), win(2, 'Borak')];
  assert.equal(pickDofusWindow([b], lyra, ''), null);
  assert.equal(pickDofusWindow([a, b], lyra, ''), a);
  assert.equal(pickDofusWindow([a, b], lyra, windowKey(b)), b);
  assert.equal(pickDofusWindow([a, win(3, 'Lyra')], lyra, ''), null);
  // Le même processus passe à un autre personnage : le choix précédent ne vaut plus
  assert.equal(pickDofusWindow([win(2, 'Autre')], lyra, windowKey(b)), null);
  // Fenêtre recréée par le même processus, ou sans identifiant sûr : jamais prise pour celle choisie
  assert.equal(pickDofusWindow([{ ...b, Handle: 99 }], lyra, windowKey(b)), null);
  for (const change of [{ Handle: undefined }, { Handle: 0 }, { Handle: -1 }, { Handle: 1.5 }, { Handle: '10' }, { Handle: 2 ** 53 }, { Id: 0 }]) {
    const unsafe = { ...a, ...change };
    assert.equal(windowKey(unsafe), '');
    assert.equal(pickDofusWindow([unsafe], lyra, ''), null);
    assert.equal(pickDofusWindow([a, unsafe], lyra, ''), null);
    assert.equal(checkDofusWindow([unsafe], unsafe), 'searching');
  }
  assert.equal(checkDofusWindow([a, b], a), 'same');
  assert.equal(checkDofusWindow([{ ...a, Handle: 99 }], a), 'searching');
  assert.equal(checkDofusWindow([b], a), 'searching');
  assert.equal(checkDofusWindow([a, { ...a, Id: 7 }], a), 'ambiguous');
  // Un lien enregistré vers un autre pseudo ne vaut pas confirmation
  assert.equal(pickDofusWindow([b], { ...lyra, dofusWindowTitle: b.MainWindowTitle }, ''), null);
});

test('un processus remplacé ou deux fenêtres homonymes ne sont jamais lus', async () => {
  const title = 'Lyra - Feca';
  const win = (Id, Handle) => ({ Id, Handle, Width: 1180, Height: 680, ProcessName: 'Dofus', MainWindowTitle: title });
  assert.deepEqual(capture.pickWindow([win(1, 50)], { title, id: 1, handle: 50 }), { title, id: 1, handle: 50, size: [1180, 680] });
  assert.equal(capture.pickWindow([win(2, 50)], { title, id: 1, handle: 50 }).status, 'not-found');
  assert.equal(capture.pickWindow([win(1, 50), win(2, 60)], { title, id: 1, handle: 50 }).status, 'ambiguous');
  assert.equal(capture.pickWindow([], { title, id: 1, handle: 50 }).status, 'not-found');
  // Le même processus a recréé sa fenêtre : la nouvelle n'est jamais adoptée sans repartir de zéro
  assert.equal(capture.pickWindow([win(1, 60)], { title, id: 1, handle: 50 }).status, 'not-found');
  for (const handle of [undefined, 0, '50']) assert.equal(capture.pickWindow([win(1, handle)], { title, id: 1, handle }).status, 'not-found');
  const [game, other] = [{ id: 'window:50:0', name: title }, { id: 'window:60:0', name: title }];
  assert.equal(capture.pickSource([other, game], { title, handle: 50 }).source, game);
  assert.equal(capture.pickSource([other], { title, handle: 50 }).status, 'not-found');
  assert.equal(capture.pickSource([other, game], { title }).status, 'not-found');
  // Une autre application au même titre, fenêtre Dofus sans identifiant connu : refus
  assert.equal(capture.pickSource([other], { title }).status, 'not-found');
  const deps = {
    desktopCapturer: { getSources: async () => [other] },
    screen: { getPrimaryDisplay: () => ({ size: { width: 1920, height: 1080 }, scaleFactor: 1 }) },
  };
  // Jeu réduit : Windows ne donne que l'image de l'autre application, qui n'est pas lue
  assert.deepEqual(await capture.readWindow(deps, { title, id: 1, handle: 50 }), { status: 'blank' });
  assert.deepEqual(await capture.readWindow(deps, { title, id: 1 }), { status: 'not-found' });
});

test('l’image demandée a la taille de la fenêtre, jamais étirée à celle de l’écran', () => {
  const screen = { getPrimaryDisplay: () => ({ size: { width: 1280, height: 720 }, scaleFactor: 1.5 }) };
  assert.deepEqual(capture.imageSize(screen, [1180, 680]), { width: 1180, height: 680 });
  assert.deepEqual(capture.imageSize(screen, [3840, 2160]), { width: 2560, height: 1440 });
  for (const unknown of [undefined, [undefined, undefined], [0, 0], [160, 28]]) assert.deepEqual(capture.imageSize(screen, unknown), { width: 1920, height: 1080 });
});

test('une preuve d’une autre colonne, trop loin ou impossible laisse le succès sans preuve', () => {
  const read = (...lines) => readAll([[at('Succès', 0), ...lines]]);
  const proven = read(at('Goules', 2), at('5/5', 2, 300));
  assert.deepEqual(proven.achievements, [11]);
  assert.deepEqual(read(at('Goules', 2), at('6/5', 2, 300)).achievements, []);
  assert.deepEqual(read(at('Goules', 2, 400), at('5/5', 2, 10)).achievements, []);
  assert.deepEqual(read(at('Goules', 2), at('5/5', 2, 1500)).achievements, []);
  const columns = read(at('Goules', 2), at('Araknes', 2, 300), at('5/5', 2, 600));
  assert.deepEqual(columns.achievements, [12]);
  assert.deepEqual(columns.unprovenAchievements, [11]);
});

test('une date impossible, une autre fenêtre ouverte ou un titre absent ne prouvent pas un succès', () => {
  const read = (...lines) => readAll([lines]);
  const title = at('Succès', 0);
  assert.deepEqual(read(title, at('Goules', 2), at('12/03/2021', 2, 300)).achievements, [11]);
  for (const date of ['99/99/9999', '31/02/2021', '12/03/1990', '12/03/2999']) {
    assert.deepEqual(read(title, at('Goules', 2), at(date, 2, 300)).achievements, [], date);
  }
  for (const proof of ['5/5', '12/03/2021']) {
    const beside = read(title, at('Métiers', 0, 300), at('Goules', 2), at(proof, 2, 300));
    assert.deepEqual([beside.achievements, beside.unprovenAchievements], [[], [11]], proof);
  }
  const untitled = read(at('Goules', 2), at('5/5', 2, 300), at('Araknes', 4), at('5/5', 4, 300));
  assert.deepEqual([untitled.achievements, untitled.unprovenAchievements], [[], [11, 12]]);
});

test('une grille sans titre d’inventaire ou de banque au-dessus d’elle est ignorée', () => {
  const grid = { x0: 500, y0: 300, x1: 800, y1: 700 };
  for (const title of ['Inventaire', '# Banque B', 'Coffre']) assert.equal(isStorageGrid([at(title, 4, 550)], grid), true, title);
  assert.equal(isStorageGrid([at('Inventaire', 4, 1500)], grid), false);
  assert.equal(isStorageGrid([at('Inventaire', 15, 550)], grid), false);
  assert.equal(isStorageGrid([at('Sorts', 4, 550)], grid), false);
  // Inventaire ouvert à côté : la grille reste celle de la fenêtre au titre le plus proche
  assert.equal(isStorageGrid([at('Inventaire', 5, 250), at('Sorts', 5, 550)], grid), false);
  assert.equal(isStorageGrid([at('Personnage', 5, 250), at('Inventaire', 5, 550)], grid), true);
  assert.equal(isStorageGrid([at('Inventaire', 0, 550)], grid), false);
  assert.equal(isStorageGrid([at('Inventaire', 4, 550)], undefined), false);
});

test('coffre ouvert à côté du sac : chaque grille a besoin de son propre titre', () => {
  const [chest, bag] = [{ x0: 100, y0: 300, x1: 500, y1: 700 }, { x0: 600, y0: 300, x1: 1000, y1: 700 }];
  const both = [at('laventaire', 4, 200), at('Imventaïre &', 4, 700)];
  assert.deepEqual([isStorageGrid(both, chest, [bag]), isStorageGrid(both, bag, [chest])], [true, true]);
  // Titre du sac illisible : celui du coffre ne vaut pas pour lui
  assert.deepEqual([isStorageGrid([both[0]], chest, [bag]), isStorageGrid([both[0]], bag, [chest])], [true, false]);
  const shop = [at('Hôtel de vente', 4, 200), both[1]];
  assert.deepEqual([isStorageGrid(shop, chest, [bag]), isStorageGrid(shop, bag, [chest])], [false, true]);
  assert.equal(isStorageGrid([at('Aventure', 4, 200)], chest), false);
});

test('une quantité partielle ne remplace pas une quantité connue plus grande', () => {
  const patch = (old, qty, atLeast) => draftToPatch({ completedQuestIds: [], completedAchievements: [], ownedItems: [{ id: 1, name: 'Bois', ...old }] }, { ...toDraft(NO_FINDINGS, small), items: [{ id: 1, name: 'Bois', qty, atLeast }] }).ownedItems[0];
  assert.equal(patch({ qty: 30 }, 10, true).qty, 30);
  assert.deepEqual(patch({ qty: 5 }, 10, true), { id: 1, name: 'Bois', qty: 10, atLeast: true });
  assert.equal(patch({ qty: 30 }, 40).qty, 40);
});

test('un total plus grand que la lecture reste, sauf si le joueur accepte la baisse', () => {
  const { loweredItems, lowerKey } = mod.exports;
  const owned = [{ id: 1, name: 'Bois', qty: 500 }, { id: 2, name: 'Fer', qty: 5 }, { id: 3, name: 'Or' }];
  const items = [{ id: 1, name: 'Bois', qty: 10 }, { id: 2, name: 'Fer', qty: 6 }, { id: 3, name: 'Or', qty: 1 }, { id: 4, name: 'Blé', qty: 2 }];
  assert.deepEqual(loweredItems(owned, items), [{ id: 1, name: 'Bois', before: 500, now: 10 }]);
  assert.deepEqual(loweredItems(undefined, items), []);
  assert.deepEqual(loweredItems(owned, [{ id: 1, name: 'Bois', qty: 10, atLeast: true }, { id: 2, name: 'Fer' }]), []);
  const save = (...accepted) => draftToPatch({ completedQuestIds: [], ownedItems: owned }, { ...toDraft(NO_FINDINGS, small), items }, new Set(accepted)).ownedItems.map((i) => i.qty);
  assert.deepEqual(save(), [500, 6, 1, 2]);
  assert.deepEqual(save(lowerKey({ id: 1, before: 500, now: 10 })), [10, 6, 1, 2]);
  // Accord donné pour d'autres nombres : une nouvelle lecture ou un total modifié entre-temps l'annule
  for (const seen of [{ before: 500, now: 3 }, { before: 400, now: 10 }, { before: 500, now: 100 }]) assert.deepEqual(save(lowerKey({ id: 1, ...seen })), [500, 6, 1, 2]);
});

test('un objet retiré de la liste n’est pas enregistré, même reconnu aussi par son icône', () => {
  const { mergeItems } = mod.exports;
  const bois = { id: 1, name: 'Bois' };
  assert.deepEqual(mergeItems([bois], [{ ...bois, qty: 4 }, { id: 2, name: 'Fer', qty: 1 }], new Set()), [{ ...bois, qty: 4 }, { id: 2, name: 'Fer', qty: 1 }]);
  assert.deepEqual(mergeItems([], [{ ...bois, qty: 4 }, { id: 2, name: 'Fer', qty: 1 }], new Set(['items:1', 'quests:2'])), [{ id: 2, name: 'Fer', qty: 1 }]);
});

test('fermer l’import pendant une lecture la libère, et la suivante repart avec de nouveaux moteurs', { timeout: 5000 }, async (t) => {
  const file = require.resolve('tesseract.js');
  const real = require.cache[file];
  let created = 0;
  let ended = 0;
  // Comme le vrai moteur : une lecture en cours au moment de l'arrêt ne répond jamais
  const createWorker = async () => { created += 1; return { setParameters: async () => {}, recognize: () => new Promise(() => {}), terminate: async () => { ended += 1; } }; };
  require.cache[file] = { id: file, filename: file, loaded: true, exports: { createWorker, OEM: {}, PSM: {} } };
  t.after(() => { if (real) require.cache[file] = real; else delete require.cache[file]; });
  const image = (width, height) => ({
    getSize: () => ({ width, height }), isEmpty: () => false, resize: (s) => image(s.width, s.height), toPNG: () => Buffer.alloc(0),
    toBitmap: () => Buffer.from(Array.from({ length: width * height * 4 }, (_, i) => (i * 7919) % 251)),
  });
  const title = 'Lyra - Feca - 3.7 - Release';
  const electron = {
    desktopCapturer: { getSources: async () => [{ name: title, id: 'window:50:0', thumbnail: image(400, 300) }] },
    nativeImage: { createFromBitmap: (_, size) => image(size.width, size.height) },
    screen: { getPrimaryDisplay: () => ({ size: { width: 400, height: 300 }, scaleFactor: 1 }) },
  };
  const target = { title, id: 1, handle: 50, size: [400, 300], fresh: true };
  const soon = () => new Promise((r) => setTimeout(r, 50));
  for (const round of [1, 2]) {
    const reading = capture.readWindow(electron, target);
    await soon();
    await capture.stopCapture();
    assert.deepEqual(await reading, { status: 'unchanged' });
    assert.deepEqual([created, ended], [2 * round, 2 * round]);
  }
  // Fermé pendant la recherche de la fenêtre : aucun moteur ne démarre pour rien
  const session = capture.captureSession();
  await capture.stopCapture();
  assert.deepEqual(await capture.readWindow(electron, { ...target, session }), { status: 'unchanged' });
  await soon();
  assert.equal(created, 4);
});

test('un nom d’objet de deux ou trois lettres, trop proche du bruit, n’est pas retenu', () => {
  const read = createReader({ ...small, items: [[1, 'Or', 1], [2, 'Gelano', 2]] });
  assert.deepEqual(read(screen('Inventaire', 'Or', 'Gelano'), NO_FINDINGS, 'Lyra').items.map((i) => i.name), ['Gelano']);
});

test('un objet mis en vente n’est pas possédé, même si le titre de l’hôtel de vente est mal lu', () => {
  for (const sign of ['| de vente', 'METTRE EN VENTE', 'Prix du lot', '2/122 lots en vente']) {
    assert.deepEqual(readAll([screen('Inventaire', sign, 'Gelano')]).items, [], sign);
  }
  assert.equal(readAll([screen('Inventaire', 'PRIX MOYEN', 'Gelano')]).items.length, 1);
});

test('l’onglet ouvert du livre de quêtes est celui au trait le plus clair', () => {
  const [width, height] = [600, 60];
  const tabs = [at('En cours (49)', 0, 20), at('Terminées (199)', 0, 200), at('Masquées (0)', 0, 400)];
  const open = (...glows) => {
    const pixels = Buffer.alloc(width * height * 4, 30);
    tabs.forEach((t, i) => pixels.fill(glows[i], (20 * width + t.x0) * 4, (20 * width + t.x1) * 4));
    return capture.readQuestTab(tabs, pixels, { width, height }, 1);
  };
  assert.deepEqual(open(210, 115, 115), { name: 'running', right: tabs[2].x1 });
  assert.equal(open(115, 210, 115).name, 'finished');
  assert.equal(open(115, 115, 210).name, 'hidden');
  assert.equal(open(115, 115, 115), null);
  assert.equal(open(130, 115, 115), null);
  assert.equal(capture.readQuestTab(tabs.slice(0, 2), Buffer.alloc(width * height * 4, 200), { width, height }, 1), null);
});

test('l’onglet ouvert classe les quêtes de la liste, jamais celle du détail', () => {
  const lines = [...screen('Quêtes Q', 'En cours (2) Terminées (9)', 'Le conquérant'), at('Offrande à Fako', 2, 900)];
  const read = (name) => createReader(small)(lines, NO_FINDINGS, 'Lyra', name && { name, right: 500 });
  assert.deepEqual([read('finished').quests, read('finished').pendingQuests], [[1], []]);
  assert.deepEqual([read('running').activeQuests, read('running').quests], [[1], []]);
  assert.deepEqual([read('hidden').quests, read('hidden').activeQuests, read('hidden').pendingQuests], [[], [], []]);
  assert.deepEqual(read(null).pendingQuests.sort(), [1, 4]);
});

test('un montant de kamas coupé ou collé à son symbole ne donne jamais un faux total', () => {
  const kamas = (...texts) => readAll([[at('Inventaire', 0), ...texts.map((t) => at(t, 9))]]).kamas;
  assert.equal(kamas('67 998', '67 998 9124'), 67998912);
  assert.equal(kamas('67 998', '67 998 9l2'), null);
  assert.equal(kamas('638 009 4284', '3 638 009 428 k'), 3638009428);
  assert.equal(kamas('638 009 4284', '3 638 009 428'), 3638009428);
  assert.equal(kamas('638 009 4284', '3 638 009 128'), null);
  assert.equal(kamas('67 998'), 67998);
  // Nombre sans séparateur plus bas (mini-carte, barre de vie) : pas un montant
  assert.equal(readAll([[at('Inventaire', 0), at('6 813 455 K', 9), at('2175,', 14, 120)]]).kamas, 6813455);
});

test('un montant sans symbole qui s’arrête avant le bord de la grille est incomplet', () => {
  const grid = { x0: 1816, y0: 372, x1: 2322, y1: 1440 };
  const kamas = (text, x1) => createReader(small)([
    { text: 'Inventaire', x0: 1571, y0: 258, x1: 1780, y1: 313 }, { text, x0: 2163, y0: 1458, x1, y1: 1477 },
  ], NO_FINDINGS, 'Lyra', null, [grid]).kamas;
  assert.equal(kamas('245 289', 2262), null);
  assert.equal(kamas('245 289 588', 2320), 245289588);
});

test('banque ouverte : ses kamas ne sont pas pris pour ceux du sac', () => {
  const kamas = (...lines) => readAll([lines]).kamas;
  const titles = [at('Banque', 0, 100), at('Inventaire', 0, 900)];
  assert.equal(kamas(...titles, at('1 597 752 k', 20, 220), at('10 316 553 k', 20, 1020)), 10316553);
  // Kamas du sac illisibles : ne pas se rabattre sur ceux de la banque
  assert.equal(kamas(...titles, at('1 597 752 k', 20, 220)), null);
  // Coffre lui aussi titré « Inventaire » : impossible de savoir lequel est le sac
  assert.equal(kamas(at('Inventaire', 0, 100), titles[1], at('1 597 752 k', 20, 220)), null);
});

test('Dofusdex : seules les lignes à pastille verte sont faites, les autres ne sont pas demandées', () => {
  const done = (line) => ({ ...line, ticked: true });
  const page = [at('Prérequis', 0, 600), done(at('Offrande à Fako', 1, 600)), done(at('Goules', 2, 600)), at('Étapes', 3, 600), at('Le conquérant', 4, 600), at('Il y a un os de Wabbit', 5, 600), at('La première leçon', 6, 600)];
  const found = readAll([page]);
  assert.deepEqual([found.quests, found.pendingQuests, found.activeQuests, found.achievements, found.unprovenAchievements], [[4], [], [], [11], []]);
  // Liste défilée : il ne reste que le bas de la fenêtre pour la reconnaître
  const scrolled = readAll([[...page.slice(1, 3), ...page.slice(4), at('[] Masquer les objectifs atteints', 9, 600)]]);
  assert.deepEqual([scrolled.quests, scrolled.pendingQuests], [[4], []]);
  // Hors du Dofusdex, une pastille verte ne prouve rien
  assert.deepEqual(readAll([[at('Quêtes', 0), done(at('Offrande à Fako', 1))]]).quests, []);
});

test('la pastille verte est vue devant le texte, pas une icône grise ni un trait fin', () => {
  const size = { width: 200, height: 40 };
  const line = { text: 'Offrande à Fako', x0: 40, y0: 10, x1: 160, y1: 24 };
  const paint = (rgb, w, x = 14) => {
    const px = Buffer.alloc(size.width * size.height * 4, 30);
    for (let y = 9; y < 25; y += 1) for (let i = x; i < x + w; i += 1) px.set([rgb[2], rgb[1], rgb[0], 255], (y * size.width + i) * 4);
    return capture.isTicked(line, px, size, 1);
  };
  assert.equal(paint([130, 220, 90], 16), true);
  assert.equal(paint([130, 220, 90], 16, 41), true);
  assert.equal(paint([200, 200, 200], 16), false);
  assert.equal(paint([130, 220, 90], 3), false);
  assert.equal(paint([250, 200, 60], 16), false);
});

test('une quantité écrite à la main pour une case ne vaut pas accord pour baisser un total', () => {
  // La règle vit dans le composant, sans écran d'essai : on vérifie que seul le choix coché part vers l'enregistrement
  const screen = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'CaptureImport.tsx'), 'utf8');
  assert.match(screen, /const lower = loweredItems\(profile\.ownedItems, draft\?\.items \?\? \[\]\);/);
  assert.match(screen, /draftToPatch\(latest\.current, draft, lowered\)/);
});
