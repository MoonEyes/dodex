const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Vrai service, sans réseau : les guides sont fictifs, avec la forme des réponses de Tougli.
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) };
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  new Function('require', 'module', 'exports', outputText)((name) => load(path.resolve(path.dirname(file), name + '.ts')), mod, mod.exports);
  return mod.exports;
}
const src = path.resolve(__dirname, '../src');
const { buildTougliFlow, tougliQuestions, loadTougliPicks, saveTougliPick } = load(path.join(src, 'services/tougli.ts'));
const { DOFUS_CLASSES } = load(path.join(src, 'data/classes.ts'));

const quest = (id) => ({ id, type: 'quest', payload: id });
const choice = (...branches) => ({ type: 'choice', payload: branches.map(([condition, id]) => ({ condition, objectives: [quest(id)] })) });
const guide = (...rawObjectives) => ({
  rawObjectives,
  questsById: { 5: { nameFr: 'Quête cinq' } },
  achievementsById: { 69: { name: 'Repaire fictif', kamas: 10, dungeonIds: [27] } },
  dungeonNames: { 27: 'Village fictif' },
});
const quests = (flow) => flow.filter((n) => n.kind === 'quest').map((n) => n.questId);
const notes = (flow) => flow.filter((n) => n.kind === 'note').map((n) => n.text);
const TOKENS = ['Feca', 'Osa', 'Enu', 'Sram', 'Xel', 'Eca', 'Eni', 'Iop', 'Cra', 'Sadi', 'Sacri', 'panda', 'Roub', 'Zobal', 'Steamer', 'Elio', 'Hupper', 'Ougi', 'Forge', 'Bella'];

test('chaque classe reçoit sa quête de classe', () => {
  assert.equal(DOFUS_CLASSES.length, 20);
  const detail = guide(choice(...TOKENS.map((t, i) => ['Classe=' + t, i + 1])));
  const got = DOFUS_CLASSES.map((c) => quests(buildTougliFlow(detail, c.id)));
  assert.ok(got.every((g) => g.length === 1));
  assert.equal(new Set(got.map((g) => g[0])).size, 20);
});

test("une classe oubliée par Tougli ne reçoit pas la quête d'une autre", () => {
  const flow = buildTougliFlow(guide(choice(['Classe=Feca', 1], ['Classe=Osa', 2])), 21);
  assert.deepEqual(quests(flow), []);
  assert.match(notes(flow)[0], /Bellaphone/);
});

test('alignement : question posée, premier choix en attendant, puis la réponse', () => {
  const detail = guide(quest(9), { type: 'group', payload: [choice(['Ali=Brak', 1], ['Ali=Bonta', 2])] }, choice(['Ali=Bonta', 3], ['Ali=Brak', 4], ['Ali=Neutre', 5]));
  assert.deepEqual(tougliQuestions(detail), [{ id: 'ali', label: 'Alignement', options: [
    { value: 'brak', label: 'Brâkmar' }, { value: 'bonta', label: 'Bonta' }, { value: 'neutre', label: 'Neutre' }] }]);
  assert.deepEqual(quests(buildTougliFlow(detail, 8)), [9, 1, 3]);
  assert.deepEqual(quests(buildTougliFlow(detail, 8, { ali: 'brak' })), [9, 1, 4]);
  const neutral = buildTougliFlow(detail, 8, { ali: 'neutre' });
  assert.deepEqual(quests(neutral), [9, 5]);
  assert.deepEqual(notes(neutral), ['Passage réservé à : Brâkmar ou Bonta.']);
});

test('« Alch » et « Alchi » sont le même métier', () => {
  const detail = guide(choice(['Job=Paysan', 1], ['Job=Alch', 2]), choice(['Job=Paysan', 3], ['Job=Alchi', 4]));
  assert.equal(tougliQuestions(detail)[0].options.length, 2);
  assert.deepEqual(quests(buildTougliFlow(detail, 8, { job: 'alchi' })), [2, 4]);
});

test('la réponse est gardée par personnage, une valeur abîmée ne bloque rien', () => {
  saveTougliPick('a', 'ali', 'bonta');
  saveTougliPick('a', 'job', 'paysan');
  assert.deepEqual(loadTougliPicks('a'), { ali: 'bonta', job: 'paysan' });
  assert.deepEqual(loadTougliPicks('b'), {});
  store.set('dodex_tougli_choix_b', '{');
  assert.deepEqual(loadTougliPicks('b'), {});
});

test('les conseils citent les vrais noms, les succès gardent le numéro de la page Donjons', () => {
  const tip = (fr, ...ids) => ({ type: 'take_quests', payload: { quests: ids, text: fr && { fr } } });
  const flow = buildTougliFlow(guide(tip('Lancez &1 puis &2', 5), tip(':ocre: Le $27 , à capturer'), tip('', 5), { type: 'achievement', payload: 69 },
    { type: 'button', payload: { url: 'https://tougli.barbofus.com/guide/dofus-argente', text: { fr: 'Voir' } } },
    { type: 'button', payload: { url: 'https://ailleurs.invalid/guide/x', text: { fr: 'Non' } } }), 8);
  assert.deepEqual(flow.map(({ key, ...node }) => node), [
    { kind: 'tip', text: 'Lancez « Quête cinq » puis (quête non précisée)', ocre: false },
    { kind: 'tip', text: 'Le Village fictif, à capturer', ocre: true },
    { kind: 'tip', text: 'Prendre en avance : Quête cinq', ocre: false },
    { kind: 'achievement', id: 'live-ach-69', name: 'Repaire fictif', kamas: 10, dungeons: ['Village fictif'] },
    { kind: 'guide', slug: 'dofus-argente', text: 'Voir' },
  ]);
});
