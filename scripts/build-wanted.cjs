// Reconstruit src/data/wantedFacts.json (avis de recherche) depuis DofusDB.
// Usage : npm run build:wanted, à relancer après une mise à jour du jeu.
const fs = require('fs');
const path = require('path');
const { get, byIds, clean } = require('./build-dungeons.cjs');

const API = 'https://api.dofusdb.fr';
const OUT = path.join(__dirname, '..', 'src', 'data', 'wantedFacts.json');
const CATEGORY = 6;

const flat = (s) => ` ${clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[^a-zA-Z0-9]+/g, ' ').trim().toLowerCase()} `;

/** Avis sans monstre du même nom dans DofusDB et dont le texte ne donne pas la zone exacte. */
const NAMED = {
  34: "Cité d'Astrub",
  630: 'Tour de la Clepsydre',
  1332: 'Forêt enneigée',
};

async function all(resource, extra = '') {
  const first = await get(`${API}/${resource}?$limit=50&$skip=0${extra}`);
  const skips = [];
  for (let s = 50; s < first.total; s += 50) skips.push(s);
  const rows = [...first.data];
  for (let i = 0; i < skips.length; i += 5) {
    const pages = await Promise.all(skips.slice(i, i + 5).map((s) => get(`${API}/${resource}?$limit=50&$skip=${s}${extra}`)));
    rows.push(...pages.flatMap((p) => p.data));
  }
  return rows;
}

async function buildWantedFacts() {
  const [quests, subareas, areas] = await Promise.all([
    all('quests', `&categoryId=${CATEGORY}&$sort[id]=1`),
    all('subareas', '&$sort[id]=1&$select[]=id&$select[]=name&$select[]=areaId&$select[]=mapIds'),
    all('areas', '&$sort[id]=1'),
  ]);
  const objectives = await byIds('quest-objectives', quests.flatMap((q) => q.steps.flatMap((s) => s.objectiveIds)));
  const items = await byIds('items', quests.flatMap((q) => q.steps.flatMap((s) => (s.rewards || []).flatMap((r) => (r.itemsReward || []).map(([id]) => id)))));
  const target = (q) => clean(q.name.fr).replace(/^On recherche (les? |la |l')?/, '');
  const monsters = new Map((await Promise.all(quests.map((q) => get(`${API}/monsters?$limit=5&name.fr=${encodeURIComponent(target(q))}`)))).map((r, i) => [quests[i].id, r.data]));
  const areaName = new Map(areas.map((a) => [a.id, clean(a.name?.fr)]));
  const places = subareas.filter((z) => z.name?.fr).map((z) => ({ ...z, flat: flat(z.name.fr) }));

  const list = quests.map((quest) => {
    const step = quest.steps[0];
    const text = flat(step.description?.fr);
    // Zone du monstre recherché, sinon celle que nomme l'avis ; à nom égal, celle qui a le plus de cartes.
    const own = (monsters.get(quest.id) || []).flatMap((m) => m.subareas || [])[0];
    const zone = NAMED[quest.id]
      ? places.find((z) => z.name.fr === NAMED[quest.id])
      : places.find((z) => z.id === own) || places.filter((z) => z.flat.trim().length > 4 && text.includes(z.flat))
        .sort((a, b) => b.flat.length - a.flat.length || (b.mapIds?.length || 0) - (a.mapIds?.length || 0))[0];
    const jail = step.objectiveIds.map((id) => objectives.get(id)).reverse().find((o) => o?.map);
    return { quest, step, zone, jail };
  });

  const maps = await byIds('map-positions', list.flatMap((w) => w.zone?.mapIds || []));
  return list.map(({ quest, step, zone, jail }) => {
    const ground = (zone?.mapIds || []).map((id) => maps.get(id)).filter((m) => m?.worldMap === 1 && (m.posX || m.posY));
    const cx = ground.reduce((n, m) => n + m.posX, 0) / ground.length;
    const cy = ground.reduce((n, m) => n + m.posY, 0) / ground.length;
    const far = (m) => (m.posX - cx) ** 2 + (m.posY - cy) ** 2;
    const middle = ground.sort((a, b) => far(a) - far(b) || a.id - b.id)[0];
    return {
      id: `w-${quest.id}`,
      questId: quest.id,
      name: clean(quest.name.fr).replace(/^On recherche /, '').replace(/^\p{Ll}/u, (c) => c.toUpperCase()),
      level: quest.levelMin,
      ...(zone && { region: areaName.get(zone.areaId) || clean(zone.name.fr), subarea: clean(zone.name.fr) }),
      ...(middle && { spawnCoord: { x: middle.posX, y: middle.posY } }),
      ...(jail && { questCoord: { x: jail.map.posX, y: jail.map.posY } }),
      rewards: (step.rewards || []).flatMap((r) => r.itemsReward || []).map(([id, count]) => ({ name: clean(items.get(id)?.name?.fr), count })),
    };
  }).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'fr'));
}

module.exports = { buildWantedFacts };

if (require.main === module) {
  buildWantedFacts().then((facts) => {
    fs.writeFileSync(OUT, `[\n${facts.map((f) => `  ${JSON.stringify(f)}`).join(',\n')}\n]\n`);
    console.log(`${facts.length} avis, ${facts.filter((f) => !f.subarea).length} sans zone, ${facts.filter((f) => !f.spawnCoord).length} hors de la carte du monde.`);
  }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
