const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');
const ts = require('typescript');

const file = path.join(__dirname, '..', 'src', 'services', 'iconMemory.ts');
const mod = new Module(file, module);
mod.filename = file;
mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022' } }).outputText, file);
const { addSlots, applySlotMatches, createGridReader, emptyGridRead, interruptGridRead, resolveRepeatPage, resolveReviewOverlap, unprovenPiles, createRecognizer, doubleDoubts, isLearned, learnIcons, otherPile, samePile, stacksToItems, lookalikes } = mod.exports;

// Empreintes inventées : 100 blocs de 4 valeurs. Aucune image de jeu.
const BASE = Array.from({ length: 400 }, (_, i) => [200, 90, 110, 70][i % 4]);
/** `blocks` blocs modifiés de `delta` à partir du bloc `from` : écart moyen = blocks × 4 × delta / 100. */
const print = (blocks = 0, delta = 0, from = 0) => BASE.map((v, i) => (Math.floor(i / 4) >= from && Math.floor(i / 4) < from + blocks ? v - delta : v));
// Trois « runes » : même forme, seul un petit signe change
const [ME, AR, SO] = [print(), print(8, 50, 60), print(8, 50, 80)];
const catalog = { items: [[1, 'Rune Me', 11], [2, 'Rune Ar', 12], [3, 'Rune So', 13], [4, 'Relique', 14], [5, 'Arc', 14]] };
const slot = (p, qty) => ({ print: p, qty, icon: '' });
const b64 = (p) => Buffer.from(p).toString('base64');
const memory = (...entries) => entries.map(([id, p]) => [id, b64(p)]);
const read = (stacks, slots, known = [], twins) => addSlots(stacks, slots, createRecognizer(known, twins));
// Pour les essais des corrections manuelles seulement : la preuve a déjà été établie par le lecteur de grille.
const proved = (stacks, slots, pairs) => applySlotMatches(stacks, slots, createRecognizer([]), new Map(pairs)).stacks;
const name = (stacks, ...ids) => stacks.map((s, i) => (ids[i] ? { ...s, itemId: ids[i] } : s));
const totals = (stacks) => stacksToItems(stacks, catalog).map((i) => [i.id, i.qty, !!i.atLeast]);

test('trois objets qui ne diffèrent que par un petit signe ne font pas une seule pile', () => {
  const stacks = read([], [slot(ME, 5), slot(AR, 700), slot(SO, 33)]);
  assert.deepEqual(stacks.map((s) => s.qty), [5, 700, 33]);
});

test('chaque icône est reconnue avant tout regroupement', () => {
  const [a, b] = [print(), print(100, 4)];
  const stacks = read([], [slot(a, 2), slot(b, 3)], memory([1, a], [2, b]));
  assert.deepEqual(totals(stacks), [[1, 2, false], [2, 3, false]]);
});

test('une icône seulement ressemblante est proposée, pas enregistrée', () => {
  const stacks = read([], [slot(AR, 700)], memory([1, ME]));
  assert.equal(stacks[0].itemId, null);
  assert.deepEqual(stacks[0].guesses, [1]);
  assert.deepEqual(totals(stacks), []);
  assert.deepEqual(totals(name(stacks, 2)), [[2, 700, false]]);
});

test('une proposition sans réponse laisse le total de cet objet comme un minimum', () => {
  const stacks = read([], [slot(ME, 5), slot(AR, 700)], memory([1, ME]));
  assert.deepEqual(totals(stacks), [[1, 5, true]]);
});

test('un objet qui partage son icône avec un autre est toujours demandé', () => {
  const twins = lookalikes(catalog);
  assert.deepEqual([...twins.keys()], [4, 5]);
  const [stack] = read([], [slot(ME, 1)], memory([4, ME]), twins);
  assert.equal(stack.itemId, null);
  assert.deepEqual(stack.guesses, [4]);
});

test('nommer un objet n’efface pas l’image d’un objet qui lui ressemble', () => {
  const learned = learnIcons(memory([2, AR]), name(read([], [slot(ME, 1)]), 1));
  assert.deepEqual(learned.map((e) => e[0]), [2, 1]);
  assert.equal(read([], [slot(AR, 1)], learned)[0].itemId, 2);
});

test('deux objets à la même image sont gardés tous les deux, et le joueur est interrogé', () => {
  const learned = learnIcons(memory([1, ME], [3, SO]), name(read([], [slot(ME, 1)]), 2));
  assert.deepEqual(learned.map((e) => e[0]), [1, 3, 2]);
  assert.ok(learned.every(isLearned));
  const [stack] = read([], [slot(ME, 1)], learned);
  assert.equal(stack.itemId, null);
  assert.deepEqual(stack.guesses.slice(0, 2), [2, 1]);
});

test('des icônes connues pour être indiscernables sont toujours demandées', () => {
  // Deux numéros d'icône de la liste : aucune image
  const [first, second] = require('../src/data/lookalikeIcons.json').groups[0];
  const pair = { items: [[1, 'Un', first], [2, 'Deux', second], [3, 'Seul', 999999999]] };
  const same = lookalikes(pair);
  assert.deepEqual([...same.keys()], [1, 2]);
  const [stack] = read([], [slot(ME, 3)], memory([1, ME]), same);
  assert.equal(stack.itemId, null);
  assert.deepEqual(stack.guesses, [1]);
});

test('une case qui hésite entre deux objets n’est pas fondue dans une pile certaine', () => {
  const known = memory([1, print()], [2, print(100, 2)]);
  const first = read([], [slot(print(), 10)], known);
  assert.equal(first[0].itemId, 1);
  const stacks = read(first, [slot(print(25, 1), 10)], known);
  assert.equal(stacks.length, 2);
  assert.equal(stacks[1].itemId, null);
});

test('« même pile » est annulée quand les deux piles sont vues ensemble', () => {
  const again = print(100, 3);
  const stacks = name(read(read([], [slot(ME, 10)]), [slot(again, 10)]), 1, 1);
  const [[key, firstPile]] = [...doubleDoubts(stacks)];
  const merged = samePile(stacks, key, firstPile.key);
  assert.deepEqual(totals(merged), [[1, 10, false]]);
  assert.deepEqual(totals(proved(merged, [slot(ME, 10), slot(again, 10)], [[0, 0], [1, 1]])), [[1, 20, false]]);
});

