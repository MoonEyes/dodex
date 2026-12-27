// Vérifie les données écrites à la main contre DofusDB. À lancer avant chaque publication.
// Code de sortie 1 : une référence est fausse, ou DofusDB n'a pas répondu (rien n'est vérifié).
const path = require('node:path');
const Module = require('node:module');
const esbuild = require('esbuild');

const { buildDungeonFacts } = require('./build-dungeons.cjs');
const { buildWantedFacts } = require('./build-wanted.cjs');

const root = path.join(__dirname, '..');
const BASE = 'https://api.dofusdb.fr';

function loadData() {
  const contents = `
    export * from './data/metaStuffs';
    export { DOFUS_ROADMAPS } from './data/roadmaps';
    export { PROGRESSION_GUIDES } from './data/progressionGuides';
    export { BEGINNER_LESSONS, BEGINNER_ROADMAP_STAGES } from './data/beginnerGuides';
    export { DOFUS_ZAAPS } from './data/zaaps';
    export { fetchQuestById } from './services/dofusdb';
    export { elementNote, computeBuildStats, investFor } from './utils/buildStats';
    export { fetchItemsBatch, fetchItemSetsBatch } from './services/dofusdb';
  `;
  const { outputFiles } = esbuild.buildSync({
    stdin: { contents, resolveDir: path.join(root, 'src'), loader: 'ts' },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
  });
  const bundle = new Module('data');
  bundle.paths = Module._nodeModulePaths(root);
  bundle._compile(outputFiles[0].text, path.join(root, 'data.cjs'));
  return bundle.exports;
}

async function byIds(kind, ids, select) {
  const found = new Map();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 50) {
    const query = unique.slice(i, i + 50).map((id) => `id[$in][]=${id}`).join('&');
    const res = await fetch(`${BASE}/${kind}?${query}&$limit=50${select}`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`DofusDB HTTP ${res.status}`);
    for (const row of (await res.json()).data) found.set(row.id, row);
  }
  return found;
}

