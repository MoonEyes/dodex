import type { AccountSave } from '../types/dofus';
import { collectData, restoreData, validProfiles } from '../utils/backup';

/** Synchro du compte Discord : une sauvegarde par joueur, avec contrôle de version. */
const STATE_KEY = 'dodex_account_sync_v1';
const PROFILES_KEY = 'krosmoguide_profiles_v1';
/** Réglages propres à un PC (écran, puissance, son) : ils ne suivent pas le compte. */
const DEVICE_KEYS = [
  'dodex-lite',
  'dodex_ui_density',
  'dodex_sidebar_collapsed',
  'dodex_hud_size_preset',
  'dodex_hud_fade',
  'dodex_respect_os_motion',
  'dodex_sfx_enabled',
];
/** Bureau d'un personnage : favoris et historique, plus `.tabs` et `.current` pour la page ouverte. */
const DESK_KEY = 'dodex.desk.1.';
/** Guide ouvert et façon de l'afficher, réécrits à chaque lancement. */
const GUIDE_VIEW_KEY = /^dodex_guide_(focus|provider|view_mode)/;
const isDevice = (key: string) =>
  DEVICE_KEYS.includes(key) || GUIDE_VIEW_KEY.test(key) || (key.startsWith(DESK_KEY) && /\.(tabs|current)$/.test(key));

/** Dernier état commun entre ce PC et le compte. */
interface SyncState {
  userId: string;
  revision: string;
  hash: string;
  at: number;
}

export type SyncResult =
  | { kind: 'synced'; at: number }
  /** Le compte a avancé et ce PC n'a rien de nouveau : on peut prendre sa version sans rien perdre. */
  | { kind: 'newer'; save: AccountSave }
  /** Les deux ont changé : seul le joueur peut choisir. */
  | { kind: 'conflict'; save: AccountSave }
  | { kind: 'error'; code: string; message: string };

function loadState(userId: string): SyncState | null {
  try {
    const state = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
    return state?.userId === userId ? state : null;
  } catch {
    return null;
  }
}

const saveState = (state: SyncState) => localStorage.setItem(STATE_KEY, JSON.stringify(state));

/** À appeler quand les données viennent d'ailleurs : la prochaine synchro demandera quoi garder. */
export const forgetAccountSync = () => localStorage.removeItem(STATE_KEY);

function readDesk(raw: string | undefined): { favorites: unknown[]; history: unknown[] } {
  try {
    const { favorites, history } = JSON.parse(raw || '{}');
    return { favorites: Array.isArray(favorites) ? favorites : [], history: Array.isArray(history) ? history : [] };
  } catch {
    return { favorites: [], history: [] };
  }
}

/** Ce qui suit le compte. La navigation reste sur le PC : sinon, ouvrir une page suffirait à créer un conflit. */
function shared(all: Record<string, string>): Record<string, string> {
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(all)) {
    if (isDevice(key)) continue;
    if (!key.startsWith(DESK_KEY)) data[key] = value;
    else if (readDesk(value).favorites.length) data[key] = JSON.stringify({ favorites: readDesk(value).favorites });
  }
  return data;
}

const snapshot = () => shared(collectData());

async function hashOf(data: Record<string, string>): Promise<string> {
  const text = JSON.stringify(Object.entries(data).sort(([a], [b]) => (a < b ? -1 : 1)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

const bridge = () => {
  const api = window.krosmoAPI?.account;
  if (!api) throw new Error('Compte indisponible');
  return api;
};

async function push(userId: string, expected: string | null, data = snapshot()): Promise<SyncResult | null> {
  const hash = await hashOf(data);
  const res = await bridge().store({ data: { version: 1, data }, expected });
  if (!res.ok) return { kind: 'error', code: res.code, message: res.error };
  if (!res.data.ok) return null;
  const at = Date.now();
  saveState({ userId, revision: res.data.revision, hash, at });
  return { kind: 'synced', at };
}

/**
 * `fresh` : ce PC n'a pas encore de personnage, il n'a donc rien à perdre.
 * `checkRemote` : regarder le compte même si rien n'a changé ici.
 */
export async function syncAccount(userId: string, { fresh = false, checkRemote = true } = {}): Promise<SyncResult> {
  const data = snapshot();
  const hash = await hashOf(data);
  const state = loadState(userId);
  const changed = !state || state.hash !== hash;
  if (state && !changed && !checkRemote) return { kind: 'synced', at: state.at };

  const res = await bridge().load(state?.revision ?? null);
  if (!res.ok) return { kind: 'error', code: res.code, message: res.error };
  const save = res.data;

  if (save && save.revision !== state?.revision) {
    const remote = save.data?.data;
    if (!remote || !validProfiles(readProfiles(remote))) {
      return { kind: 'error', code: 'failed', message: 'La sauvegarde du compte est illisible. Mets DODEX à jour, puis réessaie.' };
    }
    if ((await hashOf(shared(remote))) === hash) {
      const at = Date.now();
      saveState({ userId, revision: save.revision, hash, at });
      return { kind: 'synced', at };
    }
    return { kind: fresh || !changed ? 'newer' : 'conflict', save };
  }
  // Un PC neuf n'envoie pas son personnage provisoire.
  if (!changed || (fresh && !save)) return { kind: 'synced', at: state?.at ?? 0 };
  // Refusé : un autre PC a écrit entre la lecture et l'envoi. On relit le compte.
  return (await push(userId, save?.revision ?? null, data)) ?? syncAccount(userId, { fresh });
}

function readProfiles(data: Record<string, string>): unknown {
  try {
    return JSON.parse(data[PROFILES_KEY]);
  } catch {
    return null;
  }
}

/** Le joueur garde les données de ce PC : elles remplacent la version du compte qu'il a vue, et elle seule. */
export async function keepThisPc(userId: string, save: AccountSave): Promise<SyncResult> {
  return (await push(userId, save.revision)) ?? syncAccount(userId);
}

/** Prépare le remplacement des données de ce PC par celles du compte (à passer à `replaceData`). */
export async function prepareAccountRestore(userId: string, save: AccountSave): Promise<() => void> {
  const remote = shared(save.data!.data);
  const hash = await hashOf(remote);
  return () => {
    const data = { ...remote };
    const local = collectData();
    for (const [key, value] of Object.entries(local)) {
      if (isDevice(key)) data[key] = value;
      else if (key.startsWith(DESK_KEY)) {
        data[key] = JSON.stringify({ favorites: readDesk(data[key]).favorites, history: readDesk(value).history });
      }
    }
    restoreData(data, true);
    saveState({ userId, revision: save.revision, hash, at: Date.now() });
  };
}
