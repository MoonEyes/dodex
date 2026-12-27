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

const { questsDoneUpTo } = load('utils/guideProgress.ts');
const { PROGRESSION_GUIDES } = load('data/progressionGuides.ts');
const { DOFUS_ROADMAPS } = load('data/roadmaps.ts');

const guide = (id, ...phases) => ({ id, phases: phases.map((quests) => ({ quests: quests.map((dofusdbId) => ({ dofusdbId })) })) });
const guides = [guide('a', [1, 2], [3]), guide('b', [2, 9]), guide('c', [-5])];

test('accueil : la dernière quête finie et les précédentes sont cochées', () => {
  assert.deepEqual(questsDoneUpTo(guides, { a: 2 }), [1, 2]);
  assert.deepEqual(questsDoneUpTo(guides, { a: 3 }), [1, 2, 3]);
});

test('accueil : une quête présente dans deux guides n’est comptée qu’une fois', () => {
  assert.deepEqual(questsDoneUpTo(guides, { a: 3, b: 9, c: -5 }), [1, 2, 3, 9, -5]);
});

test('accueil : sans choix, ou avec un choix inconnu, rien n’est coché', () => {
  assert.deepEqual(questsDoneUpTo(guides, {}), []);
  assert.deepEqual(questsDoneUpTo(guides, { a: 77, z: 1 }), []);
});

test('accueil : dans les vrais guides, chaque quête se choisit sans ambiguïté', () => {
  for (const g of [...PROGRESSION_GUIDES, ...DOFUS_ROADMAPS]) {
    const ids = g.phases.flatMap((p) => p.quests.map((q) => q.dofusdbId));
    assert.equal(new Set(ids).size, ids.length, g.id);
    assert.deepEqual(questsDoneUpTo([g], { [g.id]: ids.at(-1) }), ids, g.id);
  }
});
