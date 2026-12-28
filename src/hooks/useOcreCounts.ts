import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { type OcreMonsterEntry, fetchOcreMonsters } from '../services/dofusdb';
import type { OcreCounts } from '../services/ocre';

type CountStorage = Pick<Storage, 'getItem' | 'setItem'>;
export type OcreSnapshot = { status: 'ok' | 'invalid' | 'unavailable'; counts: OcreCounts };
export type OcreWriteResult =
  | { ok: true; before: OcreCounts; after: OcreCounts }
  | { ok: false; message: string };
export type OcreCountsSetter = (change: (previous: OcreCounts) => OcreCounts) => OcreWriteResult;

export const ocreCountsKey = (profileId: string) => `dodex_ocre_counts_${profileId}`;
function validCounts(value: unknown): value is OcreCounts {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Object.entries(value).every(([id, count]) => {
    const n = Number(id);
    return Number.isSafeInteger(n) && n > 0 && String(n) === id
      && typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 && count <= 99;
  });
}
function storageLocal(): CountStorage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}
export function readOcreCounts(storage: CountStorage | null, key: string): OcreSnapshot {
  if (!storage) return { status: 'unavailable', counts: {} };
  let raw: string | null;
  try { raw = storage.getItem(key); } catch { return { status: 'unavailable', counts: {} }; }
  if (raw === null) return { status: 'ok', counts: {} };
  try {
    const parsed: unknown = JSON.parse(raw);
    return validCounts(parsed) ? { status: 'ok', counts: parsed } : { status: 'invalid', counts: {} };
  } catch {
    return { status: 'invalid', counts: {} };
  }
}

/** Le geste numérique porte sur une nouvelle lecture, pas sur l'instantané
 * affiché. localStorage ne permet pas de compare-and-swap entre fenêtres. */
export function applyOcreCounts(storage: CountStorage | null, key: string, change: (previous: OcreCounts) => OcreCounts): OcreWriteResult {
  const snapshot = readOcreCounts(storage, key);
  if (!storage || snapshot.status !== 'ok') return { ok: false, message: 'Quantités non vérifiées : modification non enregistrée.' };
  const before = snapshot.counts;
  let after: OcreCounts;
  try {
    // Une fonction de changement mutable ne doit pas modifier le reçu initial.
    const next = change({ ...before });
    if (!validCounts(next)) return { ok: false, message: 'Quantités invalides : modification non enregistrée.' };
    after = { ...next };
  } catch {
    return { ok: false, message: 'Modification non enregistrée.' };
  }
  if (Object.keys(before).length === Object.keys(after).length
      && Object.entries(before).every(([id, qty]) => Object.hasOwn(after, id) && after[Number(id)] === qty)) {
    return { ok: true, before, after };
  }
  try {
    storage.setItem(key, JSON.stringify(after));
    return { ok: true, before, after };
  } catch {
    return { ok: false, message: 'Modification non enregistrée : le stockage a refusé l’écriture.' };
  }
}

// Les instances de la même fenêtre partagent les notifications ; celles
// des autres fenêtres relisent sur storage. Le focus/horloge couvre une
// notification retardée, y compris les restaurations faites hors du hook.
const listeners = new Set<() => void>();
function notify() { for (const listener of listeners) listener(); }
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  window.addEventListener('focus', listener);
  document.addEventListener('visibilitychange', listener);
  const timer = setInterval(listener, 20000);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
    window.removeEventListener('focus', listener);
    document.removeEventListener('visibilitychange', listener);
    clearInterval(timer);
  };
}

/** Archimonstres et gardiens possédés par personnage, partagés entre la page Ocre et le HUD. */
export function useOcreCounts(profileId: string) {
  const key = ocreCountsKey(profileId);
  // Même A après A→B→A : nouvelle durée de vie, aucun rappel ancien ne peut
  // écrire pour ce personnage après le changement ou le démontage.
  const owner = useMemo(() => ({ key, active: false }), [key]);
  useLayoutEffect(() => {
    owner.active = true;
    return () => { owner.active = false; };
  }, [owner]);
  const serialized = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(readOcreCounts(storageLocal(), key)),
    () => JSON.stringify(readOcreCounts(null, key)),
  );
  const snapshot = useMemo(() => JSON.parse(serialized) as OcreSnapshot, [serialized]);
  const [failure, setFailure] = useState<{ owner: typeof owner; message: string } | null>(null);
  const setCounts: OcreCountsSetter = useCallback((change) => {
    if (!owner.active) return { ok: false, message: 'Le personnage a changé : modification non enregistrée.' };
    const result = applyOcreCounts(storageLocal(), owner.key, change);
    setFailure(result.ok ? null : { owner, message: result.message });
    notify();
    return result;
  }, [owner]);

  return { counts: snapshot.counts, status: snapshot.status, setCounts,
    error: failure?.owner === owner ? failure.message : null, relire: notify };
}

export function useOcreMonsters() {
  const [monsters, setMonsters] = useState<OcreMonsterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    fetchOcreMonsters()
      .then((list) => { if (mounted) setMonsters(list); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);
  return { monsters, loading };
}
