import { useSyncExternalStore } from 'react';

/** Le jour des quotidiennes est UTC, comme dans les clés déjà créées. */
export const DAILY_TASKS = [
  { id: 'almanax', title: 'Offrande Almanax (Dolmanax)', zone: 'Sanctuaire', reward: 'XP + Kamas + Almaton', x: -4, y: -24 },
  { id: 'chasse', title: 'Chasse au Trésor (Malle)', zone: 'Amakna', reward: 'Roses des Sables', x: -25, y: -36 },
  { id: 'frigost', title: 'Quêtes Journalières Frigost', zone: 'Bourgade', reward: 'Kamaglaces + XP', x: -78, y: -41 },
  { id: 'pandala', title: 'Rituels Quotidiens Pandala', zone: 'Pandala', reward: 'Galets + Ressources', x: 20, y: -29 },
  { id: 'sufokia', title: 'Mission Abysses de Sufokia', zone: 'Sufokia', reward: 'Kamas + XP', x: 13, y: 26 },
  { id: 'koli', title: 'Victoire Kolizéum du Jour', zone: 'Kolizéum', reward: 'Kolizétons', x: -13, y: -29 },
] as const;
export type DailyId = typeof DAILY_TASKS[number]['id'];
const IDS = new Set<string>(DAILY_TASKS.map((task) => task.id));
const isDailyId = (id: unknown): id is DailyId => typeof id === 'string' && IDS.has(id);
type DailyStorage = Pick<Storage, 'getItem' | 'setItem'>;

export type DailySnapshot = {
  key: string;
  status: 'ok' | 'invalid' | 'unavailable';
  doneIds: DailyId[];
  /** Seulement pour vérifier une réinitialisation explicite, jamais affiché. */
  raw: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const dailyKey = (profileId: string, now: number) =>
  `dodex_dailies_${profileId}_${new Date(now).toISOString().slice(0, 10)}`;

/** Une valeur invalide est distincte d'un suivi vide : ne pas inventer zéro. */
export function readDailies(storage: DailyStorage | null, key: string): DailySnapshot {
  if (!storage) return { key, status: 'unavailable', doneIds: [], raw: null };
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { key, status: 'unavailable', doneIds: [], raw: null };
  }
  if (raw === null) return { key, status: 'ok', doneIds: [], raw };
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || !value.every(isDailyId) || new Set(value).size !== value.length) {
      return { key, status: 'invalid', doneIds: [], raw };
    }
    return { key, status: 'ok', doneIds: value, raw };
  } catch {
    return { key, status: 'invalid', doneIds: [], raw };
  }
}

function getStorage(): DailyStorage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

type Action =
  | { kind: 'toggle'; id: DailyId; checked: boolean }
  | { kind: 'reset'; observed: DailySnapshot };
export type DailyResult = { key: string; ok: boolean; message?: string };

/** Un geste explicite réalise une lecture fraîche, puis seulement son changement.
 * localStorage n'offre pas de compare-and-swap atomique entre fenêtres. */
export function applyDailies(storage: DailyStorage | null, profileId: string, now: number, action: Action): DailyResult {
  const key = dailyKey(profileId, now);
  const current = readDailies(storage, key);
  const fail = (message: string): DailyResult => ({ key, ok: false, message });
  if (!storage || current.status === 'unavailable') return fail('Stockage indisponible : modification non enregistrée.');
  let next: DailyId[];
  if (action.kind === 'reset') {
    // Ne jamais réinitialiser un autre jour ou profil, ni effacer une valeur
    // corrompue différente de celle explicitement présentée au joueur.
    if (action.observed.key !== key) return fail('Le suivi a changé : vérifiez les quotidiennes du jour.');
    if (action.observed.status === 'invalid') {
      if (current.status !== 'invalid' || current.raw !== action.observed.raw) {
        return fail('Le suivi a changé : relisez les quotidiennes avant de réinitialiser.');
      }
      next = [];
    } else {
      if (action.observed.status !== 'ok' || current.status !== 'ok') {
        return fail('Suivi invalide : une réinitialisation explicite est nécessaire.');
      }
      // Les cases encore cochées que le joueur a vues sont effacées ; ne pas
      // retirer une case ajoutée ailleurs depuis l'affichage.
      const observed = new Set(action.observed.doneIds);
      next = current.doneIds.filter((id) => !observed.has(id));
    }
  } else {
    if (current.status !== 'ok') return fail('Suivi invalide : une réinitialisation explicite est nécessaire.');
    if (!isDailyId(action.id)) return fail('Quotidienne inconnue.');
    const ids = new Set(current.doneIds);
    if (action.checked) ids.add(action.id);
    else ids.delete(action.id);
    next = [...ids];
  }
  if (current.status === 'ok' && next.length === current.doneIds.length
      && next.every((id) => current.doneIds.includes(id))) return { key, ok: true };
  try {
    storage.setItem(key, JSON.stringify(next));
    return { key, ok: true };
  } catch {
    return fail('Modification non enregistrée : le stockage a refusé l’écriture.');
  }
}

// Les deux vues partagent la notification des gestes effectués dans la même
// fenêtre. Les autres fenêtres utilisent storage ; l'horloge actualise le jour.
const listeners = new Set<() => void>();
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  let midnight: ReturnType<typeof setTimeout>;
  const refresh = () => listener();
  function scheduleMidnight() {
    clearTimeout(midnight);
    const now = Date.now();
    const remaining = DAY_MS - (now % DAY_MS);
    midnight = setTimeout(() => { refresh(); scheduleMidnight(); }, Math.max(1, remaining));
  }
  const clock = setInterval(refresh, 20000);
  scheduleMidnight();
  window.addEventListener('storage', refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    listeners.delete(listener);
    clearInterval(clock);
    clearTimeout(midnight);
    window.removeEventListener('storage', refresh);
    window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', refresh);
  };
}
export function updateDailies(profileId: string, action: Action): DailyResult {
  const result = applyDailies(getStorage(), profileId, Date.now(), action);
  for (const listener of listeners) listener();
  return result;
}

export function useDailies(profileId: string): DailySnapshot {
  // Un instantané stable pour useSyncExternalStore, sans écrire pendant le rendu.
  const snapshot = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(readDailies(getStorage(), dailyKey(profileId, Date.now()))),
    () => JSON.stringify(readDailies(null, dailyKey(profileId, Date.now()))),
  );
  return JSON.parse(snapshot) as DailySnapshot;
}