test('une case sans réponse rend incertains tous les objets proposés', () => {
  const stacks = read([], [slot(SO, 10), slot(print(), 600)], memory([2, print(100, 1)], [1, print(100, 3)]));
  assert.deepEqual(stacks[1].guesses, [2, 1]);
  assert.deepEqual(totals(name(stacks, 1)), [[1, 10, true]]);
});

test('sans rangs de grille, aucune case ressemblante ne disparaît', () => {
  const other = (n) => slot(print(100, 10 * n), 1);
  const first = read([], [slot(ME, 1), other(1), other(2), other(3), other(4), other(5)]);
  // Les trois dernières remontent de trois places ; l'image de la première reparaît plus loin
  const stacks = read(first, [other(3), other(4), other(5), slot(ME, 1)]);
  assert.equal(stacks.length, 10);
  assert.ok(stacks.every((s) => s.shots.length === 1));
});

test('beaucoup d’images d’un même objet n’en font pas oublier d’autres', () => {
  let learned = memory([2, AR]);
  for (let i = 1; i <= 20; i += 1) learned = learnIcons(learned, name(read([], [slot(print(100, i), 1)]), 1));
  assert.equal(learned.filter((e) => e[0] === 1).length, 4);
  // Mémoire pleine : les images en double partent avant le seul exemplaire d'un objet
  const full = [[2, b64(AR)], ...Array.from({ length: 1499 }, (_, i) => [100 + Math.floor(i / 2), b64(print(100, i % 2 ? 9 : 3))])];
  const after = learnIcons(full, name(read([], [slot(ME, 1)]), 1));
  assert.equal(after.length, 1500);
  assert.ok(after.some((e) => e[0] === 2));
});

test('une image relue sans preuve reste distincte, seul le minimum est compté', () => {
  const known = memory([1, ME], [2, AR]);
  let stacks = read([], [slot(ME, 5), slot(AR, 7)], known);
  stacks = read(stacks, [slot(AR, 7)], known);
  assert.deepEqual(totals(stacks), [[1, 5, false], [2, 7, true]]);
  assert.equal(doubleDoubts(stacks).size, 1);
});

test('la même image avec un autre nombre peut être un autre objet : la pile reste à part', () => {
  const stacks = read(read([], [slot(ME, 500)]), [slot(ME, 10)]);
  assert.deepEqual(stacks.map((s) => s.qty), [500, 10]);
  assert.deepEqual(totals(name(stacks, 1, 1)), [[1, 500, true]]);
  assert.deepEqual(totals(name(stacks, 1, 2)), [[1, 500, false], [2, 10, false]]);
});

test('deux cases à la même image vues ensemble restent deux piles', () => {
  const first = read([], [slot(ME, 3), slot(ME, 4)]);
  const stacks = proved(first, [slot(ME, 4), slot(ME, 3)], [[0, 1], [1, 0]]);
  assert.deepEqual(stacks.map((s) => s.qty), [3, 4]);
  assert.deepEqual(totals(name(stacks, 1, 1)), [[1, 7, false]]);
});

test('deux piles d’un objet jamais vues ensemble : ni additionnées ni remplacées sans réponse', () => {
  const again = print(100, 3); // la même case, un peu différente
  const stacks = name(read(read([], [slot(ME, 5)]), [slot(again, 7)]), 1, 1);
  assert.equal(stacks.length, 2);
  assert.deepEqual(totals(stacks), [[1, 7, true]]);
  const [[key, first]] = [...doubleDoubts(stacks)];
  assert.deepEqual(totals(samePile(stacks, key, first.key)), [[1, 7, true]]);
  assert.deepEqual(totals(otherPile(stacks, key, first.key)), [[1, 12, false]]);
  // La réponse tient à la lecture suivante
  assert.deepEqual(totals(read(samePile(stacks, key, first.key), [slot(again, 7)])), [[1, 7, true]]);
  assert.equal(doubleDoubts(read(samePile(stacks, key, first.key), [slot(again, 7)])).size, 0);
});

test('une pile retirée ne revient pas, une quantité saisie n’est pas relue', () => {
  const first = read([], [slot(ME, 5), slot(AR, 7)]);
  const stacks = proved([{ ...first[0], removed: true }, { ...first[1], edited: true, qty: 9 }], [slot(ME, 5), slot(AR, 7)], [[0, 0], [1, 1]]);
  assert.equal(stacks.length, 2);
  assert.deepEqual(totals(name(stacks, 1, 2)), [[2, 9, false]]);
});

// --- Empreinte fine : vraie lecture d'icônes dessinées (formes lissées, aucune image de jeu) ---

const { fingerprint } = require('../electron/slots.cjs');
const { nearIcons, askedItems } = mod.exports;

/**
 * Case encadrée de `side` points, décalée de `dx`, `dy` fraction de point avec son cadre : un disque, un carré et un
 * signe `mark`, plus les formes de `extra`. `scale` réduit l'icône dans sa case.
 */
function cell(side, { dx = 0, dy = 0, mark = 0, back = 58, extra = [], scale = 1 } = {}) {
  const width = side + 8;
  const pixels = Buffer.alloc(width * width * 4, 30);
  const inside = [
    (x, y) => ((x - 0.45) ** 2 + (y - 0.6) ** 2 < 0.22 ** 2 ? [40, 170, 220] : null),
    (x, y) => (x > 0.52 && x < 0.76 && y > 0.36 && y < 0.58 ? [200, 120, 40] : null),
    (x, y) => (mark && Math.abs(x - 0.4 - mark * 0.06) < 0.05 && Math.abs(y - 0.62) < 0.07 ? [30, 30, 240] : null),
    ...extra,
  ].reverse();
  const at = (px, py) => {
    const [x, y] = [px - 4 - dx, py - 4 - dy];
    if (x < 0 || y < 0 || x >= side || y >= side) return [30, 30, 30];
    if (x < 1.2 || y < 1.2 || x >= side - 1.2 || y >= side - 1.2) return [104, 104, 104];
    const [u, v] = [(x / side - 0.5) / scale + 0.5, (y / side - 0.6) / scale + 0.6];
    return inside.map((shape) => shape(u, v)).find(Boolean) ?? [back, back, back];
  };
  for (let y = 0; y < width; y += 1) for (let x = 0; x < width; x += 1) {
    const sum = [0, 0, 0];
    for (let s = 0; s < 16; s += 1) at(x + ((s % 4) + 0.5) / 4, y + (Math.floor(s / 4) + 0.5) / 4).forEach((c, i) => { sum[i] += c / 16; });
    pixels.set(sum.map(Math.round), (y * width + x) * 4);
  }
  return fingerprint(pixels, width, { x: 4, y: 4 }, side);
}
const VIEWS = [[64, {}], [64, { dx: 0.4, dy: 0.7 }], [64, { dy: 0.5 }], [52, {}], [86, { dx: 0.3 }]];
const learnt = (id, print) => learnIcons([], name(read([], [slot(print, 1)]), id));

