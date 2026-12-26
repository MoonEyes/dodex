/**
 * « Annuler » : la trace des gros gestes, gardée par personnage pour survivre aux changements de page.
 * Annuler ne remet que ce qui est resté tel que le geste l'a laissé : une retouche faite après est gardée.
 */
import type { OwnedItem, PersonalGoal } from '../types/dofus';
import type { OcreCounts } from './ocre';

export type CountChange = [id: number, before: number, after: number];
export type ItemChange = [id: number, before: OwnedItem | null, after: OwnedItem | null];

export type UndoData =
  | { kind: 'ocre'; changes: CountChange[] }
  | { kind: 'items'; changes: ItemChange[] }
  | { kind: 'goal'; goal: PersonalGoal; index: number }
  | { kind: 'quests'; questIds: number[] };
export type UndoKind = UndoData['kind'];
export type UndoEntry = UndoData & { id: string; label: string };

/** Au-delà, les gestes les plus anciens ne s'annulent plus. */
const MAX_ENTRIES = 10;
const PREFIX = 'dodex_undo_';
export const undoKey = (profileId: string) => `${PREFIX}${profileId}`;

const listeners = new Set<() => void>();
let fresh: string | null = null;

export function subscribeUndo(listener: () => void): () => void {
  const onStorage = () => listener();
  listeners.add(listener);
  globalThis.window?.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    globalThis.window?.removeEventListener('storage', onStorage);
  };
}

function isEntry(v: unknown): v is UndoEntry {
  const e = v as Record<string, any>;
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || typeof e.label !== 'string') return false;
  if (e.kind === 'goal') return Number.isInteger(e.index) && typeof e.goal?.id === 'string' && Array.isArray(e.goal.steps);
  if (e.kind === 'quests') return Array.isArray(e.questIds) && e.questIds.every(Number.isSafeInteger);
  return (e.kind === 'ocre' || e.kind === 'items') && Array.isArray(e.changes) && e.changes.every(Array.isArray);
}

export function parseUndo(raw: string | null): UndoEntry[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(list) ? list.filter(isEntry) : [];
  } catch {
    return [];
  }
}

/** Les gestes annulables d'un personnage, du plus ancien au plus récent. */
export function readUndo(profileId: string, kind: UndoKind): UndoEntry[] {
  return parseUndo(localStorage.getItem(undoKey(profileId))).filter((e) => e.kind === kind);
}

function write(profileId: string, list: UndoEntry[]): void {
  try {
    if (list.length) localStorage.setItem(undoKey(profileId), JSON.stringify(list));
    else localStorage.removeItem(undoKey(profileId));
  } catch {
    // Stockage plein : le geste reste fait, sans « Annuler »
  }
  for (const listener of listeners) listener();
}

export function pushUndo(profileId: string, data: UndoData & { label: string }): void {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  fresh = id;
  write(profileId, [...parseUndo(localStorage.getItem(undoKey(profileId))), { ...data, id }].slice(-MAX_ENTRIES));
}

export function dropUndo(profileId: string, id: string): void {
  write(profileId, parseUndo(localStorage.getItem(undoKey(profileId))).filter((e) => e.id !== id));
}

/** Quête cochée ou décochée à la main : « Annuler » ne doit plus y toucher. */
export function forgetQuest(profileId: string, questId: number): void {
  const list = parseUndo(localStorage.getItem(undoKey(profileId)));
  if (!list.some((e) => e.kind === 'quests' && e.questIds.includes(questId))) return;
  write(profileId, list.flatMap((e): UndoEntry[] => {
    if (e.kind !== 'quests') return [e];
    const questIds = e.questIds.filter((id) => id !== questId);
    return questIds.length ? [{ ...e, questIds }] : [];
  }));
}

/** Vrai une seule fois, pour le geste qui vient d'être fait : son « Annuler » reçoit alors le focus. */
export function takeFresh(id: string): boolean {
  if (fresh !== id) return false;
  fresh = null;
  return true;
}

/** Après une restauration, les traces parlent de données remplacées. */
export function clearAllUndo(): void {
  const names = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
  for (const name of names) if (name.startsWith(PREFIX)) localStorage.removeItem(name);
  for (const listener of listeners) listener();
}

export function countChanges(before: OcreCounts, after: OcreCounts): CountChange[] {
  const ids = new Set([...Object.keys(before), ...Object.keys(after)].map(Number));
  return [...ids].filter((id) => (before[id] ?? 0) !== (after[id] ?? 0)).map((id) => [id, before[id] ?? 0, after[id] ?? 0]);
}

export function revertCounts(current: OcreCounts, changes: CountChange[]): OcreCounts {
  const next = { ...current };
  for (const [id, before, after] of changes) {
    if ((current[id] ?? 0) !== after) continue;
    if (before) next[id] = before;
    else delete next[id];
  }
  return next;
}

const sameItem = (a: OwnedItem | null, b: OwnedItem | null) => (a && b ? a.qty === b.qty && !a.atLeast === !b.atLeast : !a && !b);

export function itemChanges(before: OwnedItem[], after: OwnedItem[]): ItemChange[] {
  const old = new Map(before.map((i) => [i.id, i]));
  const next = new Map(after.map((i) => [i.id, i]));
  return [...new Set([...old.keys(), ...next.keys()])]
    .map((id): ItemChange => [id, old.get(id) ?? null, next.get(id) ?? null])
    .filter(([, a, b]) => !sameItem(a, b));
}

export function revertItems(current: OwnedItem[], changes: ItemChange[]): OwnedItem[] {
  const next = new Map(current.map((i) => [i.id, i]));
  for (const [id, before, after] of changes) {
    if (!sameItem(next.get(id) ?? null, after)) continue;
    if (before) next.set(id, before);
    else next.delete(id);
  }
  return [...next.values()];
}

export function revertGoal(goals: PersonalGoal[], goal: PersonalGoal, index: number): PersonalGoal[] {
  if (goals.some((g) => g.id === goal.id)) return goals;
  return [...goals.slice(0, index), goal, ...goals.slice(index)];
}
