// Régénère src/data/captureCatalog.json et src/data/recipes.json depuis DofusDB : node scripts/build-capture-catalog.cjs
// Les noms sont embarqués pour que le texte lu à l'écran ne quitte jamais l'ordinateur.
const fs = require('node:fs');
const path = require('node:path');

const { all, requiredQuests } = require('./dofusdb-api.cjs');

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