test('après un défilement ou à une autre taille : l’objet nommé est reconnu, celui au petit signe différent est demandé', () => {
  const memory = learnt(1, cell(64, { mark: 1 }));
  for (const [side, at] of VIEWS) {
    const [same, other] = read([], [slot(cell(side, { ...at, mark: 1 }), 7), slot(cell(side, { ...at, mark: 3 }), 7)], memory);
    assert.equal(same.itemId, 1, `${side} ${JSON.stringify(at)}`);
    assert.equal(other.itemId, null, `${side} ${JSON.stringify(at)}`);
  }
});

test('une réponse d’avant, sans empreinte fine, sert toujours, et la nouvelle la remplace', () => {
  const print = cell(64);
  const before = memory([1, print.slice(0, 400)]);
  assert.ok(isLearned(before[0]));
  assert.equal(read([], [slot(print, 3)], before)[0].itemId, 1);
  assert.deepEqual(read([], [slot(cell(52), 3)], before)[0].guesses, [1]);
  const after = learnIcons(before, name(read([], [slot(print, 3)], before), 1));
  assert.equal(after.length, 1);
  assert.equal(Buffer.from(after[0][1], 'base64').length, 800);
  assert.ok(after.every(isLearned));
  assert.equal(read([], [slot(cell(52), 3)], after)[0].itemId, 1);
  // Un autre nom sur la même image : les deux réponses restent, et la question est posée
  const both = learnIcons(before, name(read([], [slot(print, 3)]), 2));
  assert.deepEqual(both.map((e) => e[0]), [1, 2]);
  assert.equal(read([], [slot(print, 3)], both)[0].itemId, null);
});

test('des cases dessinées sans géométrie de rangées communes restent distinctes', () => {
  const shots = (at) => [0, 1, 2, 3, 4].map((mark) => slot(cell(64, { ...at, mark }), 10 + mark));
  const stacks = read(read([], shots({})), shots({ dy: 0.5 }).slice(1));
  assert.equal(stacks.length, 9);
  assert.ok(stacks.every((s) => s.shots.length === 1));
});

test('une case à l’image identique ne suffit pas à prouver un déplacement sans grille', () => {
  // Images franchement différentes, sauf la dernière, identique à la première
  const of = (n) => slot(print(20, 150, n * 20), 1);
  const stacks = read(read([], [0, 1, 2, 3, 4].map(of)), [1, 2, 3, 4].map(of).concat(of(0)));
  assert.equal(stacks.length, 10);
  assert.ok(stacks.every((s) => s.shots.length === 1));
});

test('les images presque identiques à une autre sont toujours demandées', () => {
  assert.ok(nearIcons.size > 500);
  const [icon] = nearIcons;
  const items = { items: [[1, 'Sosie', icon], [2, 'Seul', 999999999]] };
  const asked = askedItems(items);
  assert.deepEqual([...asked], [1]);
  const print = cell(64);
  assert.equal(read([], [slot(print, 1)], learnt(1, print), asked)[0].itemId, null);
});

test('des voisines presque pareilles, à un autre endroit du sac, ne sont pas fondues pour trois cases de suite', () => {
  // Écart fin de 3 entre chaque case et sa jumelle : assez proche pour un défilement, pas identique
  const fine = (n, shift) => [...print(), ...Array.from({ length: 256 }, (_, i) => (Math.floor(i / 32) === n ? 120 : 40) + shift), ...Array(144).fill(60)];
  const first = read([], [0, 1, 2, 3, 4].map((n) => slot(fine(n, 0), 1)));
  assert.equal(read(first, [0, 1, 2].map((n) => slot(fine(n, 3), 1))).length, 8);
});

test('sur un fond sombre, deux icônes qui ne diffèrent que par la teinte d’une zone peu contrastée ne sont pas confondues', () => {
  const back = 30;
  const tint = (colour) => [(x, y) => (x > 0.14 && x < 0.4 && y > 0.66 && y < 0.9 ? colour : null)];
  const memory = learnt(1, cell(64, { back, extra: tint([70, 30, 30]) }));
  assert.equal(read([], [slot(cell(64, { back, extra: tint([70, 30, 30]) }), 1)], memory)[0].itemId, 1);
  const [stack] = read([], [slot(cell(64, { back, extra: tint([30, 30, 70]) }), 300)], memory);
  assert.equal(stack.itemId, null);
  assert.deepEqual(stack.guesses, [1]);
});

test('la même forme dessinée plus petite dans sa case n’est pas nommée', () => {
  const memory = learnt(1, cell(64));
  assert.equal(read([], [slot(cell(64, { scale: 0.85 }), 300)], memory)[0].itemId, null);
});

test('après une réponse d’avant, un objet proche appris depuis fait toujours demander', () => {
  const [a, b] = [print(), print(100, 1)];
  const later = [...b, ...Array(400).fill(200)];
  const [stack] = read([], [slot([...a, ...Array(400).fill(10)], 1)], [...memory([1, a]), ...memory([2, later])]);
  assert.equal(stack.itemId, null);
});

// --- Continuité géométrique : empreintes synthétiques sans aucune image de jeu ---
const gridPrint = (n, shift = 0) => [
  ...Array.from({ length: 400 }, (_, i) => Math.floor(i / 12) === n ? 180 : 40),
  ...Array.from({ length: 256 }, (_, i) => (Math.floor(i / 8) === n ? 180 : 40) + shift),
  ...Array(144).fill(60),
];
const gridOf = (slots, patch = {}) => ({ role: 'inventaire', columns: 5, rows: 4, side: 64, dim: 0,
  area: { x0: 10, y0: 20, x1: 346, y1: 288 }, slots: slots.map((s, rank) => ({ rank, ...s })), ...patch });
const seq = (from, length, shift = 0, qty = (n) => n + 1) => Array.from({ length }, (_, i) => slot(gridPrint(from + i, shift), qty(from + i)));
const firstView = () => seq(0, 20);
const nextView = (anchorRanks = [0, 6, 12]) => seq(5, 20, 2).map((s, i) => anchorRanks.includes(i) ? slot(gridPrint(i + 5), i + 6) : s);
const twoViews = (a, b, known = [], twins) => {
  const reader = createGridReader(known, twins);
  return reader(reader(emptyGridRead(), [a]), [b]);
};
const common = (state) => state.stacks.filter((s) => s.shots.length > 1).length;
const actions = (state) => { const doubts = doubleDoubts(state.stacks); return state.stacks.filter((s) => !s.removed && (s.itemId === null || s.qty === null || s.atLeast || doubts.has(s.key))).length; };

