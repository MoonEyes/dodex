const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');
const ts = require('typescript');

const file = path.join(__dirname, '..', 'src', 'services', 'captureImport.ts');
const mod = new Module(file, module);
mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022' } }).outputText, file);
const { NO_FINDINGS, createMatcher, createReader, draftToPatch, readWindowTitle, settleAchievements, settlePending, showsForeignItems, toDraft } = mod.exports;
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

test('défauts vus sur des images réelles : montant abîmé, badge collé, objets au concasseur', () => {
  // Le vrai montant, 241 421, est lu avec un chiffre de trop : ne pas se rabattre sur la valeur estimée
  assert.equal(readAll([[at('Inventaire', 0, 600), at('340 830%', 9, 700), at('241 4214', 11, 720)]]).kamas, null);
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
  assert.deepEqual(readAll([[at('Goules', 1), at('5/5', 1, 400), at('Araknes', 2), at('0/3', 2, 400)]]).achievements, [11]);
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
