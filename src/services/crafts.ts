/** [objet fabriqué, niveau, ingrédients, quantités] */
export type RecipeRow = [resultId: number, level: number, ingredients: number[], quantities: number[]];

export interface CraftIdea {
  resultId: number;
  level: number;
  /** Nombre de fabrications possibles avec le stock ; 0 s'il manque quelque chose. */
  times: number;
  missing: { id: number; qty: number }[];
  ingredientCount: number;
  /** Une quantité possédée n'est qu'un minimum : `times` aussi, et `missing` est un maximum. */
  unsure: boolean;
}

/** Recettes réalisables, puis celles où il manque au plus `maxMissing` ingrédients mais où l'on possède déjà quelque chose. */
export function findCrafts(recipes: RecipeRow[], stock: ReadonlyMap<number, number>, maxMissing = 3, partial: ReadonlySet<number> = new Set()): CraftIdea[] {
  const ideas: CraftIdea[] = [];
  for (const [resultId, level, ingredients, quantities] of recipes) {
    if (!ingredients.some((id) => (stock.get(id) ?? 0) > 0)) continue;
    const missing = ingredients
      .map((id, i) => ({ id, qty: quantities[i] - (stock.get(id) ?? 0) }))
      .filter((m) => m.qty > 0);
    if (missing.length > maxMissing) continue;
    const times = missing.length ? 0 : Math.min(...ingredients.map((id, i) => Math.floor((stock.get(id) ?? 0) / quantities[i])));
    ideas.push({ resultId, level, times, missing, ingredientCount: ingredients.length, unsure: ingredients.some((id) => partial.has(id)) });
  }
  return ideas.sort((a, b) => a.missing.length - b.missing.length || b.level - a.level);
}