test('cinq nouvelles voisines : les deux rangées distinctes restent séparées, quantité lue ou illisible', () => {
  for (const qty of [() => 1, () => null]) {
    const a = gridOf(seq(0, 5, 0, qty)), b = gridOf(seq(0, 5, 2, qty));
    const state = twoViews(a, b);
    assert.equal(state.stacks.length, 10);
    assert.equal(common(state), 0);
    assert.equal(unprovenPiles(state.stacks), 5);
    assert.ok(state.stacks.every((s) => s.itemId === null));
  }
});

test('trois ancres sûres proposent les douze images dérivées, sans les confondre automatiquement', () => {
  // V3 associait les quinze cases par la seule géométrie. Le refus a démontré qu’une quasi-jumelle
  // peut remplacer une case dans ce recouvrement. Seules les trois ancres exactes sont liées.
  const state = twoViews(gridOf(firstView()), gridOf(nextView()));
  assert.equal(state.stacks.length, 37);
  assert.equal(common(state), 3);
  assert.equal(unprovenPiles(state.stacks), 12);
  assert.equal(state.reviewOverlaps.length, 1);
  assert.equal(state.reviewOverlaps[0].pairs.length, 12);
  const confirmed = resolveReviewOverlap(state, state.reviewOverlaps[0].id, true);
  assert.equal(confirmed.stacks.filter(s => !s.removed).length, 25);
  assert.equal(common(confirmed), 15);
  assert.equal(unprovenPiles(confirmed.stacks), 0);
});

test('vrai défilement sans trois ancres réparties : 40 piles et doute explicite', () => {
  for (const anchors of [[], [0,1], [0,1,2]]) {
    const state = twoViews(gridOf(firstView()), gridOf(nextView(anchors)));
    assert.equal(state.stacks.length, 40);
    assert.equal(common(state), 0);
    assert.equal(unprovenPiles(state.stacks), 15);
  }
});

test('quantité illisible préserve les ancres ; une contradiction hors ancre interdit le choix groupé', () => {
  const a = gridOf(firstView()), b = nextView();
  b[0].qty = b[4].qty = null;
  const yes = twoViews(a, gridOf(b));
  assert.equal(common(yes), 3);
  assert.equal(yes.stacks[5].qty, 6);
  const confirmed = resolveReviewOverlap(yes, yes.reviewOverlaps[0].id, true);
  assert.equal(common(confirmed), 15);
  assert.equal(confirmed.stacks[9].qty, 10);
  const contradiction = nextView(); contradiction[4].qty = 9999;
  const no = twoViews(a, gridOf(contradiction));
  assert.equal(common(no), 3);
  assert.equal(no.stacks.length, 37);
  assert.equal(no.reviewOverlaps.length, 0);
  assert.equal(no.stacks[9].qty, 10);
  assert.equal(no.stacks.filter(s => s.qty === 9999 && s.itemId === null).length, 1);
});

test('pas de rang compacté, pas de défilement entre deux grilles de rôle, position ou côté différent', () => {
  const a = gridOf(firstView()), b = gridOf(nextView());
  for (const altered of [{ ...b, role: 'banque' }, { ...b, area: { ...b.area, x0: 50 } }, { ...b, side: 66 }, { ...b, columns: 4 }, { ...b, slots: b.slots.filter((s) => s.rank !== 4), dim: 1 }, { ...b, slots: b.slots.map(({rank, ...s}) => s) }]) {
    const s = twoViews(a, altered);
    assert.equal(common(s), 0);
    assert.equal(s.stacks.length, a.slots.length + altered.slots.length);
  }
});

test('une interruption retire toute preuve et deux panneaux identiques ne peuvent se prêter des ancres', () => {
  const reader = createGridReader([]), a = gridOf(firstView()), b = gridOf(nextView());
  const stopped = interruptGridRead(reader(emptyGridRead(), [a]));
  assert.equal(common(reader(stopped, [b])), 0);
  const doubled = reader(reader(emptyGridRead(), [a, a]), [b]);
  assert.equal(common(doubled), 0);
});

test('si une ancre a un sosie dans une vue, elle ne vote pas, même avec une autre quantité', () => {
  const a = firstView(), b = nextView();
  a[1] = slot(gridPrint(5), 99); // rival de l’ancre old rank 5
  const no = twoViews(gridOf(a), gridOf(b));
  assert.equal(common(no), 0);
});

test('une mémoire pleine n’autorise pas un nom automatique pour une nouvelle voisine non prouvée', () => {
  const known = memory(...Array.from({length: 25}, (_,i) => [i+1, gridPrint(i)]), ...Array.from({length: 1475}, (_,i) => [1000+i, Array(800).fill(255)]));
  assert.equal(known.length, 1500);
  const yes = twoViews(gridOf(firstView()), gridOf(nextView()), known);
  assert.equal(common(yes), 3);
  assert.equal(yes.stacks.length, 37);
  // Les douze empreintes nouvelles ne sont pas les variantes exactement apprises.
  assert.equal(actions(yes), 12);
  assert.equal(yes.reviewOverlaps[0].pairs.length, 12);
  const confirmed = resolveReviewOverlap(yes, yes.reviewOverlaps[0].id, true);
  assert.equal(confirmed.stacks.filter(s => !s.removed).length, 25);
  assert.equal(actions(confirmed), 0);
  const a = gridOf(seq(0, 5, 0, () => 1)), b = gridOf(seq(0, 5, 2, () => 1));
  const no = twoViews(a, b, known);
  assert.equal(no.stacks.length, 10);
  assert.deepEqual(no.stacks.slice(0,5).map((s) => s.itemId), [1,2,3,4,5]);
  assert.ok(no.stacks.slice(5).every((s) => s.itemId === null && s.unproven?.length));
  assert.equal(actions(no), 5);
  const items = stacksToItems(no.stacks, {items:Array.from({length:5},(_,i)=>[i+1,`Objet ${i}`,i+100])});
  assert.equal(items.length, 5);
  assert.ok(items.every((i) => i.qty === 1 && i.atLeast));
});

