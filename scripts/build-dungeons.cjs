// Reconstruit src/data/dungeonFacts.json (donjons, boss, entrées, succès) depuis DofusDB.
// Usage : npm run build:dungeons, à relancer après une mise à jour du jeu.
const fs = require('fs');
const path = require('path');
const { normalizeDplnSlug } = require('../electron/dplnScraper.cjs');

const API = 'https://api.dofusdb.fr';
const OUT = path.join(__dirname, '..', 'src', 'data', 'dungeonFacts.json');

/** Identifiants déjà enregistrés dans les favoris et les profils. */
const KNOWN_IDS = {
  7: 'crocabulia', 71: 'comte-harebourg', 99: 'dantinea', 97: 'capitaine-meno', 98: 'koutoulou', 107: 'ilyzaelle',
  109: 'solar', 108: 'bethel', 118: 'servitude', 120: 'guerre', 53: 'minotot', 92: 'moon', 119: 'misere', 135: 'kabahal',
  83: 'reine-des-voleurs', 10: 'chene-mou', 54: 'royalmouth', 6: 'dragon-cochon', 52: 'wa-wabbit', 1: 'bouftou-royal',
};

/** Donjons dont la carte d'entrée est déjà à l'intérieur (labyrinthe, égouts, grotte) : accès depuis la carte du monde. */
const ACCESS = {
  'Antre du Dragon Cochon': [-1, 33, 'Territoire des Porcos'],
  'Centre du Labyrinthe du Minotoror': [-42, -17, 'Île du Minotoror'],
  'Salle du Minotot': [-42, -17, 'Île du Minotoror'],
  'Repaire de Sphincter Cell': [5, -8, 'Château d’Amakna'],
  'Tanière Givrefoux': [-80, -75, 'Crevasse Perge'],
  'Aquadôme de Merkator': [21, 18, 'Base abyssale'],
};

/** Page de guide quand son adresse ne reprend pas le nom du donjon. */
const PAGES = {
  'Salle du Minotot': 'minotot',
  'Donjon de la mine de Sakaï': 'donjon-de-la-mine-de-sakaiuml',
  'Pinacle du Temple': 'zuhul-gardien-de-la-source',
  'Pinacle du Temple (Aventure)': 'zuhul-gardien-de-la-source',
  'Repaire de Sphincter Cell': 'donjon-des-rats-du-chacircteau-damakna',
  'Fabrique de Malléfisk': 'fabrique-mallefisk',
  'Cale de l\'Arche d\'Otomaï': 'arche-dotomaiuml',
};

async function get(url, text = false) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (res.ok) return text ? res.text() : res.json();
      if (res.status < 500 && res.status !== 429) throw Object.assign(new Error(`HTTP ${res.status} : ${url}`), { fatal: true });
      throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (e.fatal || attempt === 4) throw e;
      await new Promise((r) => setTimeout(r, 900 * attempt));
    }
  }
}

async function byIds(resource, ids) {
  const unique = [...new Set(ids)].filter((id) => id > 0);
  const found = new Map();
  for (let i = 0; i < unique.length; i += 160) {
    const parts = [0, 40, 80, 120].map((o) => unique.slice(i + o, i + o + 40)).filter((p) => p.length);
    const pages = await Promise.all(parts.map((p) => get(`${API}/${resource}?$limit=50&${p.map((id) => `id[$in][]=${id}`).join('&')}`)));
    pages.forEach((page) => page.data.forEach((d) => found.set(d.id, d)));
  }
  return found;
}

const clean = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
const key = (s) => normalizeDplnSlug(s).replace(/-/g, '');

