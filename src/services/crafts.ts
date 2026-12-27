/** [objet fabriqué, niveau, ingrédients, quantités] */
export type RecipeRow = [resultId: number, level: number, ingredients: number[], quantities: number[]];

export interface CraftIdea {
  resultId: number;
  level: number;
  /** Nombre de fabrications possibles avec le stock ; 0 s'il manque quelque chose. */
  times: number;
  missing: { id: number; qty: number }[];
  /** Objets possédés en quantité inconnue : ni comptés, ni déclarés manquants. */
  check: { id: number; qty: number }[];
  ingredientCount: number;
  /** Une quantité possédée n'est qu'un minimum : `times` aussi, et `missing` est un maximum. */
  unsure: boolean;
}

/** Dans `stock`, un objet présent sans quantité (`undefined`) a été vu, mais sa quantité est inconnue. Recettes réalisables, puis celles où il manque au plus `maxMissing` ingrédients mais où l'on possède déjà quelque chose. */
export function findCrafts(recipes: RecipeRow[], stock: ReadonlyMap<number, number | undefined>, maxMissing = 3, partial: ReadonlySet<number> = new Set()): CraftIdea[] {
  const ideas: CraftIdea[] = [];
  for (const [resultId, level, ingredients, quantities] of recipes) {
    const unknown = (id: number) => stock.has(id) && stock.get(id) === undefined;
    if (!ingredients.some((id) => unknown(id) || (stock.get(id) ?? 0) > 0)) continue;
    const check = ingredients.map((id, i) => ({ id, qty: quantities[i] })).filter((c) => unknown(c.id));
    const missing = ingredients
      .map((id, i) => ({ id, qty: quantities[i] - (stock.get(id) ?? 0) }))
      .filter((m) => !unknown(m.id) && m.qty > 0);
    // Une quantité à vérifier peut manquer : la recette n'est pas « réalisable maintenant »
    if (missing.length + check.length > maxMissing) continue;
    const times = missing.length || check.length ? 0 : Math.min(...ingredients.map((id, i) => Math.floor((stock.get(id) ?? 0) / quantities[i])));
    ideas.push({ resultId, level, times, missing, check, ingredientCount: ingredients.length, unsure: ingredients.some((id) => partial.has(id)) });
  }
  return ideas.sort((a, b) => a.missing.length + a.check.length - b.missing.length - b.check.length || b.level - a.level);
}
