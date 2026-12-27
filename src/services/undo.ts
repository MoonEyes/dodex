/**
 * « Annuler » : la trace des gros gestes, gardée par personnage pour survivre aux changements de page.
 * Annuler ne remet que ce qui est resté tel que le geste l'a laissé, champ par champ : une retouche faite après est gardée.
 * Une trace abîmée ne sert jamais, même en partie.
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
/** Gestes dont la trace n'a pas pu être mise à jour : ce qui reste sur le disque ne doit plus servir. */
const dead = new Set<string>();
/** « personnage/genre » dont le joueur doit apprendre qu'« Annuler » n'est plus proposé. */
const lost = new Set<string>();
const lostKey = (profileId: string, kind: UndoKind) => `${profileId}/${kind}`;
const notify = () => { for (const listener of listeners) listener(); };

export function subscribeUndo(listener: () => void): () => void {
  const onStorage = () => listener();
  listeners.add(listener);
  globalThis.window?.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    globalThis.window?.removeEventListener('storage', onStorage);
  };
}

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown) => typeof v === 'string';
const isId = (v: unknown) => Number.isSafeInteger(v) && (v as number) > 0;
const isQty = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
/** Même limite que le suivi Ocre. */
const isCount = (v: unknown) => isQty(v) && (v as number) <= 99;
const isName = (v: unknown) => typeof v === 'string' && v !== '';

const isItem = (v: unknown, id: unknown) =>
  v === null || (isObject(v) && v.id === id && isText(v.name)
    && (v.qty === undefined || isQty(v.qty))
    && (v.atLeast === undefined || typeof v.atLeast === 'boolean')
    && (v.iconUrl === undefined || isText(v.iconUrl)));

/** Des triplets [identifiant, avant, après] bien formés, un seul par identifiant. */
const isChanges = (v: unknown, ok: (id: unknown, before: unknown, after: unknown) => boolean) =>
  Array.isArray(v) && v.length > 0
  && v.every((c) => Array.isArray(c) && c.length === 3 && isId(c[0]) && ok(c[0], c[1], c[2]))
  && new Set(v.map((c) => c[0])).size === v.length;

const isGoal = (v: unknown) =>
  isObject(v) && isName(v.id) && isText(v.title) && isText(v.category) && Array.isArray(v.steps)
  && v.steps.every((s) => isObject(s) && isName(s.id) && isText(s.text) && typeof s.done === 'boolean');

/** Une entrée se prend en entier ou pas du tout. */
function isEntry(v: unknown): v is UndoEntry {
  if (!isObject(v) || !isName(v.id) || !isText(v.label)) return false;
  switch (v.kind) {
    case 'ocre': return isChanges(v.changes, (_, before, after) => isCount(before) && isCount(after));
    case 'items': return isChanges(v.changes, (id, before, after) => isItem(before, id) && isItem(after, id) && (before !== null || after !== null));
    case 'goal': return isQty(v.index) && isGoal(v.goal);
    case 'quests': return Array.isArray(v.questIds) && v.questIds.length > 0 && v.questIds.every(isId);
    default: return false;
  }
}

export function parseUndo(raw: string | null): UndoEntry[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(list) ? list.filter(isEntry).filter((e) => !dead.has(e.id)) : [];
  } catch {
    return [];
  }
}

/** Les gestes annulables d'un personnage, du plus ancien au plus récent. */
export function readUndo(profileId: string, kind: UndoKind): UndoEntry[] {
  return parseUndo(localStorage.getItem(undoKey(profileId))).filter((e) => e.kind === kind);
}

/** Faux quand le stockage refuse : l'ancienne trace est alors restée sur le disque. */
function write(profileId: string, list: UndoEntry[]): boolean {
  try {
    if (list.length) localStorage.setItem(undoKey(profileId), JSON.stringify(list));
    else localStorage.removeItem(undoKey(profileId));
    return true;
  } catch {
    return false;
  }
}

const stored = (profileId: string) => parseUndo(localStorage.getItem(undoKey(profileId)));

export function pushUndo(profileId: string, data: UndoData & { label: string }): void {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const list = stored(profileId);
  if (write(profileId, [...list, { ...data, id }].slice(-MAX_ENTRIES))) {
    fresh = id;
    lost.delete(lostKey(profileId, data.kind));
  } else {
    // Le geste reste fait, sans « Annuler ». Un geste plus ancien du même genre passerait pour le sien.
    for (const e of list) if (e.kind === data.kind) dead.add(e.id);
    lost.add(lostKey(profileId, data.kind));
  }
  notify();
}

