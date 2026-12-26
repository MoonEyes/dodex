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
