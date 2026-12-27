// Régénère src/data/questActivities.json depuis DofusDB : node scripts/build-quest-activities.cjs
// Décrit chaque quête unique pour le compagnon : conditions, contenu, objets à apporter, durée estimée.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { all, requiredQuests } = require('./dofusdb-api.cjs');

require.extensions['.ts'] = (module, file) => module._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022' } }).outputText, file
);
const data = (name) => path.join(__dirname, '..', 'src', 'data', name);

const TALK = [1, 9];
const BRING = [2, 3, 17];
const FIGHT = [6, 12, 14, 16];
const EXPLORE = [4, 5];
// Tutoriel guidé, Nowel, événements, Vulkania, Almanax, Pwâk et Temporis. L'indicateur `isEvent` ne suffit pas :
// il marque aussi des quêtes permanentes du Dofus Vulbis.
const SKIPPED_CATEGORIES = [24, 26, 28, 29, 31, 44, 47];

/** Moindres carrés régularisés, par élimination de Gauss. */
function fit(rows, targets, ridge = 1) {
  const size = rows[0].length;
  const m = Array.from({ length: size }, (_, i) => [
    ...Array.from({ length: size }, (_, j) => rows.reduce((sum, r) => sum + r[i] * r[j], 0) + (i === j && i ? ridge : 0)),
    rows.reduce((sum, r, k) => sum + r[i] * targets[k], 0),
  ]);
  for (let i = 0; i < size; i += 1) {
    const pivot = m.slice(i).reduce((best, row, k) => (Math.abs(row[i]) > Math.abs(m[best][i]) ? i + k : best), i);
    [m[i], m[pivot]] = [m[pivot], m[i]];
    for (let k = 0; k < size; k += 1) {
      if (k === i) continue;
      const factor = m[k][i] / m[i][i];
      for (let j = i; j <= size; j += 1) m[k][j] -= factor * m[i][j];
    }
  }
  return m.map((row, i) => row[size] / row[i]);
}
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

(async () => {
  const quests = (await all('quests', ['id', 'name', 'startCriterion', 'levelMin', 'categoryId', 'repeatType', 'isDungeonQuest', 'isPartyQuest', 'startPosition', 'need', 'stepIds']))
    .filter((q) => q.name?.fr && q.steps?.length);
  const zones = new Map((await all('quest-categories', ['id', 'name'])).map((c) => [c.id, c.name.fr]));
  const itemNames = new Map(JSON.parse(fs.readFileSync(data('captureCatalog.json'), 'utf8')).items.map(([id, name]) => [id, name]));

  const objectives = (q) => q.steps.flatMap((s) => s.objectives);
  const count = (q, types) => objectives(q).filter((o) => types.includes(o.typeId)).length;
  const maps = (q) => new Set(objectives(q).filter((o) => o.map).map((o) => `${o.map.posX},${o.map.posY}`)).size;
  const shape = (q) => [1, Math.log1p(objectives(q).length), q.steps.length / 5, count(q, FIGHT) / 3, maps(q) / 8, +q.isDungeonQuest, q.levelMin / 200];

  // La durée est apprise sur les quêtes dont un guide de DODEX donne la durée
  const { DOFUS_ROADMAPS } = require(data('roadmaps.ts'));
  const guided = new Map(DOFUS_ROADMAPS.flatMap((r) => r.phases.flatMap((p) => p.quests)).map((q) => [q.dofusdbId, q.estimatedMinutes]));
  const examples = quests.filter((q) => guided.get(q.id) <= 200);
  const minutesOf = (known) => {
    const weights = fit(known.map(shape), known.map((q) => Math.log(guided.get(q.id))));
    return (q) => Math.exp(dot(shape(q), weights));
  };
  const error = examples.reduce((sum, q) => sum + Math.abs(minutesOf(examples.filter((e) => e !== q))(q) - guided.get(q.id)), 0) / examples.length;
  const estimate = minutesOf(examples);

  const kept = quests.filter((q) => q.repeatType === 0 && !SKIPPED_CATEGORIES.includes(q.categoryId));
  const items = {};
  const rows = kept.map((q) => {
    // Le jeu multiplie la récompense de chaque étape par sa durée
    const reward = (field) => Math.round(100 * q.steps.reduce((sum, s) => sum + (s.duration ?? 0) * Math.max(0, ...(s.rewards ?? []).map((r) => r[field] ?? 0)), 0)) / 100;
    const needed = (q.need?.items ?? []).map((id, i) => [id, q.need.quantities[i]]).filter(([id]) => itemNames.has(id));
    for (const [id] of needed) items[id] = itemNames.get(id);
    const start = q.steps[0].objectives.find((o) => o.map)?.map;
    return [
      q.id, q.name.fr, q.categoryId, q.levelMin, q.startCriterion ?? '',
      guided.get(q.id) ?? Math.max(5, Math.round(estimate(q) / 5) * 5), +guided.has(q.id),
      count(q, TALK), count(q, BRING), count(q, FIGHT), count(q, EXPLORE), objectives(q).length,
      +!!q.isDungeonQuest, +!!q.isPartyQuest, reward('experienceRatio'), reward('kamasRatio'),
      start ? [start.posX, start.posY] : null, needed,
    ];
  });
  const unlocks = new Map();
  for (const q of kept) for (const id of requiredQuests(q.startCriterion)) unlocks.set(id, (unlocks.get(id) ?? 0) + 1);
  for (const row of rows) row.push(unlocks.get(row[0]) ?? 0);
  const used = new Set(kept.map((q) => q.categoryId));
  const zoneNames = Object.fromEntries([...zones].filter(([id]) => used.has(id)));
  fs.writeFileSync(data('questActivities.json'), `${JSON.stringify({ zones: zoneNames, items, quests: rows })}\n`);
  console.log(`${rows.length} quêtes, ${Object.keys(items).length} objets ; durée apprise sur ${examples.length} quêtes, erreur moyenne ${error.toFixed(1)} min`);
})().catch((error) => { console.error(error); process.exit(1); });
