import type { OcreMonsterEntry } from './dofusdb';

export type OcreCounts = Record<number, number>;
const MAX_COUNT = 99;

export function setCount(counts: OcreCounts, id: number, value: number): OcreCounts {
  const next = { ...counts };
  const qty = Math.max(0, Math.min(MAX_COUNT, value));
  if (qty === 0) delete next[id];
  else next[id] = qty;
  return next;
}

/** Monstres des étapes déjà rendues qui ne sont pas encore cochés. */
export function missingBeforeStep(monsters: OcreMonsterEntry[], counts: OcreCounts, step: number): OcreMonsterEntry[] {
  return monsters.filter((m) => m.stepNumber < step && !counts[m.id]);
}

/** Niveau maximal capturable par chaque pierre, d'après ses effets en jeu. */
const SOUL_STONES = [
  { name: 'Petite', maxLevel: 50 },
  { name: 'Moyenne', maxLevel: 100 },
  { name: 'Grande', maxLevel: 150 },
  { name: 'Énorme', maxLevel: 190 },
  { name: 'Gigantesque', maxLevel: 1000 },
];

/** La plus petite pierre suffisante pour chaque monstre, une pierre par monstre. */
export function soulStonesFor(monsters: OcreMonsterEntry[]): { name: string; maxLevel: number; qty: number }[] {
  return SOUL_STONES.map((stone, i) => ({
    ...stone,
    qty: monsters.filter((m) => m.level <= stone.maxLevel && (i === 0 || m.level > SOUL_STONES[i - 1].maxLevel)).length,
  })).filter((s) => s.qty > 0);
}

/** Propositions de la saisie rapide : les noms qui commencent par le texte d'abord, puis ceux qui le contiennent. */
export function suggestMonsters(monsters: OcreMonsterEntry[], query: string, normalize: (s: string) => string): OcreMonsterEntry[] {
  const q = normalize(query);
  if (!q) return [];
  const rank = (m: OcreMonsterEntry) => {
    const name = normalize(m.name);
    return name.startsWith(q) ? 0 : name.includes(` ${q}`) ? 1 : name.includes(q) ? 2 : 3;
  };
  return monsters.map((m) => ({ m, r: rank(m) })).filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || a.m.name.localeCompare(b.m.name, 'fr')).slice(0, 5).map((x) => x.m);
}
