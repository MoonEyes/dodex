const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (module, file) => module._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022' } }).outputText, file
);
const service = (name) => require(path.join(__dirname, '..', 'src', 'services', `${name}.ts`));
const { createNameSpotter, questsBefore, normalize, draftToPatch } = service('captureImport');
const { parsePastedList, matchPasted } = service('pasteList');
const { missingBeforeStep, setCount, soulStonesFor, suggestMonsters } = service('ocre');
const { findCrafts } = service('crafts');
const { goalProgress } = service('goals');
const icons = service('iconMemory');
const { READABLE_SIDE, createDigitReader, findGrid, findGrids, fingerprint, itemCells, quantityStrips } = require('../electron/slots.cjs');
const catalog = require('../src/data/captureCatalog.json');
const recipes = require('../src/data/recipes.json');

test('les préalables d’une quête sont trouvés de proche en proche, même en boucle', () => {
  const quests = [[1, 'A', [2, 3]], [2, 'B', [4]], [3, 'C', []], [4, 'D', [2]], [5, 'E', []]];
  assert.deepEqual(questsBefore([1], { quests }).sort(), [2, 3, 4]);
  assert.deepEqual(questsBefore([5, 99], { quests }), []);
});

test('une liste collée accepte les écritures courantes', () => {
  const read = (text) => parsePastedList(text).map((e) => [e.name, e.qty]);
  assert.deepEqual(read('Arabord la Cruche, 2\n- 3x Bouftou\nTofu x4\nTofu (x5)\nTofu : 6\n12 Tofu\n[Tofu] x7\nTofu 8x\nTofu\n\n42'),
    [['Arabord la Cruche', 2], ['Bouftou', 3], ['Tofu', 4], ['Tofu', 5], ['Tofu', 6], ['Tofu', 12], ['Tofu', 7], ['Tofu', 8], ['Tofu', 1]]);
  assert.deepEqual(read('Bois de Frêne, 1 200'), [['Bois de Frêne', 1200]]);
  assert.deepEqual(read('Tofu, 2 Bouftou, Larve x3'), [['Tofu', 1], ['Bouftou', 2], ['Larve', 3]]);
  assert.deepEqual(read('Tofu,2'), [['Tofu', 2]]);
});

test('les noms collés tolèrent accents et fautes, le reste est signalé', () => {
  const list = [[1, 'Arabord la Cruche'], [2, 'Bouftou']];
  assert.deepEqual(matchPasted(parsePastedList('arabord la cruchE, 1\nArabord la Cruhe\nBOUFTOU\nInconnu 3'), list), {
    found: [{ id: 1, name: 'Arabord la Cruche', qty: 2 }, { id: 2, name: 'Bouftou', qty: 1 }],
    unknown: ['Inconnu 3'],
  });
});

const monster = (id, name, stepNumber, level) => ({ id, name, stepNumber, level });
const monsters = [monster(1, 'Tofu le Fou', 1, 50), monster(2, 'Larve Élégante', 2, 51), monster(3, 'Grand Tofu', 3, 190), monster(4, 'Ptitofu', 3, 200)];

test('valider une étape de l’Ocre coche seulement ce qui manque avant elle', () => {
  assert.deepEqual(missingBeforeStep(monsters, { 1: 3 }, 3).map((m) => m.id), [2]);
  assert.deepEqual(missingBeforeStep(monsters, {}, 1), []);
  assert.deepEqual(setCount({ 1: 1 }, 1, 0), {});
  assert.deepEqual(setCount({}, 1, 150), { 1: 99 });
});

test('chaque monstre compte pour la plus petite pierre d’âme suffisante', () => {
  assert.deepEqual(soulStonesFor(monsters).map((s) => [s.name, s.qty]), [['Petite', 1], ['Moyenne', 1], ['Énorme', 1], ['Gigantesque', 1]]);
  assert.deepEqual(soulStonesFor([]), []);
});

test('la saisie rapide propose d’abord les débuts de nom', () => {
  assert.deepEqual(suggestMonsters(monsters, 'tof', normalize).map((m) => m.id), [1, 3, 4]);
  assert.deepEqual(suggestMonsters(monsters, 'elegante', normalize).map((m) => m.id), [2]);
  assert.deepEqual(suggestMonsters(monsters, '', normalize), []);
});

