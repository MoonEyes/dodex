import type { CaptureSlot, OwnedItem } from '../types/dofus';
import type { CaptureCatalog } from './captureImport';

/** Empreintes des icônes déjà nommées par le joueur, apprises sur son ordinateur. */
export type IconMemory = [itemId: number, print: string][];

export interface IconStack {
  key: number;
  print: number[];
  icon: string;
  /** `null` : quantité illisible, à vérifier. */
  qty: number | null;
  /** Une lecture au moins n'a pas donné ce nombre : à vérifier. */
  atLeast?: boolean;
  /** `null` : à nommer, ou à confirmer si `guesses` propose des objets. Rien n'est alors enregistré. */
  itemId: number | null;
  /** Objets auxquels l'icône ressemble sans certitude, le plus proche d'abord. */
  guesses?: number[];
  /** Lectures où la case a été vue. Deux piles vues ensemble sont bien deux piles. */
  shots: number[];
  /** Piles que le joueur dit différentes de celle-ci. */
  apart?: number[];
  /** Le joueur dit que c'est une pile déjà comptée : sa clé. */
  sameAs?: number;
  /** Quantité saisie par le joueur : les lectures suivantes ne la changent plus. */
  edited?: boolean;
  /** Retirée par le joueur : gardée pour ne pas réapparaître à la lecture suivante. */
  removed?: boolean;
}

export interface Recognition {
  /** Objet certain, ou `null` : c'est au joueur de répondre. */
  id: number | null;
  guesses: number[];
}

export const ICON_MEMORY_KEY = 'dodex_icon_prints_v1';
const PRINT_SIZE = 400;
const MAX_ICONS = 1500;
const PRINTS_PER_ITEM = 4;
// Des icônes différentes peuvent être très proches (mesuré sur les icônes publiques de DofusDB) : seule
// une image presque identique est tenue pour la même sans demander. Au-delà, on ne fait que proposer.
/** Case relue : deux images plus éloignées restent deux piles. */
const SAME = 1.5;
/** Objet nommé sans demander. */
const SURE = 1.5;
const LIKE = 45;
const CLEAR = 8;
const MAX_GUESSES = 3;

/** Écart moyen par bloc. Aucun bloc n'est écarté : une rune ne se distingue souvent d'une autre que par son signe. */
export function distance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || !a.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i]);
  return sum / (a.length / 4);
}

const encode = (print: number[]) => btoa(String.fromCharCode(...print));
const decode = (text: string) => Array.from(atob(text), (c) => c.charCodeAt(0));

export function isLearned(e: unknown): e is IconMemory[number] {
  if (!Array.isArray(e) || !Number.isInteger(e[0]) || typeof e[1] !== 'string') return false;
  try {
    return decode(e[1]).length === PRINT_SIZE;
  } catch {
    return false;
  }
}

