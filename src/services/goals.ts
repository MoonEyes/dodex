import type { PersonalGoal } from '../types/dofus';

/** Part des étapes cochées par catégorie ; un objectif sans étape compte comme une étape à faire. */
export function goalProgress(goals: PersonalGoal[]): { category: string; percent: number }[] {
  const totals = new Map<string, { done: number; total: number }>();
  for (const g of goals) {
    const t = totals.get(g.category) ?? { done: 0, total: 0 };
    t.done += g.steps.filter((s) => s.done).length;
    t.total += Math.max(1, g.steps.length);
    totals.set(g.category, t);
  }
  return [...totals].map(([category, t]) => ({ category, percent: Math.floor((t.done / t.total) * 100) }));
}
