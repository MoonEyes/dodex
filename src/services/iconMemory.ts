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
  /** Une pile au moins n'a pas pu être lue : `qty` est un minimum. */
  atLeast?: boolean;
  /** Nombre de piles vues ensemble. */
  piles: number;
  itemId: number | null;
  /** Quantité saisie par le joueur : les lectures suivantes ne la changent plus. */
  edited?: boolean;
  /** Retirée par le joueur : gardée pour ne pas réapparaître à la lecture suivante. */
  removed?: boolean;
}

export const ICON_MEMORY_KEY = 'dodex_icon_prints_v1';
const PRINT_SIZE = 400;
const MAX_ICONS = 1500;
// Réglés sur une vraie capture à quatre tailles : même icône ≤ 16, icônes différentes ≥ 35
const SAME = 26;
const CLEAR = 8;

/** Écart moyen par bloc, sans les 15 % de blocs les plus différents : la quantité affichée ne compte pas. */
export function distance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || !a.length) return Infinity;
  const blocks: number[] = [];
  for (let i = 0; i < a.length; i += 4) {
    let d = 0;
    for (let c = 0; c < 4; c += 1) d += Math.abs(a[i + c] - b[i + c]);
    blocks.push(d);
  }
  const kept = blocks.sort((x, y) => x - y).slice(0, Math.floor(blocks.length * 0.85));
  return kept.reduce((x, y) => x + y, 0) / kept.length;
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

/** La dernière réponse du joueur remplace celle déjà donnée pour la même icône. */
export function learnIcons(memory: IconMemory, stacks: IconStack[]): IconMemory {
  const named = stacks.filter((s) => s.itemId !== null && !s.removed);
  const kept = memory.filter(([, print]) => {
    const old = decode(print);
    return !named.some((s) => distance(s.print, old) <= SAME);
  });
  return [...kept, ...named.map((s): IconMemory[number] => [s.itemId!, encode(s.print)])].slice(-MAX_ICONS);
}

/** Objet reconnu, ou `null` si aucune icône apprise n'est assez proche ou si deux se ressemblent trop. */
export function createRecognizer(memory: IconMemory): (print: number[]) => number | null {
  const known = memory.map(([id, print]) => ({ id, print: decode(print) }));
  return (print) => {
    const near = known.map(({ id, print: p }) => ({ id, d: distance(print, p) })).sort((a, b) => a.d - b.d);
    const best = near[0];
    if (!best || best.d > SAME) return null;
    const rival = near.find((n) => n.id !== best.id);
    return rival && rival.d - best.d < CLEAR ? null : best.id;
  };
}

type Count = { qty: number | null; atLeast?: boolean; piles: number };
/** Le total n'est exact que si la lecture montrant le plus de piles les a toutes lues. */
function bestOf(old: Count, now: Count): Count {
  const qty = old.qty === null && now.qty === null ? null : Math.max(old.qty ?? 0, now.qty ?? 0);
  const piles = Math.max(old.piles, now.piles);
  const exact = [old, now].some((c) => c.qty !== null && c.qty === qty && !c.atLeast && c.piles === piles);
  return { qty, piles, atLeast: qty !== null && !exact };
}

/** Ajoute les cases d'une capture à celles déjà vues : les piles d'une même icône s'additionnent, le défilement ne compte pas double. */
export function addSlots(stacks: IconStack[], slots: CaptureSlot[], recognize: (print: number[]) => number | null): IconStack[] {
  const seen: { print: number[]; icon: string; qty: number | null; atLeast?: boolean; piles: number }[] = [];
  for (const slot of slots) {
    const same = seen.find((s) => distance(s.print, slot.print) <= SAME);
    if (!same) {
      seen.push({ print: slot.print, icon: slot.icon, qty: slot.qty, piles: 1 });
      continue;
    }
    // 10 et une pile illisible : au moins 10
    if (same.qty === null || slot.qty === null) same.atLeast = true;
    if (same.qty !== null || slot.qty !== null) same.qty = (same.qty ?? 0) + (slot.qty ?? 0);
    same.piles += 1;
  }
  const next = [...stacks];
  for (const s of seen) {
    const i = next.findIndex((o) => distance(o.print, s.print) <= SAME);
    if (i < 0) next.push({ ...s, key: next.reduce((max, o) => Math.max(max, o.key), 0) + 1, itemId: recognize(s.print) });
    else if (!next[i].edited) next[i] = { ...next[i], ...bestOf(next[i], s) };
  }
  return next;
}

/** Objets nommés dont la quantité est connue ou saisie ; deux icônes du même objet s'additionnent. */
export function stacksToItems(stacks: IconStack[], catalog: Pick<CaptureCatalog, 'items'>): OwnedItem[] {
  const byId = new Map(catalog.items.map((i) => [i[0], i]));
  const items = new Map<number, OwnedItem>();
  for (const { itemId, qty, atLeast, removed } of stacks) {
    const item = itemId === null || removed ? undefined : byId.get(itemId);
    if (!item) continue;
    const old = items.get(item[0]);
    const total = qty === null && old?.qty === undefined ? undefined : (old?.qty ?? 0) + (qty ?? 0);
    items.set(item[0], {
      id: item[0],
      name: item[1],
      ...(total === undefined ? {} : { qty: total }),
      ...(total !== undefined && (atLeast || qty === null || old?.atLeast || (old && old.qty === undefined)) ? { atLeast: true } : {}),
    });
  }
  return [...items.values()];
}