const clean = (name) => String(name || '').replace(/[’`]/g, "'").replace(/œ/g, 'oe').trim().toLowerCase();

const spot = (x, y) => `${x},${y}`;

/** Toutes les positions d'une donnée : objets { x, y } et mentions « [x,y] » dans les textes. */
function positions(value, found = new Set()) {
  if (typeof value === 'string') {
    for (const [, x, y] of value.matchAll(/\[(-?\d{1,3}),\s?(-?\d{1,3})\]/g)) found.add(spot(x, y));
  } else if (value && typeof value === 'object') {
    if (typeof value.x === 'number' && typeof value.y === 'number') found.add(spot(value.x, value.y));
    Object.values(value).forEach((child) => positions(child, found));
  }
  return found;
}

/**
 * Positions des guides : sur une quête Dofus, chacune doit être un objectif de la quête ; ailleurs, un zaap
 * du jeu ou un objectif d'une quête Dofus.
 */
async function checkGuides(data, errors, warnings) {
  const res = await fetch(`${BASE}/hints?gfx=410&$limit=50`, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`DofusDB HTTP ${res.status}`);
  const zaaps = new Set((await res.json()).data.map((z) => spot(z.x, z.y)));
  for (const zaap of data.DOFUS_ZAAPS) if (!zaaps.has(spot(zaap.x, zaap.y))) errors.push(`zaap « ${zaap.name} » [${spot(zaap.x, zaap.y)}] inconnu du jeu`);

  const quests = data.DOFUS_ROADMAPS.flatMap((guide) => guide.phases.flatMap((phase) => phase.quests.map((quest) => ({ guide, quest }))));
  // Lieu et PNJ de lancement de chaque quête.
  const raw = await byIds('quests', quests.map((q) => q.quest.dofusdbId), '&$select[]=id&$select[]=startPosition');
  const launches = [...raw.values()].flatMap((q) => q.startPosition || []);
  const maps = await byIds('map-positions', launches.map((s) => s.mapId), '&$select[]=id&$select[]=posX&$select[]=posY');
  const npcs = await byIds('npcs', launches.map((s) => s.npcId), '&$select[]=id&$select[]=name');

  const objectives = new Set();
  let next = 0;
  const worker = async () => {
    while (next < quests.length) {
      const { guide, quest } = quests[next++];
      const live = await data.fetchQuestById(quest.dofusdbId);
      const real = positions(
        live.steps.flatMap((step) => step.objectives.map((o) => [{ x: o.posX, y: o.posY }, ...(o.extraCoords || [])]))
      );
      const starts = (raw.get(quest.dofusdbId)?.startPosition || []).map((s) => ({
        spot: spot(maps.get(s.mapId)?.posX, maps.get(s.mapId)?.posY),
        npc: npcs.get(s.npcId)?.name?.fr,
      }));
      starts.forEach((s) => real.add(s.spot));
      real.forEach((p) => objectives.add(p));
      const label = `guide ${guide.id} : « ${quest.name} »`;
      if (clean(live.name) !== clean(quest.name)) errors.push(`${label} s'appelle « ${live.name} »`);
      // La fiche montre le PNJ de lancement, puis le vrai premier objectif.
      const flat = (value) => clean(value).replace(/\s+/g, ' ');
      const firstText = live.steps.flatMap((step) => step.objectives)[0]?.text;
      const shown = quest.steps.findIndex((step) => flat(step.title) === flat(firstText));
      if (shown < 0) errors.push(`${label} : le premier objectif devrait être « ${firstText} »`);
      else if (shown > 0 && !starts.some((s) => flat(quest.steps[0].title).includes(flat(s.npc)))) errors.push(`${label} : « ${quest.steps[0].title} » ne lance pas la quête`);
      if (shown === 0 && starts.length && !starts.some((s) => flat(firstText).includes(flat(s.npc)))) errors.push(`${label} : il manque « Parler à ${starts[0].npc} »`);
      for (const p of positions(quest.steps)) if (!real.has(p)) errors.push(`${label} : position [${p}] absente de la quête`);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);

  const known = new Set([...zaaps, ...objectives]);
  const free = {
    'guides de progression': data.PROGRESSION_GUIDES,
    'guide débutant': [data.BEGINNER_LESSONS, data.BEGINNER_ROADMAP_STAGES],
    'textes des guides Dofus': data.DOFUS_ROADMAPS.map((g) => [g.prerequisites, g.globalOptimizationTips, g.phases.map((p) => p.optimizationTip)]),
  };
  for (const [name, value] of Object.entries(free)) {
    for (const p of positions(value)) if (!known.has(p)) errors.push(`${name} : position [${p}] non confirmée`);
  }

  // Une entrée reliée à une quête doit porter son nom : sinon la cocher coche autre chose.
  const chapters = data.PROGRESSION_GUIDES.flatMap((g) => g.phases.flatMap((p) => p.quests)).filter((q) => q.dofusdbId > 0);
  const names = await byIds('quests', chapters.map((q) => q.dofusdbId), '&$select[]=id&$select[]=name');
  const mislinked = chapters.filter((q) => !clean(q.name).startsWith(clean(names.get(q.dofusdbId)?.name?.fr)));
  for (const q of mislinked) errors.push(`chapitre « ${q.name} » relié à la quête « ${names.get(q.dofusdbId)?.name?.fr} »`);
}

/** Un fichier généré doit être celui que DofusDB donne aujourd'hui. */
async function checkFacts(file, build, command, errors) {
  const saved = require(`../src/data/${file}`);
  const live = new Map((await build()).map((d) => [d.id, d]));
  for (const row of saved) {
    const real = live.get(row.id);
    const fields = real ? [...new Set([...Object.keys(real), ...Object.keys(row)])].filter((k) => JSON.stringify(real[k]) !== JSON.stringify(row[k])) : ['fiche'];
    if (fields.length) errors.push(`${row.dungeonName || row.name} : ${fields.join(', ')} à refaire (npm run ${command})`);
    live.delete(row.id);
  }
  for (const missing of live.values()) errors.push(`${missing.dungeonName || missing.name} manque (npm run ${command})`);
  return saved.length;
}

