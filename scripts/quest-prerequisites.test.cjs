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

const { parsePrereqGroups, parseOtherCriteria, unmetCriteria } = load('utils/questCriterion.ts');
const { buildUnifiedWalkthrough } = load('services/questGuideEngine.ts');

test('préalables non-quêtes : niveau, alignement, abonnement, métier et succès', () => {
  assert.deepEqual(parseOtherCriteria(undefined), []);
  assert.deepEqual(parseOtherCriteria('PL>49&Qf=1'), [{ kind: 'level', label: 'Niv. 50+', minLevel: 50 }]);
  assert.deepEqual(parseOtherCriteria('PL>=100&PL<150'), [
    { kind: 'level', label: 'Niv. 100+', minLevel: 100 },
    { kind: 'level', label: 'Niv. max 149' },
  ]);
  assert.deepEqual(parseOtherCriteria('Ps=1&Pa>19&PZ=1'), [
    { kind: 'alignment', label: 'Bontarien' },
    { kind: 'alignment', label: 'Align. rang 20+' },
    { kind: 'subscriber', label: 'Abonné' },
  ]);
  // Si les deux alignements apparaissent en alternative, on n'impose aucun camp unique.
  assert.deepEqual(parseOtherCriteria('(Ps=1&Qf=1)|(Ps=2&Qf=2)'), []);
  assert.deepEqual(parseOtherCriteria('PJ=24,100&OA=42'), [
    { kind: 'job', label: 'Métier requis' },
    { kind: 'achievement', label: 'Succès requis' },
  ]);
});

test('préalables : un niveau déjà atteint ne s’affiche plus, un niveau maximum reste', () => {
  const labels = (level) => unmetCriteria(parseOtherCriteria('PL>49&PL<101&PZ=1'), level).map((c) => c.label);
  assert.deepEqual(labels(49), ['Niv. 50+', 'Niv. max 100', 'Abonné']);
  assert.deepEqual(labels(50), ['Niv. max 100', 'Abonné']);
  assert.deepEqual(unmetCriteria(undefined, 1), []);
});

// « 1/2 » : l'une des deux suffit ; « + » : ou une condition qui n'est pas une quête.
const read = (criterion) => parsePrereqGroups(criterion).map((g) => g.questIds.join('/') + (g.orOther ? '+' : ''));

const cases = [
  ['rien', undefined, []],
  ['vide', '', []],
  ['une seule quête', 'Qf=1', ['1']],
  ['deux quêtes nécessaires', 'Qf=1&Qf=2', ['1', '2']],
  ['une quête au choix', 'Qf=1|Qf=2', ['1/2']],
  ['choix et quête nécessaire', '(Qf=1|Qf=2)&Qf=3', ['1/2', '3']],
  ['« & » passe avant « | »', 'Qf=1|Qf=2&Qf=3', ['1/2', '1/3']],
  ['parenthèses imbriquées', '((Qf=1|(Qf=2|Qf=3)))&(Qf=4)', ['1/2/3', '4']],
  ['espaces et ancienne écriture', ' ( QF=1 | Qf=2 ) & Qf=3 ', ['1/2', '3']],
  ['quête répétée', 'Qf=1&Qf=1|Qf=1', ['1']],
  ['choix déjà garanti', 'Qf=1&(Qf=1|Qf=2)', ['1']],
  ['niveau ignoré', 'PL>49&Qf=1', ['1']],
  ['aucune quête', 'PL>49&(Ps=1|Ps=2)', []],
  ['quête à ne pas avoir faite', 'Qf!1&Qf=2&Qa=3', ['2']],
  ['niveau ou quête', 'PL>49|Qf=1', ['1+']],
  ['deux autres conditions différentes', 'PL>10&(PL>49|Qf=1)', ['1+']],
  ['une quête par alignement', '(Ps=1&Qf=1)|(Ps=2&Qf=2)', ['2+', '1+', '1/2']],
  ['même quête à deux endroits (926 à 933, 937, 2457 à 2461)', 'PL<51&((Qf=1&Pm=10)|(Qf=2&Pm=20))', ['1/2']],
  ['une quête seule ou une autre avec un niveau', 'Qf=1|(PL>49&Qf=2)', ['1+', '1/2']],
];
for (const [label, criterion, expected] of cases) {
  test(`préalables : ${label}`, () => assert.deepEqual(read(criterion), expected));
}

test('préalables : une condition mal formée garde toutes les quêtes citées', () => {
  for (const bad of ['(Qf=1|Qf=2', 'Qf=1|Qf=2)', 'Qf=1||Qf=2', '|Qf=1|Qf=2', 'Qf=1(Qf=2)', 'Qf=1|Qf=2&']) {
    assert.deepEqual(read(bad), ['1', '2'], bad);
  }
});