test('les recettes réalisables passent avant celles où il manque quelque chose', () => {
  const rows = [[10, 5, [1, 2], [2, 3]], [11, 9, [1, 3], [1, 1]], [12, 1, [4], [1]], [13, 1, [1, 3, 4, 5, 6], [1, 1, 1, 1, 1]]];
  const ideas = findCrafts(rows, new Map([[1, 7], [2, 6]]));
  assert.deepEqual(ideas.map((i) => [i.resultId, i.times, i.missing]), [[10, 2, []], [11, 0, [{ id: 3, qty: 1 }]]]);
  assert.equal(findCrafts(rows, new Map([[1, 1], [2, 6]]))[1].missing[0].qty, 1);
});

test('les recettes fournies renvoient à des objets connus', () => {
  const known = new Set(catalog.items.map((i) => i[0]));
  assert.ok(recipes.length > 4000);
  for (const [id, , ingredients, quantities] of recipes) {
    assert.ok(known.has(id) && ingredients.every((i) => known.has(i)), `recette ${id}`);
    assert.ok(ingredients.length === quantities.length && quantities.every((q) => q > 0));
  }
});

test('les objectifs donnent un pourcentage par catégorie', () => {
  const goal = (category, ...done) => ({ id: category, title: 'x', category, steps: done.map((d, i) => ({ id: `${i}`, text: 's', done: d })) });
  assert.deepEqual(goalProgress([goal('Donjons', true, false), goal('Donjons', true), goal('Kamas')]), [
    { category: 'Donjons', percent: 66 }, { category: 'Kamas', percent: 0 },
  ]);
});

test('relire un objet sans quantité conserve celle déjà saisie', () => {
  const draft = { level: null, kamas: null, quests: [], achievements: [], items: [{ id: 1, name: 'Bois' }, { id: 2, name: 'Fer', qty: 3 }] };
  const patch = draftToPatch({ completedQuestIds: [], completedAchievements: [], ownedItems: [{ id: 1, name: 'Bois', qty: 40 }] }, draft);
  assert.deepEqual(patch.ownedItems, [{ id: 1, name: 'Bois', qty: 40 }, { id: 2, name: 'Fer', qty: 3 }]);
});

// Inventaire dessiné : cases encadrées, une forme colorée par case, chiffres en segments dans le coin
const W = 700;
const H = 520;
const SIDE = 50;
const PITCH = 54;
const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
function draw(cells, { columns = 6, x0 = 200, y0 = 60, tint = () => [58, 60, 60] } = {}) {
  const px = Buffer.alloc(W * H * 4, 110);
  const rect = (x, y, w, h, [b, g, r]) => {
    for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) px.set([b, g, r, 255], (j * W + i) * 4);
  };
  cells.forEach((cell, n) => {
    const x = x0 + (n % columns) * PITCH;
    const y = y0 + Math.floor(n / columns) * PITCH;
    rect(x, y, SIDE, SIDE, tint(n));
    if (!cell) return;
    const { shape, qty } = cell;
    rect(x + 13 + (shape % 3) * 3, y + 14 + (shape % 4) * 2, 20 - (shape % 5), 24 - (shape % 7), [(shape % 3) * 110, (Math.floor(shape / 3) % 3) * 110, (Math.floor(shape / 9) % 3) * 110]);
    rect(x + 20, y + 20, 6 + (shape % 6), 9, [(shape * 191) % 241, (shape * 37) % 241, (shape * 113) % 241]);
    String(qty ?? '').split('').forEach((digit, k) => {
      const dx = x + 3 + k * 7;
      const dy = y + 2;
      const parts = { a: [0, 0, 5, 1], g: [0, 4, 5, 1], d: [0, 8, 5, 1], f: [0, 0, 1, 5], b: [4, 0, 1, 5], e: [0, 4, 1, 5], c: [4, 4, 1, 5] };
      for (const s of SEGMENTS[digit]) rect(dx + parts[s][0], dy + parts[s][1], parts[s][2], parts[s][3], [255, 255, 255]);
    });
  });
  return px;
}
const board = Array.from({ length: 24 }, (_, n) => (n === 23 ? null : { shape: n + 1, qty: n % 3 ? 10 + n : undefined }));