test('une icône connue voisine dans la mémoire empêche une ancre', () => {
  const known = memory([1000, gridPrint(5, 2)]);
  const state = twoViews(gridOf(firstView()), gridOf(nextView()), known);
  assert.equal(common(state), 0);
});

test('une nouvelle case identique à une case sortie reste une autre pile si la rangée est prouvée', () => {
  const a = firstView(), b = nextView();
  b[19] = slot(gridPrint(0), 1);
  const state = twoViews(gridOf(a), gridOf(b));
  assert.equal(common(state), 3);
  assert.equal(state.stacks.length, 37);
  const confirmed = resolveReviewOverlap(state, state.reviewOverlaps[0].id, true);
  assert.equal(common(confirmed), 15);
  assert.equal(confirmed.stacks.filter(s => !s.removed).length, 25);
  assert.equal(confirmed.stacks[0].shots.length, 1);
  assert.equal(confirmed.stacks.at(-1).shots.length, 1);
  assert.equal(confirmed.stacks.at(-1).removed, undefined);
});


test('une pile retirée manuellement ne revient jamais nommée sans nouvelle preuve', () => {
  const known = memory(...Array.from({length: 5}, (_,i) => [i+1, gridPrint(i)]));
  const reader = createGridReader(known);
  const a = gridOf(seq(0,5));
  const first = reader(emptyGridRead(), [a]);
  first.stacks[0] = { ...first.stacks[0], removed: true };
  const after = reader(first, [a]);
  // Le retrait reste sur la même case d'une page exactement revue, sans créer de doublon.
  assert.equal(after.stacks.length, 5);
  assert.equal(after.stacks[0].removed, true);
  assert.equal(after.stacks.filter((s) => !s.removed && s.itemId === 1).length, 0);
  const similar = reader(interruptGridRead(after), [gridOf(seq(0, 5, 2))]);
  assert.equal(similar.stacks.length, 10);
  assert.equal(similar.stacks.filter((s) => !s.removed && s.itemId === 1).length, 0);
  assert.equal(similar.stacks[5].itemId, null);
  assert.ok(similar.stacks[5].unproven.includes(first.stacks[0].key));
});

test('une lecture illisible ne fait pas oublier la dernière quantité lue avant contradiction', () => {
  const reader = createGridReader([]);
  const a = firstView(), b = firstView(), c = firstView();
  b[1].qty = null; c[1].qty = 300;
  const first = reader(emptyGridRead(), [gridOf(a)]);
  const second = reader(first, [gridOf(b)]);
  assert.equal(second.stacks.length, 20);
  assert.equal(second.stacks[1].read, 2);
  const third = reader(second, [gridOf(c)]);
  // Une contradiction locale ne doit pas oublier les dix-neuf autres piles.
  assert.equal(third.stacks.length, 21);
  assert.equal(third.stacks[1].shots.length, 2);
  assert.equal(third.stacks[1].read, 2);
  assert.equal(third.stacks[1].qty, 2);
  assert.equal(third.stacks.at(-1).qty, 300);
  assert.ok(third.stacks.filter((s, i) => i < 20 && i !== 1).every(s => s.shots.length === 3));
  assert.equal(unprovenPiles(third.stacks), 1);
  assert.equal(third.reviewOverlaps.length, 0);
});


test('trois ancres immobiles ne prouvent pas les dix-sept cases remplacées par un tri ou filtre', () => {
  const a = firstView(), b = seq(0,20,2).map((s,i) => [0,6,12].includes(i) ? a[i] : s);
  const state = twoViews(gridOf(a), gridOf(b));
  assert.equal(common(state), 0);
  assert.equal(state.stacks.length, 40);
  assert.equal(unprovenPiles(state.stacks), 20);
  // Deux vues immobiles entièrement strictes gardent la preuve si elles ont assez d’ancres uniques.
  assert.equal(common(twoViews(gridOf(a), gridOf(a))), 20);
});

test('changement du nombre de rangées ou de l’étendue de grille : aucune preuve, même si les cases concordent', () => {
  const a = gridOf(firstView()), b = gridOf(nextView());
  for (const altered of [{ ...b, rows: 6, area: { ...b.area, y1: 420 } }, { ...b, area: { ...b.area, x1: 352 } }]) {
    const state = twoViews(a, altered);
    assert.equal(common(state), 0);
    assert.equal(state.stacks.length, 40);
  }
});


test('la preuve réelle de défilement garde le retrait et la quantité corrigée à la main', () => {
  const reader = createGridReader([]);
  const first = reader(emptyGridRead(), [gridOf(firstView())]);
  first.stacks[5] = { ...first.stacks[5], removed: true };
  first.stacks[6] = { ...first.stacks[6], edited: true, qty: 999, itemId: 77 };
  const after = reader(first, [gridOf(nextView())]);
  assert.equal(common(after), 3);
  assert.equal(after.stacks.length, 37);
  assert.equal(after.stacks[5].removed, true);
  assert.equal(after.stacks[6].qty, 999);
  assert.equal(after.stacks[6].itemId, 77);
  assert.equal(after.stacks[6].read, 7);
  const confirmed = resolveReviewOverlap(after, after.reviewOverlaps[0].id, true);
  assert.equal(common(confirmed), 15);
  assert.equal(confirmed.stacks.filter(s => !s.removed).length, 24);
  assert.equal(confirmed.stacks[5].removed, true);
  assert.equal(confirmed.stacks[6].qty, 999);
  assert.equal(confirmed.stacks[6].itemId, 77);
});

test('après « même pile », revoir deux tas sans preuve sur la clé ancienne ne crée pas un total exact avant réponse', () => {
  const reader = createGridReader([]);
  const a = firstView(), b = seq(20,20);
  // Deux tas de même image jamais vus ensemble au début. Les autres dessins sont distincts.
  a[0] = slot(gridPrint(0), 5); b[5] = slot(gridPrint(0), 5);
  // Ne pas produire des signatures répétées après n=31 : garder un autre motif pour les cases supplémentaires.
  for(let i=12;i<20;i++) b[i] = slot(gridPrint(i-11, 12), 21+i);
  const first = reader(emptyGridRead(), [gridOf(a)]);
  let second = reader(first, [gridOf(b)]);
  assert.equal(second.stacks.length, 40);
  const [old, recent] = [second.stacks[0], second.stacks[25]];
  second = {...second, stacks: second.stacks.map(s=>s.key===old.key||s.key===recent.key ? {...s,itemId:1} : s)};
  second = {...second, stacks: samePile(second.stacks, recent.key, old.key)};
  // Déplacement prouvé entre les deux dernières vues : le tas B suit ses rangées, un autre tas identique entre.
  const c = [...b.slice(5), ...seq(26,4), slot(gridPrint(0),5)];
  let third = reader(second, [gridOf(c)]);
  assert.equal(third.stacks.length, 45);
  const newPile = third.stacks.at(-1);
  assert.equal(newPile.itemId, null);
  assert.ok(newPile.unproven?.includes(old.key));
  assert.deepEqual(totals(third.stacks), [[1,5,true]]);
  // Le joueur nomme le nouveau tas : ils sont désormais vus ensemble, sans réutiliser la vieille clé par ressemblance.
  third = {...third, stacks: third.stacks.map(s=> s.key===newPile.key ? {...s,itemId:1}:s)};
  assert.deepEqual(totals(third.stacks), [[1,10,false]]);
});