/** Annulé ou fermé par le joueur : le geste ne revient pas, même si le stockage refuse de l'oublier. */
export function dropUndo(profileId: string, id: string): void {
  if (!write(profileId, stored(profileId).filter((e) => e.id !== id))) dead.add(id);
  notify();
}

/** Quêtes cochées ou décochées depuis le geste : « Annuler » ne doit plus y toucher. */
export function forgetQuests(profileId: string, questIds: number[]): void {
  const changed = new Set(questIds);
  const list = stored(profileId);
  const hit = list.filter((e) => e.kind === 'quests' && e.questIds.some((id) => changed.has(id)));
  if (!hit.length) return;
  const next = list.flatMap((e): UndoEntry[] => {
    if (e.kind !== 'quests') return [e];
    const kept = e.questIds.filter((id) => !changed.has(id));
    return kept.length ? [{ ...e, questIds: kept }] : [];
  });
  if (!write(profileId, next)) {
    for (const e of hit) dead.add(e.id);
    lost.add(lostKey(profileId, 'quests'));
  }
  notify();
}

/** Ce que la barre affiche. Il change aussi quand le disque, lui, n'a pas pu changer. */
export function undoView(profileId: string, kind: UndoKind): string {
  return JSON.stringify({ entry: readUndo(profileId, kind).pop() ?? null, lost: lost.has(lostKey(profileId, kind)) });
}

export function dismissLost(profileId: string, kind: UndoKind): void {
  lost.delete(lostKey(profileId, kind));
  notify();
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
  lost.clear();
  notify();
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

/** La quantité et son « au moins » ne se séparent pas. */
const sameQty = (a: OwnedItem, b: OwnedItem) => a.qty === b.qty && !a.atLeast === !b.atLeast;
const sameItem = (a: OwnedItem | null, b: OwnedItem | null) => (a && b ? sameQty(a, b) : !a && !b);

export function itemChanges(before: OwnedItem[], after: OwnedItem[]): ItemChange[] {
  const old = new Map(before.map((i) => [i.id, i]));
  const next = new Map(after.map((i) => [i.id, i]));
  return [...new Set([...old.keys(), ...next.keys()])]
    .map((id): ItemChange => [id, old.get(id) ?? null, next.get(id) ?? null])
    .filter(([, a, b]) => !sameItem(a, b));
}

const fieldsOf = (...items: OwnedItem[]) =>
  [...new Set(items.flatMap((i) => Object.keys(i)))].filter((k) => k !== 'qty' && k !== 'atLeast') as (keyof OwnedItem)[];
const untouched = (now: OwnedItem, after: OwnedItem) => sameQty(now, after) && fieldsOf(now, after).every((k) => now[k] === after[k]);

/** Fusion à trois versions : un champ encore tel que le geste l'a laissé reprend sa valeur d'avant, les autres restent. */
function mergeItem(before: OwnedItem, after: OwnedItem, now: OwnedItem): OwnedItem {
  const merged: Record<string, unknown> = { ...now };
  const restore = (k: keyof OwnedItem) => {
    if (before[k] === undefined) delete merged[k];
    else merged[k] = before[k];
  };
  for (const k of fieldsOf(before, after, now)) if (now[k] === after[k]) restore(k);
  if (sameQty(now, after)) {
    restore('qty');
    restore('atLeast');
  }
  return merged as unknown as OwnedItem;
}

export function revertItems(current: OwnedItem[], changes: ItemChange[]): OwnedItem[] {
  const next = new Map(current.map((i) => [i.id, i]));
  for (const [id, before, after] of changes) {
    const now = next.get(id);
    if (!after) {
      // Retiré par le geste : il revient, sauf si le joueur l'a remis entre-temps
      if (before && !now) next.set(id, before);
    } else if (now) {
      // Retiré depuis par le joueur : il le reste
      if (before) next.set(id, mergeItem(before, after, now));
      else if (untouched(now, after)) next.delete(id);
    }
  }
  return [...next.values()];
}

export function revertGoal(goals: PersonalGoal[], goal: PersonalGoal, index: number): PersonalGoal[] {
  if (goals.some((g) => g.id === goal.id)) return goals;
  return [...goals.slice(0, index), goal, ...goals.slice(index)];
}