async function main() {
  // Le service DofusDB de l'app utilise le navigateur : ces deux objets suffisent sous Node.
  globalThis.window = { dispatchEvent() {} };
  const data = loadData();
  const errors = [];
  const warnings = [];

  // 1. Objets des stuffs, variantes low-cost comprises.
  const refs = [];
  for (const stuff of data.META_STUFFS) {
    for (const item of stuff.items) refs.push({ ...item, where: stuff.id, types: data.SLOT_TYPE_IDS[item.slot] });
    for (const dofus of stuff.dofusSlots) refs.push({ ...dofus, where: stuff.id, types: [23, 151, 217] });
  }
  for (const item of Object.values(data.LOW_COST_ITEM_SWAPS)) refs.push({ ...item, where: 'variante low-cost' });
  for (const dofus of data.LOW_COST_DOFUS_FALLBACKS) refs.push({ ...dofus, where: 'Dofus low-cost', types: [23, 151, 217] });

  const items = await byIds('items', refs.map((r) => r.dofusdbId), '&$select[]=id&$select[]=name&$select[]=level&$select[]=typeId');
  for (const ref of refs) {
    const real = items.get(ref.dofusdbId);
    const label = `${ref.where} : « ${ref.name} » (#${ref.dofusdbId})`;
    if (!real) { errors.push(`${label} n'existe pas`); continue; }
    // Les Dofus sont écrits sous un nom court (« Remueur », « Nomade »).
    const short = ref.types?.includes(23) && clean(real.name?.fr).includes(clean(ref.name));
    if (clean(real.name?.fr) !== clean(ref.name) && !short) errors.push(`${label} s'appelle « ${real.name?.fr} »`);
    if (ref.level !== undefined && ref.level !== real.level) errors.push(`${label} : niveau ${ref.level}, en jeu ${real.level}`);
    if (ref.types && !ref.types.includes(real.typeId)) errors.push(`${label} ne va pas dans cet emplacement (type ${real.typeId})`);
  }

  // 2. Quêtes des guides.
  const quests = [];
  for (const guide of [...data.DOFUS_ROADMAPS, ...data.PROGRESSION_GUIDES]) {
    for (const phase of guide.phases ?? []) {
      for (const quest of phase.quests ?? []) if (quest.dofusdbId > 0) quests.push({ ...quest, guide: guide.id });
    }
  }
  if (!quests.length) errors.push('aucune quête trouvée dans les guides : le contrôle ne lit plus les données');
  const realQuests = await byIds('quests', quests.map((q) => q.dofusdbId), '&$select[]=id&$select[]=name');
  for (const quest of quests) {
    if (!realQuests.has(quest.dofusdbId)) errors.push(`guide ${quest.guide} : quête #${quest.dofusdbId} inexistante`);
  }

  const stuffErrors = errors.length;
  const [dungeons, wanted] = await Promise.all([
    checkFacts('dungeonFacts.json', buildDungeonFacts, 'build:dungeons', errors),
    checkFacts('wantedFacts.json', buildWantedFacts, 'build:wanted', errors),
    checkGuides(data, errors, warnings),
  ]);

  // 3. Avertissements : le stuff existe mais n'est pas jouable ou pas ce qu'il annonce.
  const details = await data.fetchItemsBatch(refs.map((r) => r.dofusdbId));
  if (refs.some((r) => !details.has(r.dofusdbId))) warnings.push('certains objets n’ont pas pu être relus : conditions non vérifiées');
  const sets = await data.fetchItemSetsBatch([...details.values()].map((d) => d.itemSetId).filter((id) => id > 0));
  if (!stuffErrors) {
    for (const stuff of data.META_STUFFS) {
      const low = data.buildLowCostVariant(stuff);
      for (const [label, items, dofus] of [['', stuff.items, stuff.dofusSlots], [' (low-cost)', low.items, low.dofusSlots]]) {
        const stats = data.computeBuildStats(
          { level: data.requiredLevel(stuff), items, dofus, parcho: true, investElement: data.investFor(stuff, details) },
          details, sets,
        );
        for (const warning of stats.warnings) warnings.push(`${stuff.id}${label} : ${warning}`);
      }
      const note = data.elementNote(stuff, details);
      if (note) warnings.push(`${stuff.id} : ${note}`);
    }
  }

  console.log(`${data.META_STUFFS.length} stuffs, ${refs.length} objets, ${quests.length} quêtes, ${dungeons} donjons et ${wanted} avis vérifiés.`);
  warnings.forEach((w) => console.log(`  à corriger : ${w}`));
  errors.forEach((e) => console.error(`  ERREUR : ${e}`));
  if (errors.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Contrôle impossible : ${error.message}`);
  process.exitCode = 1;
});