test('la grille de l’inventaire est repérée, un écran sans cases ne donne rien', () => {
  const grid = findGrid(draw(board), W, H);
  assert.deepEqual([grid.columns, grid.rows, grid.cells.length], [6, 4, 24]);
  assert.ok(Math.abs(grid.cells[0].x - 200) <= 2 && Math.abs(grid.cells[0].y - 60) <= 2);
  assert.equal(findGrid(Buffer.alloc(W * H * 4, 90), W, H), null);
  assert.equal(findGrid(draw(board.slice(0, 5)), W, H), null);
});

test('coffre et sac ouverts ensemble : les deux grilles sont trouvées, pas une barre de petites cases', () => {
  const one = draw(board);
  const wide = W * 2 + 40;
  const px = Buffer.alloc(wide * H * 4, 60);
  for (let y = 0; y < H; y += 1) for (const x of [0, W + 17]) one.copy(px, (y * wide + x) * 4, y * W * 4, (y + 1) * W * 4);
  const grids = findGrids(px, wide, H);
  assert.deepEqual(grids.map((g) => [g.columns, g.rows]), [[6, 4], [6, 4]]);
  assert.deepEqual(grids.map((g) => Math.round((g.cells[0].x - 200) / 10) * 10).sort((a, b) => a - b), [0, Math.round((W + 17) / 10) * 10]);
  assert.equal(findGrids(one, W, H).length, 1);
});

test('un texte posé après les objets n’est pas un objet, une case sombre entre deux est signalée', () => {
  const cells = (text) => [...text].map((c) => (c === 'o' ? [1] : null));
  assert.deepEqual(itemCells(cells('oo.oo' + 'o....' + '.....' + '...oo'), 5), { end: 6, dim: 1 });
  assert.deepEqual(itemCells(cells('ooooo' + 'ooo..'), 5), { end: 8, dim: 0 });
  assert.deepEqual(itemCells(cells('.....' + '...oo'), 5), { end: 0, dim: 0 });
});

test('une icône garde son empreinte malgré le fond, la quantité et la position', () => {
  const read = (px) => {
    const g = findGrid(px, W, H);
    const strips = quantityStrips(px, W, g.cells, g.side);
    return g.cells.map((c, i) => fingerprint(px, W, c, g.side, strips[i].box));
  };
  const before = read(draw(board));
  const after = read(draw(board.map((c) => c && { ...c, qty: 7 }), { x0: 231, y0: 77, tint: (n) => (n % 2 ? [90, 40, 30] : [30, 70, 95]) }));
  assert.equal(before[23], null);
  for (let i = 0; i < 23; i += 1) {
    const distances = after.slice(0, 23).map((print) => icons.distance(before[i], print));
    // L'application propose au moins l'objet appris sur la première lecture
    const found = icons.createRecognizer([[i, Buffer.from(before[i]).toString('base64')]])(after[i]);
    assert.ok(found.id === i || found.guesses.includes(i), `icône ${i} : ${distances[i]}`);
    assert.equal(distances.indexOf(Math.min(...distances)), i);
  }
});

test('les chiffres sont comptés dans le coin, une case sans chiffre n’en a aucun', () => {
  const px = draw(board);
  const grid = findGrid(px, W, H);
  assert.deepEqual(quantityStrips(px, W, grid.cells, grid.side).map((s) => s.marks), board.map((c) => (c?.qty ? 2 : 0)));
});

test('la ligne de filtres et les onglets collés à la grille ne sont pas pris pour des cases', () => {
  const px = draw(board);
  const box = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) px.set([75, 75, 75, 255], (y * W + x) * 4);
  };
  // Comme dans Dofus 3 : centrés sur la grille, deux bords sur quatre tombent en face de ceux d'une case
  for (let c = 0; c < 6; c += 1) box(200 + c * PITCH, 60 - PITCH + 9, SIDE, 32);
  for (let r = 0; r < 4; r += 1) box(200 - PITCH + 9, 60 + r * PITCH, 32, SIDE);
  const grid = findGrid(px, W, H);
  assert.deepEqual([grid.columns, grid.rows], [6, 4]);
  assert.ok(Math.abs(grid.cells[0].x - 200) <= 2 && Math.abs(grid.cells[0].y - 60) <= 2);
});

