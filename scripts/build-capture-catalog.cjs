// Régénère src/data/captureCatalog.json et src/data/recipes.json depuis DofusDB : node scripts/build-capture-catalog.cjs
// Les noms sont embarqués pour que le texte lu à l'écran ne quitte jamais l'ordinateur.
const fs = require('node:fs');
const path = require('node:path');

const API = 'https://api.dofusdb.fr';
async function getPage(url) {
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (attempt === 3) throw new Error(`HTTP ${res.status} : ${url}`);
    await new Promise((r) => setTimeout(r, attempt * 600));
  }
}

async function all(resource, fields) {
  const select = fields.map((f) => `$select[]=${f}`).join('&');
  // Une fiche cassée fait échouer toute sa page : on divise jusqu'à l'isoler
  const page = async (skip, limit = 50) => {
    try {
      return await getPage(`${API}/${resource}?$limit=${limit}&$skip=${skip}&$sort[id]=1&${select}`);
    } catch (error) {
      if (limit === 1) {
        console.warn(`Fiche ignorée, position ${skip} : ${error.message}`);
        broken += 1;
        return { data: [] };
      }
      const half = Math.floor(limit / 2);
      const parts = [await page(skip, half), await page(skip + half, limit - half)];
      return { total: parts[0].total ?? parts[1].total, data: parts.flatMap((p) => p.data) };
    }
  };
  let broken = 0;
  const first = await page(0);
  const rows = [...first.data];
  const offsets = [];
  for (let skip = 50; skip < first.total; skip += 50) offsets.push(skip);
  // Cinq pages à la fois : assez rapide sans peser sur l'API communautaire
  while (offsets.length) rows.push(...(await Promise.all(offsets.splice(0, 5).map((skip) => page(skip)))).flatMap((p) => p.data));
  if (new Set(rows.map((r) => r.id)).size !== first.total - broken || broken > 5) throw new Error(`${resource} : ${new Set(rows.map((r) => r.id)).size} fiches sur ${first.total}, ${broken} cassées`);
  return rows;
}

// Seules les conditions simples reliées par « et » prouvent qu'une quête préalable est terminée
function requiredQuests(criterion) {
  if (typeof criterion !== 'string' || /[|()]/.test(criterion)) return [];
  return criterion.split('&').map((c) => /^Qf=(\d+)$/.exec(c.trim())).filter(Boolean).map((m) => Number(m[1]));
}

(async () => {
  const quests = await all('quests', ['id', 'name', 'startCriterion']);
  const achievements = await all('achievements', ['id', 'name', 'objectiveIds', 'need']);
  const items = await all('items', ['id', 'name', 'iconId']);
  const catalog = {
    quests: quests.filter((q) => q.name?.fr).map((q) => [q.id, q.name.fr, requiredQuests(q.startCriterion)]),
    // Un succès ne prouve ses quêtes que s'il est composé uniquement de quêtes, une par objectif
    achievements: achievements.filter((a) => a.name?.fr).map((a) => {
      const ids = a.need?.quests ?? [];
      const onlyQuests = ids.length === a.objectiveIds?.length && !a.need?.achievements?.length;
      return [a.id, a.name.fr, onlyQuests ? ids : []];
    }),
    items: items.filter((i) => i.name?.fr).map((i) => [i.id, i.name.fr, i.iconId]),
  };
  fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'captureCatalog.json'), `${JSON.stringify(catalog)}\n`);

  const recipes = (await all('recipes', ['id', 'resultLevel', 'ingredientIds', 'quantities']))
    .filter((r) => r.ingredientIds?.length && r.ingredientIds.length === r.quantities?.length)
    .map((r) => [r.id, r.resultLevel, r.ingredientIds, r.quantities]);
  fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'recipes.json'), `${JSON.stringify(recipes)}\n`);
  console.log(`${catalog.quests.length} quêtes, ${catalog.achievements.length} succès, ${catalog.items.length} objets, ${recipes.length} recettes`);
})();