test('géométrie impossible du lecteur IPC : aucune preuve de rangées', () => {
  const a = gridOf(firstView()), b = gridOf(nextView());
  for (const patch of [{side: 1}, {area:{...a.area,x1:a.area.x0+1}}, {rows: 2}, {columns: 1}]) {
    const state = twoViews({...a,...patch}, {...b,...patch});
    assert.equal(common(state), 0);
  }
});


test('sans déplacement, un seul octet différent des silhouettes voisines enlève la preuve', () => {
  const a = firstView(), b = a.map((s, i) => {
    if ([0,6,12].includes(i)) return s;
    const print = [...s.print]; print[400] += 1;
    return {...s, print};
  });
  const state = twoViews(gridOf(a), gridOf(b));
  assert.equal(common(state), 0);
  assert.equal(state.stacks.length, 40);
  assert.equal(unprovenPiles(state.stacks), 20);
});


test('une nouvelle case ressemblant à un alias fusionné garde le doute sur la pile canonique', () => {
  const reader = createGridReader([]);
  const old = gridOf([slot(Array(800).fill(10),5)]), similar = gridOf([slot(Array(800).fill(100),5)]);
  let first = reader(reader(emptyGridRead(), [old]), [similar]);
  first = {...first, stacks:first.stacks.map(s=>({...s,itemId:1}))};
  first = {...first, stacks:samePile(first.stacks, first.stacks[1].key, first.stacks[0].key)};
  const after = reader(interruptGridRead(first), [similar]);
  assert.equal(after.stacks.length, 3);
  assert.equal(after.stacks[2].itemId, null);
  assert.equal(unprovenPiles(after.stacks), 1);
  assert.deepEqual(totals(after.stacks), [[1,5,true]]);
});


test('alias successifs et lien cyclique : le doute survit sans boucle ni total exact', () => {
  const reader = createGridReader([]);
  let first = reader(reader(reader(emptyGridRead(), [gridOf([slot(Array(800).fill(10),5)])]), [gridOf([slot(Array(800).fill(100),5)])]), [gridOf([slot(Array(800).fill(200),5)])]);
  first = {...first, stacks:first.stacks.map(s=>({...s,itemId:1}))};
  first = {...first, stacks:samePile(samePile(first.stacks, 2, 1), 1, 3)};
  const after = reader(interruptGridRead(first), [gridOf([slot(Array(800).fill(100),5)])]);
  assert.equal(unprovenPiles(after.stacks), 1);
  assert.deepEqual(totals(after.stacks), [[1,5,true]]);
  const cyc = after.stacks.map(s=>s.key===1?{...s,removed:true,sameAs:2}:s.key===2?{...s,removed:true,sameAs:1}:s);
  assert.equal(unprovenPiles(cyc), 1);
  // Une clarification « pile en plus » vise la clé canonique et non l'alias retiré.
  const named = after.stacks.map(s=>s.key===4?{...s,itemId:1}:s);
  assert.deepEqual(totals(otherPile(named,4,3)), [[1,10,false]]);
});

// --- Relectures/choix groupés : témoins issus du refus V3 (pas d'images de jeu) ---
const uniquePrint = (id) => {
  let x = (id + 100) * 2654435761 >>> 0;
  return Array.from({length: 800}, () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x >>> 24; });
};
const uniqueGrid = (start = 0, n = 20) => gridOf(Array.from({length:n}, (_, i) => slot(uniquePrint(start+i), start+i+2)));
const uniqueCatalog = {items: Array.from({length:100}, (_,i)=>[i+1, `Fictif ${i+1}`, i+10000])};
const namedPage = (s, from=1) => ({...s, stacks:s.stacks.map((p,i)=>({...p,itemId:from+i}))});
const quantity = s => stacksToItems(s.stacks, uniqueCatalog).reduce((a,p)=>a+(p.qty??0),0);
const lowerCount = s => stacksToItems(s.stacks, uniqueCatalog).filter(p=>p.atLeast).length;
const liveCount = s => s.stacks.filter(p=>!p.removed).length;

test('20 réponses manuelles survivent à deux interruptions identiques sans 40 gestes', () => {
  const rd=createGridReader([]), page=uniqueGrid();
  const first=namedPage(rd(emptyGridRead(),[page]));
  const second=rd(interruptGridRead(first),[page]);
  const third=rd(interruptGridRead(second),[page]);
  assert.equal(liveCount(third),20);
  assert.equal(third.stacks.filter(p=>p.itemId===null).length,0);
  assert.equal(doubleDoubts(third.stacks).size,0);
  assert.equal(quantity(third),230);
  assert.equal(lowerCount(third),20);
  assert.equal(third.repeatPages.length,1);
  assert.equal(third.repeatPages[0].count,2);
  assert.equal(rd(third,[page]).repeatPages[0].count,2);
});

test('page identique : même page certifiée, ou page différente explicitement ajoutée une seule fois', () => {
  const rd=createGridReader([]), page=uniqueGrid();
  const first=namedPage(rd(emptyGridRead(),[page]));
  const second=rd(interruptGridRead(first),[page]);
  const id=second.repeatPages[0].id;
  const same=resolveRepeatPage(second,id,false,1);
  assert.equal(quantity(same),230);
  assert.equal(lowerCount(same),0);
  const different=resolveRepeatPage(second,id,true,1);
  assert.equal(liveCount(different),40);
  assert.equal(quantity(different),460);
  assert.equal(lowerCount(different),0);
  assert.equal(resolveRepeatPage(different,id,true,1),different);
  assert.equal(quantity(rd(different,[page])),460);
  assert.equal(liveCount(rd(different,[page])),40);
  assert.equal(second.stacks.length,20);
});