test('un chiffre abîmé au bon endroit donne une quantité à vérifier, pas 1', () => {
  const px = draw(board);
  const grid = findGrid(px, W, H);
  // Case 0, sans quantité : quelques traits clairs épars là où les autres cases ont leur premier chiffre
  for (const [x, y] of [[3, 2], [4, 2], [5, 3], [3, 5], [6, 6], [7, 6], [4, 8], [5, 8], [6, 10], [3, 10]]) px.fill(100, ((60 + y) * W + 200 + x) * 4, ((60 + y) * W + 200 + x) * 4 + 3);
  const strips = quantityStrips(px, W, grid.cells, grid.side);
  assert.deepEqual([strips[0].marks, strips[0].doubtful], [0, true]);
  assert.deepEqual([strips[3].marks, strips[3].doubtful], [0, false]);
});

test('un chiffre collé à une icône est retrouvé d’après les chiffres nets, jamais tronqué', () => {
  const quantities = [23, 45, 67, 89, 10, 31, 52, 74];
  const sheet = (qtys) => draw(Array.from({ length: 24 }, (_, n) => ({ shape: n + 1, qty: qtys[n % qtys.length] })));
  const stripsOf = (px) => { const g = findGrid(px, W, H); return quantityStrips(px, W, g.cells, g.side); };
  const teach = (qtys) => {
    const reader = createDigitReader();
    stripsOf(sheet(qtys)).forEach((strip, i) => { if (!strip.doubtful) reader.learn(strip, String(qtys[i % qtys.length])); });
    return reader;
  };
  const px = sheet([67]);
  // Reflet clair qui touche le bas du premier chiffre
  for (let y = 9; y < 14; y += 1) for (let x = 5; x < 9; x += 1) px.fill(200, ((60 + y) * W + 200 + x) * 4, ((60 + y) * W + 200 + x) * 4 + 3);
  const [hidden] = stripsOf(px);
  assert.equal(hidden.marks === 0 || hidden.doubtful, true);
  const known = teach(quantities).read(hidden);
  assert.ok(known === 67 || known === null, String(known));
  // Le 7 n'a jamais été vu : surtout pas « 6 »
  const [clean] = stripsOf(sheet([67]));
  assert.equal(teach(quantities).read(clean), 67);
  assert.equal(teach([26, 45, 61]).read(clean), null);
  assert.equal(createDigitReader().read(clean), null);
});

test('cases trop petites : aucune quantité devinée', () => {
  const grid = findGrid(draw(board), W, H);
  const strips = quantityStrips(draw(board), W, grid.cells, READABLE_SIDE - 1);
  assert.ok(strips.every((s) => s.marks === 0 && s.doubtful));
});

const flat = (v) => Array(400).fill(v);
const slot = (v, qty) => ({ print: flat(v), icon: '', qty });

const none = () => ({ id: null, guesses: [] });
// Tests des totaux et corrections uniquement : la correspondance est une preuve fournie par le lecteur de grille.
const proved = (stacks, slots, pairs) => icons.applySlotMatches(stacks, slots, none, new Map(pairs)).stacks;

test('piles additionnées, défilement non compté deux fois, quantité illisible à vérifier', () => {
  const small = { items: [[1, 'Bois', 5], [2, 'Fer', 6]] };
  let stacks = icons.addSlots([], [slot(10, 5), slot(10, 7), slot(100, null), slot(100, 2)], none);
  stacks = proved(stacks, [slot(10, 5), slot(200, 1)], [[0, 0]]);
  assert.deepEqual(stacks.map((s) => s.qty), [5, 7, null, 2, 1]);
  assert.equal(new Set(stacks.map((s) => s.key)).size, 5);
  const named = stacks.map((s) => ({ ...s, itemId: s.print[0] === 10 ? 1 : s.print[0] === 100 ? 2 : null }));
  assert.deepEqual(icons.stacksToItems(named, small).map((i) => [i.qty, Boolean(i.atLeast)]), [[12, false], [2, true]]);
});

