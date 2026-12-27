const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Charge le vrai moteur et ses seules données statiques, sans jeu ni réseau.
const src = path.resolve(__dirname, '../src');
const cache = new Map();
function load(file) {
  file = path.resolve(src, file);
  assert.ok(file.startsWith(src + path.sep) && /\.(?:ts|json)$/.test(file));
  if (file.endsWith('.json')) return { default: JSON.parse(fs.readFileSync(file, 'utf8')) };
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(name => {
    assert.ok(name.startsWith('.'), 'dépendance externe inattendue');
    return load(path.resolve(path.dirname(file), name.endsWith('.json') ? name : name + '.ts'));
  }, mod, mod.exports);
  return mod.exports;
}

const { buildUnifiedWalkthrough } = load('services/questGuideEngine.ts');
const questId = 987654;
const item = (id, name, qty) => ({ id, name, qty });
const stage = (id, kamas, items = [], objectives = []) => ({
  id, name: 'Étape fictive ' + id, description: 'Consigne synthétique',
  optimalLevel: 1, objectives, rewards: { kamas, items },
});
const live = (steps = []) => ({
  id: questId, name: 'Quête synthétique', levelMin: 1, prerequisiteQuestIds: [], steps,
});
const curated = (steps = [], extra = {}) => ({
  id: 'fixture', dofusdbId: questId, name: 'Quête synthétique', zone: 'Fictive',
  level: 1, estimatedMinutes: 1, summary: 'Fixture', steps, ...extra,
});
const dpln = {
  url: 'https://example.invalid/fixture', slug: 'fixture', title: 'Quête synthétique', prepLines: [],
  totalImages: 0, steps: [{index: 0, title: 'Consigne synthétique', detail: 'Consigne synthétique',
    coords: [], dialogs: [], combatNotes: [], images: [], isCombat: false, kind: 'talk'}],
};
const modes = [
  ['live', l => buildUnifiedWalkthrough(l)],
  ['fused', l => buildUnifiedWalkthrough(l, curated())],
  ['dpln', l => buildUnifiedWalkthrough(l, curated(), undefined, dpln, false)],
  ['fused raw', l => buildUnifiedWalkthrough(l, curated(), undefined, dpln, true)],
];
const sums = [
  ['une étape', [120], 120],
  ['deux étapes', [120, 80], 200],
  ['trois étapes dont une gratuite', [1, 0, 999], 1000],
  ['une récompense non renseignée', [undefined, 80], 80],
  ['aucun kama', [0, undefined, 0], undefined],
];
for (const [mode, build] of modes) {
  for (const [label, amounts, expected] of sums) {
    test(mode + ' : ' + label + ' comptée exactement une fois', () => {
      const fixture = live(amounts.map((k, i) => stage(i + 1, k)));
      const result = build(fixture);
      assert.equal(result.rewards.kamas, expected);
      assert.equal(result.source, mode === 'fused raw' ? 'fused' : mode);
      assert.deepEqual(result.rewards.items, []);
    });
  }
}
test('bascule détaillé DPLN / objectifs DofusDB ne change pas les récompenses', () => {
  const fixture = live([stage(1, 120, [item(101,'Récompense A',2)]), stage(2, 80, [item(102,'Récompense B',3)])]);
  const detailed = buildUnifiedWalkthrough(fixture, curated(), undefined, dpln, false);
  const raw = buildUnifiedWalkthrough(fixture, curated(), undefined, dpln, true);
  assert.equal(detailed.rewards.kamas, 200);
  assert.deepEqual(raw.rewards, detailed.rewards);
});
test('les articles de récompense restent dédupliqués par identifiant, premier ordre conservé', () => {
  const a = item(9,'Premier objet',2), b = item(8,'Deuxième objet',3), dupe = item(9,'Même identifiant',99), c = item(7,'Troisième objet',4);
  const fixture = live([stage(1, 11, [a,b]), stage(2, 12, [dupe,c])]);
  for (const [, build] of modes) {
    assert.deepEqual(build(fixture).rewards.items, [a,b,c]);
  }
});
test('la collecte des objets à préparer et le calcul des récompenses restent distincts', () => {
  const resource = item(110,'Ressource synthétique',3);
  const fixture = live([stage(1, 12, [item(111,'Récompense',2)], [
    {id: 101, text: 'Apporter la ressource synthétique', actionKind: 'bring_item', items: [resource]},
  ])]);
  for (const [, build] of modes) {
    const result = build(fixture);
    assert.deepEqual(result.prepItems, [resource]);
    assert.deepEqual(result.rewards.items, [item(111,'Récompense',2)]);
    assert.equal(result.rewards.kamas, 12);
  }
});
test('les objectifs et leurs clés de validation restent inchangés', () => {
  const fixture = live([stage(11, 12), stage(12, 23)]);
  const result = buildUnifiedWalkthrough(fixture);
  assert.deepEqual(result.objectives.map(o => [o.stepKey, o.stageIndex]), [['live-'+questId+'-11',1], ['live-'+questId+'-12',2]]);
});
test('une quête littéraire sans donnée live ne fabrique pas de récompense', () => {
  const result = buildUnifiedWalkthrough(null, curated([]));
  assert.equal(result.source, 'curated');
  assert.equal(result.rewards.kamas, undefined);
  assert.deepEqual(result.rewards.items, []);
});
test('un live sans étape ne fabrique pas de récompense', () => {
  const result = buildUnifiedWalkthrough(live([]), curated([]));
  assert.equal(result.rewards.kamas, undefined);
  assert.deepEqual(result.rewards.items, []);
});
test('le calcul ne modifie pas les données live fournies', () => {
  const fixture = live([stage(1, 100, [item(1,'Objet',2)]), stage(2, 50, [item(2,'Objet2',3)])]);
  const before = JSON.stringify(fixture);
  for (const [, build] of modes) build(fixture);
  assert.equal(JSON.stringify(fixture), before);
});
