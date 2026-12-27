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
const { addSlots, createRecognizer, doubleDoubts, isLearned, learnIcons, otherPile, samePile, stacksToItems, lookalikes } = mod.exports;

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
  assert.deepEqual(totals(read(merged, [slot(ME, 10), slot(again, 10)])), [[1, 20, false]]);
});

test('une case sans réponse rend incertains tous les objets proposés', () => {
  const stacks = read([], [slot(SO, 10), slot(print(), 600)], memory([2, print(100, 1)], [1, print(100, 3)]));
  assert.deepEqual(stacks[1].guesses, [2, 1]);
  assert.deepEqual(totals(name(stacks, 1)), [[1, 10, true]]);
});

test('une case à la même image qui n’a pas suivi le défilement est une autre pile', () => {
  const other = (n) => slot(print(100, 10 * n), 1);
  const first = read([], [slot(ME, 1), other(1), other(2), other(3), other(4), other(5)]);
  // Les trois dernières remontent de trois places ; l'image de la première reparaît plus loin
  const stacks = read(first, [other(3), other(4), other(5), slot(ME, 1)]);
  assert.equal(stacks.length, 7);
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

test('la même image relue après un défilement ne compte pas double', () => {
  const known = memory([1, ME], [2, AR]);
  let stacks = read([], [slot(ME, 5), slot(AR, 7)], known);
  stacks = read(stacks, [slot(AR, 7)], known);
  assert.deepEqual(totals(stacks), [[1, 5, false], [2, 7, false]]);
  assert.equal(doubleDoubts(stacks).size, 0);
});

test('la même image avec un autre nombre peut être un autre objet : la pile reste à part', () => {
  const stacks = read(read([], [slot(ME, 500)]), [slot(ME, 10)]);
  assert.deepEqual(stacks.map((s) => s.qty), [500, 10]);
  assert.deepEqual(totals(name(stacks, 1, 1)), [[1, 500, true]]);
  assert.deepEqual(totals(name(stacks, 1, 2)), [[1, 500, false], [2, 10, false]]);
});

test('deux cases à la même image vues ensemble restent deux piles', () => {
  const stacks = read(read([], [slot(ME, 3), slot(ME, 4)]), [slot(ME, 4), slot(ME, 3)]);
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
  const stacks = read([{ ...first[0], removed: true }, { ...first[1], edited: true, qty: 9 }], [slot(ME, 5), slot(AR, 7)]);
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

test('après un défilement, les cases revues ne font pas de nouvelles piles', () => {
  const shots = (at) => [0, 1, 2, 3, 4].map((mark) => slot(cell(64, { ...at, mark }), 10 + mark));
  const stacks = read(read([], shots({})), shots({ dy: 0.5 }).slice(1));
  assert.equal(stacks.length, 5);
  assert.ok(stacks.slice(1).every((s) => s.shots.length === 2));
});

test('une case arrivée par le défilement n’est pas fondue dans une pile sortie de l’écran, même à l’image identique', () => {
  // Images franchement différentes, sauf la dernière, identique à la première
  const of = (n) => slot(print(20, 150, n * 20), 1);
  const stacks = read(read([], [0, 1, 2, 3, 4].map(of)), [1, 2, 3, 4].map(of).concat(of(0)));
  assert.equal(stacks.length, 6);
  assert.deepEqual(stacks.map((s) => s.shots.length), [1, 2, 2, 2, 2, 1]);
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

// Cas de régression du lot D4. Les deux rangées représentent des objets distincts ; les signes de la seconde
// ne sont que ressemblants. Leur ordre et leur quantité, à eux seuls, ne prouvent aucun défilement.
const neighbourPrint = (n, shift = 0, plain = 60) => [
  ...print(), ...Array.from({ length: 256 }, (_, i) => (Math.floor(i / 16) === n ? 120 : 40) + shift), ...Array(144).fill(plain),
];
const neighbourSlots = (ids, shift = 0) => ids.map((n) => slot(neighbourPrint(n, shift), 1));

for (const length of [4, 5, 6, 12]) test(`rangées de ${length} sosies sans ancre : aucune pile oubliée, aucun nom inventé`, () => {
  const ids = Array.from({ length }, (_, i) => i);
  const first = read([], neighbourSlots(ids));
  const both = read(first, neighbourSlots(ids, 2));
  assert.equal(both.length, 2 * length);
  assert.ok(both.every((s) => s.shots.length === 1 && s.itemId === null));
});

test('faux décalage d’une case : les sosies sans ancre restent distincts', () => {
  const first = read([], neighbourSlots([0, 1, 2, 3, 4]));
  const both = read(first, neighbourSlots([1, 2, 3, 4, 5], 2));
  assert.equal(both.length, 10);
  assert.ok(both.every((s) => s.shots.length === 1 && s.itemId === null));
});

test('vrai décalage avec une ancre unique : les quatre piles déjà vues ne sont pas redemandées', () => {
  const first = read([], neighbourSlots([0, 1, 2, 3, 4]));
  const next = [slot(neighbourPrint(1), 1), ...neighbourSlots([2, 3, 4, 5], 2)];
  const both = read(first, next);
  assert.equal(both.length, 6);
  assert.deepEqual(both.map((s) => s.shots.length), [1, 2, 2, 2, 2, 1]);
});

test('une ancre indépendante de la suite ne justifie pas les sosies à côté', () => {
  const first = read([], neighbourSlots([0, 1, 2, 3, 4, 5]));
  const next = [slot(neighbourPrint(0), 1), slot(neighbourPrint(7), 1), ...neighbourSlots([2, 3, 4, 5], 2)];
  const both = read(first, next);
  assert.equal(both.length, 11);
  assert.deepEqual(both.filter((s) => s.shots.length === 2).map((s) => s.key), [1]);
});

test('un quatrième vote hors seuil ne peut pas faire fondre trois sosies', () => {
  const first = read([], neighbourSlots([0, 1, 2, 3]));
  const next = [...neighbourSlots([0, 1, 2], 2), slot(neighbourPrint(3, 3), 1)];
  const both = read(first, next);
  assert.equal(both.length, 8);
});

test('même dessin fin mais garde-fou divergent : ce ne sont pas des ancres ni des piles identiques', () => {
  const first = read([], [slot(neighbourPrint(0), 1)]);
  const both = read(first, [slot(neighbourPrint(0, 0, 240), 1)]);
  assert.equal(both.length, 2);
});

test('une ancre ambiguë vue dans deux anciennes cases ne prouve pas le déplacement de ses voisines', () => {
  const first = read([], neighbourSlots([0, 1, 2, 3, 4, 0]));
  const next = [slot(neighbourPrint(0), 1), ...neighbourSlots([1, 2, 3, 4], 2)];
  const both = read(first, next);
  assert.equal(both.length, 10);
  assert.equal(both.filter((s) => s.shots.length === 2).length, 1);
});

test('la partie fine seule ne donne pas une ancre si l’ancienne partie change nettement', () => {
  const first = read([], neighbourSlots([0, 1, 2, 3, 4]));
  const misleading = neighbourPrint(0).map((v, i) => i < 400 ? (v + 100) % 256 : v);
  const next = [slot(misleading, 1), ...neighbourSlots([1, 2, 3, 4], 2)];
  const both = read(first, next);
  assert.equal(both.length, 10);
});