test('deux relectures indiscernables : la seconde activation obsolète ne compte pas une deuxième page', () => {
  const rd=createGridReader([]), page=uniqueGrid();
  const initial=namedPage(rd(emptyGridRead(),[page]));
  const twice=rd(interruptGridRead(rd(interruptGridRead(initial),[page])),[page]);
  const id=twice.repeatPages[0].id;
  const one=resolveRepeatPage(twice,id,true,2);
  assert.equal(quantity(one),460);
  assert.equal(one.repeatPages[0].count,1);
  assert.equal(resolveRepeatPage(one,id,true,2),one);
  assert.equal(quantity(resolveRepeatPage(one,id,true,1)),690);
  assert.equal(quantity(resolveRepeatPage(one,id,false,1)),460);
});

test('rangées partielles de 18,13 et trou intérieur : chaque rang déjà nommé reste identifiable', () => {
  for (const page of [uniqueGrid(0,18),uniqueGrid(0,13),
    {...uniqueGrid(),slots:uniqueGrid().slots.filter(s=>s.rank!==7)}]) {
    const rd=createGridReader([]), first=namedPage(rd(emptyGridRead(),[page]));
    const repeated=rd(first,[page]);
    assert.equal(liveCount(repeated),page.slots.length);
    assert.ok(repeated.stacks.every(p=>p.itemId!==null));
    assert.equal(doubleDoubts(repeated.stacks).size,0);
    assert.equal(lowerCount(repeated),0);
  }
});

test('A puis B puis A : retrouver la page exacte, sans confirmer son identité physique par supposition', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid(30);
  const first=namedPage(rd(emptyGridRead(),[a]));
  const second=rd(first,[b]);
  const named={...second,stacks:second.stacks.map((s,i)=>s.itemId===null?{...s,itemId:i+11}:s)};
  const returned=rd(named,[a]);
  assert.equal(liveCount(returned),40);
  assert.ok(returned.stacks.every(s=>s.itemId!==null));
  assert.equal(returned.repeatPages.length,1);
  assert.equal(returned.repeatPages[0].view.keys.length,20);
  assert.equal(unprovenPiles(returned.stacks),20);
});

test('une valeur d’empreinte changée : seulement cette case reste à vérifier', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid();
  b.slots[7].print[410]+=1;
  const first=namedPage(rd(emptyGridRead(),[a]));
  const state=rd(first,[b]);
  assert.equal(liveCount(state),21);
  assert.equal(state.stacks.filter(p=>p.itemId===null).length,1);
  assert.equal(state.stacks.at(-1).itemId,null);
  assert.deepEqual(state.stacks.at(-1).unproven,[first.stacks[7].key]);
  assert.equal(state.reviewOverlaps.length,0);
});

test('jumelle déplacée avec quantité initiale illisible : ne transmettre ni ancien nom ni quantité 300', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid(5);
  a.slots.forEach(s=>s.qty=1); b.slots.forEach(s=>s.qty=1);
  a.slots[19].qty=null; b.slots[14].qty=300; b.slots[14].print[410]+=1;
  const first=namedPage(rd(emptyGridRead(),[a]));
  const after=rd(first,[b]);
  assert.equal(liveCount(after),26);
  assert.equal(after.stacks[19].itemId,20);
  assert.equal(after.stacks[19].qty,null);
  const changed=after.stacks.find(s=>s.key===after.views[0].keys[14]);
  assert.equal(changed.itemId,null);
  assert.equal(changed.qty,300);
  assert.ok(changed.unproven.includes(first.stacks[19].key));
  assert.equal(after.reviewOverlaps.length,0);
});

test('dérive commune : un choix de groupe permet de retrouver 15 piles, sans fusion par défaut', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid(5);
  b.slots.forEach(s=>s.print[411]+=1);
  const first=namedPage(rd(emptyGridRead(),[a])), after=rd(first,[b]);
  assert.equal(liveCount(after),40);
  assert.equal(after.reviewOverlaps.length,1);
  const group=after.reviewOverlaps[0];
  assert.equal(group.pairs.length,15);
  const same=resolveReviewOverlap(after,group.id,true);
  assert.equal(liveCount(same),25);
  assert.equal(same.stacks.filter(p=>!p.removed&&p.itemId===null).length,5);
  assert.equal(resolveReviewOverlap(same,group.id,true),same);
  const distinct=resolveReviewOverlap(after,group.id,false);
  assert.equal(liveCount(distinct),40);
  assert.equal(distinct.reviewOverlaps.length,0);
  const conflict={...after,stacks:after.stacks.map(p=>p.key===group.pairs[0][0]?{...p,itemId:99}:p)};
  const refused=resolveReviewOverlap(conflict,group.id,true);
  assert.equal(liveCount(refused),40);
  assert.equal(refused.stacks.find(p=>p.key===group.pairs[0][0]).itemId,99);
});

test('une dérive différente au sein du groupe ne peut pas être certifiée par le choix agrégé', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid(5);
  b.slots.forEach(s=>s.print[411]+=1);
  b.slots[7].print[410]+=1;
  const after=rd(namedPage(rd(emptyGridRead(),[a])),[b]);
  assert.equal(after.reviewOverlaps.length,0);
  assert.equal(liveCount(after),40);
});

test('après interruption, null et une quantité lue ne constituent pas une page historique identique', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid();
  a.slots[1].qty=null;
  const after=rd(interruptGridRead(namedPage(rd(emptyGridRead(),[a]))),[b]);
  assert.equal(after.repeatPages.length,0);
  assert.equal(liveCount(after),40);
  assert.equal(after.stacks[1].qty,null);
});

test('l’ordre des slots IPC ne change pas la signature des rangs ni le groupe de relecture', () => {
  const rd=createGridReader([]), page=uniqueGrid();
  const first=namedPage(rd(emptyGridRead(),[page]));
  const one=rd(interruptGridRead(first),[page]);
  const reversed={...page,slots:[...page.slots].reverse()};
  const two=rd(interruptGridRead(one),[reversed]);
  assert.equal(two.repeatPages.length,1);
  assert.equal(two.repeatPages[0].count,2);
  assert.equal(liveCount(two),20);
  assert.equal(quantity(two),230);
});

test('après confirmation de piles distinctes, les noms inconnus conservent le minimum', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid(5);
  b.slots.forEach(s=>s.print[411]+=1);
  const after=rd(namedPage(rd(emptyGridRead(),[a])),[b]);
  const distinct=resolveReviewOverlap(after,after.reviewOverlaps[0].id,false);
  assert.equal(liveCount(distinct),40);
  assert.equal(lowerCount(distinct),15);
});