test('10 et une pile illisible donnent « au moins 10 », jamais 10 ni 11 tout court', () => {
  const small = { items: [[1, 'Bois', 5]] };
  const itemsOf = (list) => icons.stacksToItems(list.map((s) => ({ ...s, itemId: 1 })), small);
  const partial = icons.addSlots([], [slot(10, 10), slot(10, null)], none);
  assert.deepEqual(itemsOf(partial), [{ id: 1, name: 'Bois', qty: 10, atLeast: true }]);
  // Une seule des deux piles revue après défilement ne rend pas le total exact
  assert.equal(itemsOf(icons.addSlots(partial, [slot(10, 10)], none))[0].atLeast, true);
  assert.deepEqual(itemsOf(proved(partial, [slot(10, 10), slot(10, 4)], [[0, 0], [1, 1]])), [{ id: 1, name: 'Bois', qty: 14 }]);
  const fixed = [{ ...partial[0], qty: 13, atLeast: false, edited: true }, { ...partial[1], removed: true }];
  assert.deepEqual(itemsOf(proved(fixed, [slot(10, 10), slot(10, null)], [[0, 0], [1, 1]])), [{ id: 1, name: 'Bois', qty: 13 }]);
  assert.deepEqual(itemsOf(icons.addSlots([], [slot(10, null)], none)), [{ id: 1, name: 'Bois' }]);
  const [idea] = findCrafts([[9, 1, [1], [5]]], new Map([[1, 10]]), 3, new Set([1]));
  assert.deepEqual([idea.times, idea.unsure], [2, true]);
});

test('aucune icône n’est demandée à DofusDB sans le choix du joueur', () => {
  const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
  for (const name of ['services/captureImport.ts', 'services/iconMemory.ts', 'components/CaptureImport.tsx', 'components/IconStacks.tsx']) {
    assert.doesNotMatch(read(name), /https?:|fetch\(/, name);
  }
  const panel = read('components/StockPanel.tsx');
  assert.match(panel, /const \[icons, setIcons\] = useState\(false\)/);
  const images = panel.match(/.*<img .*/g);
  assert.equal(images.length, 2);
  for (const line of images) assert.match(line, /\{icons && /);
});

test('une correction ou un retrait du joueur résiste aux lectures suivantes', () => {
  const [first, second] = icons.addSlots([], [slot(10, 50), slot(100, 3)], none);
  const stacks = proved([{ ...first, qty: 5, edited: true, itemId: 1 }, { ...second, itemId: 2, removed: true }], [slot(10, 50), slot(100, 3)], [[0, 0], [1, 1]]);
  assert.equal(stacks.length, 2);
  const small = { items: [[1, 'Bois', 5], [2, 'Fer', 6]] };
  assert.deepEqual(icons.stacksToItems(stacks, small).map((i) => [i.name, i.qty]), [['Bois', 5]]);
  assert.equal(icons.learnIcons([], stacks).length, 1);
});

test('une infobulle d’objet est repérée même sans titre d’inventaire', () => {
  assert.equal(createNameSpotter({ items: [[1, 'Laine de Bouftou', 1]] })([{ text: 'xS [Laine de Bouftou]', x0: 0, y0: 0, x1: 9, y1: 9 }]), false);
  const shows = createNameSpotter({ items: [[1, 'Gelano', 5], [2, 'Banque', 6]] });
  assert.equal(shows([{ text: 'Banque' }, { text: 'Gelano' }]), true);
  assert.equal(shows([{ text: 'Banque' }, { text: '12 345' }]), false);
});

test('une icône nommée est reconnue ensuite, une icône seulement proche est proposée', () => {
  const stack = (itemId, v, qty = 1) => ({ key: v + qty, print: flat(v), icon: '', qty, itemId, shots: [1] });
  const memory = icons.learnIcons([], [stack(1, 10), stack(2, 100), stack(null, 200)]);
  const recognize = icons.createRecognizer(memory);
  assert.deepEqual(recognize(flat(10)), { id: 1, guesses: [] });
  assert.deepEqual(recognize(flat(11)), { id: null, guesses: [1] });
  assert.deepEqual(recognize(flat(200)), { id: null, guesses: [] });
  // La même image sous un autre nom : les deux sont gardés et le joueur est interrogé
  assert.deepEqual(icons.createRecognizer(icons.learnIcons(memory, [stack(3, 10)]))(flat(10)), { id: null, guesses: [3, 1] });
  assert.equal(icons.createRecognizer([...memory, ...icons.learnIcons([], [stack(4, 11)])])(flat(10)).id, null);
  const small = { items: [[1, 'Bois', 5], [2, 'Fer', 6]] };
  assert.deepEqual(icons.stacksToItems([stack(1, 10, 4), stack(1, 50, 2), stack(2, 100, null), stack(null, 0)], small).map((i) => [i.name, i.qty]), [['Bois', 6], ['Fer', undefined]]);
});