async function buildDungeonFacts() {
  const first = await get(`${API}/dungeons?$limit=50&$skip=0&$sort[id]=1`);
  const skips = [];
  for (let s = 50; s < first.total; s += 50) skips.push(s);
  const rest = await Promise.all(skips.map((s) => get(`${API}/dungeons?$limit=50&$skip=${s}&$sort[id]=1`)));
  const seen = new Set();
  const dungeons = [first, ...rest].flatMap((p) => p.data).filter((d) => {
    const name = d.name?.fr?.toLowerCase();
    if (!name || !d.bosses?.length || seen.has(name)) return false;
    seen.add(name);
    return true;
  });

  const [monsters, maps, achievements, sitemap] = await Promise.all([
    byIds('monsters', dungeons.flatMap((d) => d.bosses)),
    byIds('map-positions', dungeons.map((d) => d.entranceMapId)),
    byIds('achievements', dungeons.flatMap((d) => d.achievements || [])),
    get('https://www.dofuspourlesnoobs.com/sitemap.xml', true),
  ]);
  const zones = await byIds('subareas', [...maps.values()].map((m) => m.subAreaId));
  const challengeOf = (a) => Number(/\[challenge,(\d+)\]/.exec(a.description?.fr || '')?.[1] || 0);
  const challenges = await byIds('challenges', [...achievements.values()].map(challengeOf));
  const named = await byIds('monsters', [...challenges.values()].flatMap((c) => [c.targetMonsterId, Number(/^CK#(\d+)/i.exec(c.completionCriterion || '')?.[1] || 0)]));
  const slugs = [...sitemap.matchAll(/\.com\/([^<]+)\.html<\/loc>/g)].map((m) => m[1]);

  // Une dimension ou une île à part reprend parfois des coordonnées du Monde des Douze : y voyager mènerait au mauvais endroit.
  // Une grotte ou une tour de la même région reste, elle, au bon endroit.
  const elsewhere = new Set();
  await Promise.all([...maps.values()].filter((m) => m.worldMap > 1).map(async (m) => {
    const same = await get(`${API}/map-positions?$limit=50&posX=${m.posX}&posY=${m.posY}&worldMap=1`);
    // Les anomalies temporelles recouvrent des cartes de tout le jeu sans être un vrai lieu.
    const surface = [...(await byIds('subareas', same.data.map((s) => s.subAreaId))).values()].filter((z) => z.name.fr !== 'Anomalies temporelles');
    if (surface.length && !surface.some((z) => z.areaId === zones.get(m.subAreaId)?.areaId)) elsewhere.add(m.id);
  }));

  return dungeons.map((d) => {
    const name = clean(d.name.fr);
    const map = maps.get(d.entranceMapId);
    const zone = clean(zones.get(map?.subAreaId)?.name?.fr) || name;
    const bosses = d.bosses.map((id) => monsters.get(id)).filter(Boolean);
    const access = ACCESS[name];
    const slug = PAGES[name] || slugs.find((s) => key(s) === key(name)) || slugs.find((s) => key(s) === key(name.replace(/ \(Aventure\)$/, '')));
    return {
      id: KNOWN_IDS[d.id] || `d${d.id}`,
      dungeonId: d.id,
      name: bosses.map((b) => clean(b.name.fr)).join(', ') || name,
      dungeonName: name,
      level: d.optimalPlayerLevel || d.minLevel || 1,
      zone,
      imgUrl: bosses[0]?.img || '',
      bossIds: bosses.map((b) => b.id),
      ...(d.requiredObjects?.[0]?.id && { keyItemId: d.requiredObjects[0].id }),
      ...(access
        ? { entrance: { x: access[0], y: access[1], label: access[2] } }
        : map && !elsewhere.has(map.id) && { entrance: { x: map.posX, y: map.posY, label: zone } }),
      ...(slug && { page: slug }),
      achievements: (d.achievements || []).map((id) => achievements.get(id)).filter(Boolean).map((a) => {
        const c = challenges.get(challengeOf(a));
        const limit = /^ST<(\d+)/.exec(c?.completionCriterion || '')?.[1] || clean(named.get(Number(/^CK#(\d+)/i.exec(c?.completionCriterion || '')?.[1]))?.name?.fr);
        const tip = c
          ? `${clean(c.name.fr)} : ${clean(c.description.fr).replace(/\{0\}/g, clean(named.get(c.targetMonsterId)?.name?.fr) || 'la cible').replace(/\{1\}/g, limit || 'la limite indiquée')}`
          : clean(a.description?.fr).replace(/\s*\[challenge,\d+\]/g, '');
        return { id: `live-ach-${a.id}`, name: clean(a.name.fr), tip, points: a.points || 0 };
      }),
    };
  }).sort((a, b) => b.level - a.level || a.dungeonName.localeCompare(b.dungeonName, 'fr'));
}

async function main() {
  const facts = await buildDungeonFacts();
  fs.writeFileSync(OUT, `[\n${facts.map((f) => `  ${JSON.stringify(f)}`).join(',\n')}\n]\n`);
  console.log(`${facts.length} donjons, ${facts.reduce((n, f) => n + f.achievements.length, 0)} succès, ${facts.filter((f) => !f.entrance).length} dans une zone à part, ${facts.filter((f) => !f.page).length} sans page de guide.`);
}

module.exports = { buildDungeonFacts, get, byIds, clean };

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