test('une correction de nom intervenue pendant la question de page ne se propage pas automatiquement', () => {
  const rd=createGridReader([]), page=uniqueGrid();
  const pending=rd(interruptGridRead(namedPage(rd(emptyGridRead(),[page]))),[page]);
  const changed={...pending,stacks:pending.stacks.map((p,i)=>i===0?{...p,itemId:99}:p)};
  const different=resolveRepeatPage(changed,changed.repeatPages[0].id,true,1);
  assert.equal(liveCount(different),40);
  assert.equal(different.stacks[0].itemId,99);
  assert.equal(different.stacks[20].itemId,null);
  assert.ok(different.stacks[20].unproven.includes(different.stacks[0].key));
});

test('page identique certifiée différente après retrait manuel : la nouvelle page existe sans ressusciter l’ancienne', () => {
  const rd=createGridReader([]), page=uniqueGrid();
  const first=namedPage(rd(emptyGridRead(),[page]));
  const removed={...first,stacks:first.stacks.map((p,i)=>i===0?{...p,removed:true}:p)};
  const pending=rd(interruptGridRead(removed),[page]);
  assert.equal(liveCount(pending),19);
  assert.equal(pending.repeatPages.length,1);
  const group=pending.repeatPages[0];
  const different=resolveRepeatPage(pending,group.id,true,group.count);
  assert.equal(liveCount(different),39);
  assert.equal(different.stacks[0].removed,true);
  assert.equal(different.stacks[20].itemId,null);
  assert.equal(different.stacks[20].qty,2);
  assert.equal(different.repeatPages.length,0);
  assert.equal(resolveRepeatPage(different,group.id,true,group.count),different);
  const named={...different,stacks:different.stacks.map((p,i)=>i===20?{...p,itemId:1}:p)};
  assert.equal(quantity(named),458);
  assert.equal(liveCount(rd(named,[page])),39);
});
test('un alias cyclique/absent ne transmet pas de nom, mais ne bloque pas la nouvelle page certifiée', () => {
  const rd=createGridReader([]), page=uniqueGrid();
  const pending=rd(interruptGridRead(namedPage(rd(emptyGridRead(),[page]))),[page]);
  const group=pending.repeatPages[0];
  const corrupt={...pending,stacks:pending.stacks.map((p,i)=>i===0?{...p,removed:true,sameAs:2}:i===1?{...p,removed:true,sameAs:1}:p)};
  const different=resolveRepeatPage(corrupt,group.id,true,group.count);
  assert.equal(liveCount(different),38);
  assert.equal(different.stacks[0].removed,true);
  assert.equal(different.stacks[1].removed,true);
  assert.equal(different.stacks[20].itemId,null);
  assert.equal(different.stacks[21].itemId,null);
  assert.equal(different.repeatPages.length,0);
});

test('un sosie connu n’empêche pas de résoudre les dix-neuf autres rangs exacts', () => {
  const rd=createGridReader([],new Set([19])), page=uniqueGrid();
  const first=namedPage(rd(emptyGridRead(),[page]));
  const pending=rd(interruptGridRead(first),[page]);
  assert.equal(liveCount(pending),21);
  assert.equal(pending.repeatPages.length,1);
  const group=pending.repeatPages[0];
  assert.equal(group.partial,true);
  assert.equal(group.view.keys.length,19);
  const localKey=pending.views[0].keys[18];
  assert.equal(pending.stacks.find(s=>s.key===localKey).itemId,null);
  // Les 19 autres ne sont pas incluses dans cette question locale et leur minimum est résoluble.
  const same=resolveRepeatPage(pending,group.id,false,1);
  assert.equal(same.repeatPages.length,0);
  assert.equal(unprovenPiles(same.stacks),1);
  const localNamed={...same,stacks:same.stacks.map(s=>s.key===localKey?{...s,itemId:19}:s)};
  const confirmed={...localNamed,stacks:samePile(localNamed.stacks,localKey,first.stacks[18].key)};
  assert.equal(liveCount(confirmed),20);
  assert.equal(quantity(confirmed),230);
  assert.equal(lowerCount(confirmed),0);
  const distinct=resolveRepeatPage(pending,group.id,true,1);
  assert.equal(liveCount(distinct),40);
  assert.equal(distinct.views[0].keys[18],localKey);
  assert.equal(distinct.stacks.filter(s=>!s.removed&&s.itemId===null).length,1);
  assert.equal(liveCount(rd(distinct,[page])),40);
});
test('historique null puis valeur : dix-neuf rangs stables peuvent être certifiés, la quantité ambiguë reste locale', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid();
  a.slots[1].qty=null;
  const first=namedPage(rd(emptyGridRead(),[a]));
  const after=rd(interruptGridRead(first),[b]);
  assert.equal(after.repeatPages.length,0);
  assert.equal(liveCount(after),40);
  assert.equal(after.reviewOverlaps.length,1);
  const group=after.reviewOverlaps[0];
  assert.equal(group.pairs.length,19);
  assert.ok(group.pairs.every(([key,old])=>old!==first.stacks[1].key));
  const localKey=after.views[0].keys[1];
  const confirmed=resolveReviewOverlap(after,group.id,true);
  assert.equal(liveCount(confirmed),21);
  assert.equal(confirmed.stacks[1].qty,null);
  assert.equal(confirmed.stacks.find(s=>s.key===localKey).qty,3);
  assert.equal(doubleDoubts(confirmed.stacks).size,1);
  const same={...confirmed,stacks:samePile(confirmed.stacks,localKey,first.stacks[1].key)};
  assert.equal(liveCount(same),20);
  assert.equal(quantity(same),230);
  const diff={...confirmed,stacks:otherPile(confirmed.stacks,localKey,first.stacks[1].key)};
  assert.equal(liveCount(diff),21);
  assert.equal(diff.stacks[1].qty,null);
  assert.equal(diff.stacks.find(s=>s.key===localKey).qty,3);
});
test('une quantité connue contradictoire après coupure interdit le choix de groupe historique', () => {
  const rd=createGridReader([]), a=uniqueGrid(), b=uniqueGrid();
  b.slots[1].qty=300;
  const after=rd(interruptGridRead(namedPage(rd(emptyGridRead(),[a]))),[b]);
  assert.equal(after.reviewOverlaps.length,0);
  assert.equal(after.repeatPages.length,0);
  assert.equal(liveCount(after),40);
  assert.equal(after.stacks[1].qty,3);
});