test('préalables : une condition énorme reste rapide', () => {
  const pairs = Array.from({ length: 20 }, (_, i) => `(Qf=${2 * i + 1}&Qf=${2 * i + 2})`).join('|');
  const start = Date.now();
  // Il faut avoir fini une paire, donc au moins une des premières quêtes.
  assert.deepEqual(read(pairs), [Array.from({ length: 20 }, (_, i) => 2 * i + 1).join('/')]);
  assert.ok(Date.now() - start < 1000);
});

test('préalables : une quête par classe ne les rend pas toutes obligatoires (1960)', () => {
  const byClass = Array.from({ length: 18 }, (_, i) => `(Qf=${i + 1}&PG=${i + 1}&Pm=${i + 100})`).join('|');
  assert.deepEqual(read(byClass), [Array.from({ length: 18 }, (_, i) => i + 1).join('/')]);
});

test('préalables : une longue liste garde ses choix (1329, Le Dofus des Glaces)', () => {
  const list = Array.from({ length: 30 }, (_, i) => `Qf=${i + 1}`);
  assert.deepEqual(read([...list, '(Qf=41|Qf=42)'].join('&')), [...Array.from({ length: 30 }, (_, i) => String(i + 1)), '41/42']);
});

test('préalables : le résultat est vrai exactement quand la condition l’est', () => {
  // Expressions tirées au hasard (graine fixe), comparées à leur calcul direct sur toutes les combinaisons.
  let seed = 7;
  const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const make = (depth) => {
    if (depth === 0 || pick(4) === 0) return `Qf=${1 + pick(4)}`;
    const sign = pick(2) ? '&' : '|';
    return `(${make(depth - 1)}${sign}${make(depth - 1)})`;
  };
  for (let i = 0; i < 400; i += 1) {
    const criterion = make(3);
    const groups = parsePrereqGroups(criterion);
    for (let mask = 0; mask < 16; mask += 1) {
      const done = (id) => Boolean(mask & (1 << (id - 1)));
      const expected = new Function('d', `return Boolean(${criterion.replace(/Qf=(\d)/g, 'd($1)').replace(/&/g, '&&').replace(/\|/g, '||')})`)(done);
      assert.equal(groups.every((g) => g.questIds.some(done)), expected, criterion);
    }
  }
});

test('préalables : tout au vert veut dire qu’aucune autre quête ne débloquerait la suite', () => {
  // Même tirage, avec deux conditions qui ne sont pas des quêtes (P5 et P6).
  let seed = 11;
  const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const make = (depth) => {
    if (depth === 0 || pick(4) === 0) return pick(3) ? `Qf=${1 + pick(4)}` : `P=${5 + pick(2)}`;
    return `(${make(depth - 1)}${pick(2) ? '&' : '|'}${make(depth - 1)})`;
  };
  for (let i = 0; i < 400; i += 1) {
    const criterion = make(3);
    const groups = parsePrereqGroups(criterion);
    const run = new Function('d', `return Boolean(${criterion.replace(/(?:Qf|P)=(\d)/g, 'd($1)').replace(/&/g, '&&').replace(/\|/g, '||')})`);
    for (let mask = 0; mask < 64; mask += 1) {
      const done = (id) => Boolean(mask & (1 << (id - 1)));
      const met = run(done);
      if (met) assert.ok(groups.every((g) => g.orOther || g.questIds.some(done)), `exigée à tort : ${criterion}`);
      if (!met && groups.every((g) => g.questIds.some(done))) {
        assert.equal(run((id) => id < 5 || done(id)), false, `au vert à tort : ${criterion}`);
      }
    }
  }
});

test('préalables : le guide garde les groupes et nomme les quêtes connues', () => {
  const live = {
    id: 9, name: 'Quête synthétique', levelMin: 1, steps: [], prerequisiteQuestIds: [1, 2, 3],
    prerequisiteGroups: parsePrereqGroups('(Qf=1|Qf=2)&Qf=3'),
    prerequisiteQuests: [{ id: 1, name: 'Alpha', levelMin: 5 }, { id: 3, name: 'Charlie', levelMin: 8 }],
  };
  assert.deepEqual(buildUnifiedWalkthrough(live).prerequisites, [
    { anyOf: [{ id: 1, name: 'Alpha', level: 5 }, { id: 2, name: 'Quête #2', level: undefined }], orOther: false },
    { anyOf: [{ id: 3, name: 'Charlie', level: 8 }], orOther: false },
  ]);
});

test('préalables : ceux écrits à la main dans un guide restent affichés', () => {
  const curated = {
    id: 'fixture', dofusdbId: 9, name: 'Quête synthétique', zone: 'Fictive', level: 1,
    estimatedMinutes: 1, summary: 'Fixture', steps: [], prerequisites: ['Avoir un bateau'],
  };
  assert.deepEqual(buildUnifiedWalkthrough(null, curated).prerequisites, [
    { anyOf: [{ name: 'Avoir un bateau' }], orOther: false },
  ]);
});