export function loadIconMemory(): IconMemory {
  try {
    const raw = JSON.parse(localStorage.getItem(ICON_MEMORY_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(isLearned) : [];
  } catch {
    return [];
  }
}

export function saveIconMemory(memory: IconMemory) {
  try {
    localStorage.setItem(ICON_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // stockage plein : les icônes seront à nommer de nouveau
  }
}

/**
 * Ajoute les icônes nommées. Seule la même image (renommée) ou une image presque identique du même objet
 * est remplacée : nommer un objet n'efface jamais un objet qui lui ressemble.
 */
export function learnIcons(memory: IconMemory, stacks: IconStack[]): IconMemory {
  const named = stacks.filter((s) => s.itemId !== null && !s.removed)
    .map((s) => ({ id: s.itemId!, print: s.print, encoded: encode(s.print) }));
  const kept = memory.filter(([id, print]) => {
    const old = decode(print);
    return !named.some((s) => s.encoded === print || (s.id === id && distance(s.print, old) <= SAME));
  });
  const all = [...kept, ...named.map((s): IconMemory[number] => [s.id, s.encoded])];
  // Quelques images par objet, les plus récentes
  const count = new Map<number, number>();
  const recent = all.reverse().filter(([id]) => {
    count.set(id, (count.get(id) ?? 0) + 1);
    return count.get(id)! <= PRINTS_PER_ITEM;
  }).reverse();
  // Mémoire pleine : retirer d'abord les images en double, pour oublier le moins d'objets possible
  let excess = recent.length - MAX_ICONS;
  const trimmed = recent.filter(([id]) => {
    if (excess <= 0 || count.get(id)! < 2) return true;
    count.set(id, count.get(id)! - 1);
    excess -= 1;
    return false;
  });
  return trimmed.slice(-MAX_ICONS);
}

/** Objets dont l'image sert aussi à d'autres objets : l'image seule ne dit pas lequel c'est. */
export function twinItems(catalog: Pick<CaptureCatalog, 'items'>): Set<number> {
  const count = new Map<number, number>();
  for (const [, , iconId] of catalog.items) count.set(iconId, (count.get(iconId) ?? 0) + 1);
  return new Set(catalog.items.filter((i) => count.get(i[2])! > 1).map((i) => i[0]));
}

/** Certain seulement pour une image presque identique, sans rival proche ni objet à la même icône. */
export function createRecognizer(memory: IconMemory, twins: ReadonlySet<number> = new Set()): (print: number[]) => Recognition {
  const known = memory.map(([id, print]) => ({ id, print: decode(print) }));
  return (print) => {
    const near = known.map(({ id, print: p }) => ({ id, d: distance(print, p) })).filter((n) => n.d <= LIKE).sort((a, b) => a.d - b.d);
    const best = near[0];
    if (!best) return { id: null, guesses: [] };
    const sure = best.d <= SURE && !twins.has(best.id) && !near.some((n) => n.id !== best.id && n.d - best.d < CLEAR);
    return sure ? { id: best.id, guesses: [] } : { id: null, guesses: [...new Set(near.map((n) => n.id))].slice(0, MAX_GUESSES) };
  };
}

type Count = { qty: number | null; atLeast?: boolean };
/** Même case relue : le plus grand nombre lu, à vérifier si les deux lectures diffèrent. */
function bestOf(old: Count, now: Count): Count {
  if (old.qty === null) return { qty: now.qty, atLeast: now.atLeast };
  if (now.qty === null) return { qty: old.qty, atLeast: old.atLeast };
  return { qty: Math.max(old.qty, now.qty), atLeast: old.atLeast || now.atLeast || old.qty !== now.qty };
}

/**
 * Ajoute les cases d'une capture à celles déjà vues. Une case n'est tenue pour déjà vue que si son image est presque
 * identique, et chaque pile ne sert qu'une fois : deux cases d'une même capture restent deux piles.
 */
export function addSlots(stacks: IconStack[], slots: CaptureSlot[], recognize: (print: number[]) => Recognition): IconStack[] {
  const shot = stacks.reduce((max, s) => Math.max(max, ...s.shots), 0) + 1;
  const pairs = slots.flatMap((slot, i) => stacks.map((stack, j) => ({ i, j, d: distance(stack.print, slot.print), other: stack.qty === slot.qty ? 0 : 1 })))
    .filter((p) => p.d <= SAME)
    // À image égale, la pile de même quantité d'abord
    .sort((a, b) => a.other - b.other || a.d - b.d);
  const next = [...stacks];
  const matched = new Map<number, number>();
  const used = new Set<number>();
  for (const { i, j } of pairs) {
    if (matched.has(i) || used.has(j)) continue;
    matched.set(i, j);
    used.add(j);
  }
  let key = stacks.reduce((max, s) => Math.max(max, s.key), 0);
  slots.forEach((slot, i) => {
    const j = matched.get(i);
    if (j === undefined) {
      const { id, guesses } = recognize(slot.print);
      key += 1;
      next.push({ key, print: slot.print, icon: slot.icon, qty: slot.qty, shots: [shot], itemId: id, ...(guesses.length ? { guesses } : {}) });
      return;
    }
    next[j] = { ...next[j], shots: [...next[j].shots, shot] };
    // Une pile que le joueur a réunie à une autre compte pour elle
    const at = next[j].sameAs === undefined ? j : next.findIndex((s) => s.key === next[j].sameAs);
    if (at < 0) return;
    if (at !== j) next[at] = { ...next[at], shots: [...next[at].shots, shot] };
    if (!next[at].edited) next[at] = { ...next[at], ...bestOf(next[at], slot) };
  });
  return next;
}

const together = (a: IconStack, b: IconStack) =>
  a.shots.some((s) => b.shots.includes(s)) || !!a.apart?.includes(b.key) || !!b.apart?.includes(a.key);

/**
 * Piles d'un même objet jamais vues ensemble : la seconde est peut-être la première, relue. Le joueur répond.
 * Une question par pile, avec la première pile qui pose le doute.
 */
export function doubleDoubts(stacks: IconStack[]): Map<number, IconStack> {
  const named = stacks.filter((s) => s.itemId !== null && !s.removed);
  const doubts = new Map<number, IconStack>();
  named.forEach((b, i) => {
    const a = named.slice(0, i).find((o) => o.itemId === b.itemId && !together(o, b));
    if (a) doubts.set(b.key, a);
  });
  return doubts;
}

/** « C'est la même pile » : elle ne compte qu'une fois. */
export function samePile(stacks: IconStack[], key: number, into: number): IconStack[] {
  const gone = stacks.find((s) => s.key === key);
  if (!gone) return stacks;
  return stacks.map((s) => {
    if (s.key === into) return { ...s, shots: [...new Set([...s.shots, ...gone.shots])], ...(s.edited ? {} : bestOf(s, gone)) };
    if (s.key === key) return { ...s, removed: true, sameAs: into };
    return s.sameAs === key ? { ...s, sameAs: into } : s;
  });
}

/** « C'est une pile en plus » : les deux s'additionnent. */
export function otherPile(stacks: IconStack[], key: number, from: number): IconStack[] {
  return stacks.map((s) => (s.key === key ? { ...s, apart: [...(s.apart ?? []), from] } : s));
}

/**
 * Objets certains ou confirmés, dont la quantité est connue ou saisie. Tant qu'une question reste ouverte sur un objet,
 * seul ce qui a été vu à la fois est compté, comme un minimum.
 */
export function stacksToItems(stacks: IconStack[], catalog: Pick<CaptureCatalog, 'items'>): OwnedItem[] {
  const byId = new Map(catalog.items.map((i) => [i[0], i]));
  const live = stacks.filter((s) => !s.removed);
  const doubts = doubleDoubts(stacks);
  const unsure = new Set(live.filter((s) => s.itemId === null).map((s) => s.guesses?.[0]));
  const groups = new Map<number, IconStack[]>();
  for (const s of live) if (s.itemId !== null && byId.has(s.itemId)) groups.set(s.itemId, [...(groups.get(s.itemId) ?? []), s]);
  return [...groups].map(([id, group]) => {
    const sum = (list: IconStack[]) => list.reduce((total, s) => total + (s.qty ?? 0), 0);
    const doubtful = group.some((s) => doubts.has(s.key));
    const total = !doubtful ? sum(group)
      : Math.max(...[...new Set(group.flatMap((s) => s.shots))].map((shot) => sum(group.filter((s) => s.shots.includes(shot)))));
    const name = byId.get(id)![1];
    if (group.every((s) => s.qty === null)) return { id, name };
    const atLeast = doubtful || unsure.has(id) || group.some((s) => s.atLeast || s.qty === null);
    return { id, name, qty: total, ...(atLeast ? { atLeast: true } : {}) };
  });
}
