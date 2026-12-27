// Vérifie les données écrites à la main contre DofusDB. À lancer avant chaque publication.
// Code de sortie 1 : une référence est fausse, ou DofusDB n'a pas répondu (rien n'est vérifié).
const path = require('node:path');
const Module = require('node:module');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const BASE = 'https://api.dofusdb.fr';

function loadData() {
  const contents = `
    export * from './data/metaStuffs';
    export { DOFUS_ROADMAPS } from './data/roadmaps';
    export { PROGRESSION_GUIDES } from './data/progressionGuides';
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
      for (const quest of phase.quests ?? []) if (quest.dofusdbId) quests.push({ ...quest, guide: guide.id });
    }
  }
  if (!quests.length) errors.push('aucune quête trouvée dans les guides : le contrôle ne lit plus les données');
  const realQuests = await byIds('quests', quests.map((q) => q.dofusdbId), '&$select[]=id&$select[]=name');
  for (const quest of quests) {
    if (!realQuests.has(quest.dofusdbId)) errors.push(`guide ${quest.guide} : quête #${quest.dofusdbId} inexistante`);
  }

  // 3. Avertissements : le stuff existe mais n'est pas jouable ou pas ce qu'il annonce.
  const details = await data.fetchItemsBatch(refs.map((r) => r.dofusdbId));
  if (refs.some((r) => !details.has(r.dofusdbId))) warnings.push('certains objets n’ont pas pu être relus : conditions non vérifiées');
  const sets = await data.fetchItemSetsBatch([...details.values()].map((d) => d.itemSetId).filter((id) => id > 0));
  if (!errors.length) {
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

  console.log(`${data.META_STUFFS.length} stuffs, ${refs.length} objets et ${quests.length} quêtes vérifiés.`);
  warnings.forEach((w) => console.log(`  à corriger : ${w}`));
  errors.forEach((e) => console.error(`  ERREUR : ${e}`));
  if (errors.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Contrôle impossible : ${error.message}`);
  process.exitCode = 1;
});
