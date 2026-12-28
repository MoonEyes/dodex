import type { AppSettings, CharacterProfile } from '../types/dofus';

/** Toutes les clés que DODEX écrit dans le stockage local. */
const OWN_KEY = /^(dodex[_.-]|krosmoguide_)/;
/** Jamais dans un fichier : identifiants du Cloud, état de synchro du compte, et le cache Ocre qui se retélécharge. */
const SKIPPED = new Set(['dodex_cloud_config_v1', 'dodex_ocre_catalog_v1', 'dodex_account_sync_v1']);
const PROFILES_KEY = 'krosmoguide_profiles_v1';
const SETTINGS_KEY = 'krosmoguide_settings_v1';

export interface Backup {
  version: 2;
  exportedAt: string;
  profiles: CharacterProfile[];
  settings: Partial<AppSettings>;
  data: Record<string, string>;
}

const parse = <T,>(raw: string | null, fallback: T): T => {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** Réglages sans la clé d'API de l'Oracle : un fichier de sauvegarde se partage. */
const withoutSecrets = (settings: Partial<AppSettings>) => ({ ...settings, aiApiKey: '' });

export function collectData(): Record<string, string> {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !OWN_KEY.test(key) || SKIPPED.has(key)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) data[key] = value;
  }
  if (data[SETTINGS_KEY]) data[SETTINGS_KEY] = JSON.stringify(withoutSecrets(parse(data[SETTINGS_KEY], {})));
  return data;
}

/** Sauvegarde lue directement dans le stockage : elle marche même quand l'interface a planté. */
export function buildBackup(): Backup {
  const data = collectData();
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    profiles: parse<CharacterProfile[]>(data[PROFILES_KEY] ?? null, []),
    settings: parse<Partial<AppSettings>>(data[SETTINGS_KEY] ?? null, {}),
    data,
  };
}

export function downloadBackup() {
  const blob = new Blob([JSON.stringify(buildBackup(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dodex-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const validProfiles = (profiles: unknown): profiles is CharacterProfile[] =>
  Array.isArray(profiles) && profiles.length > 0 &&
  profiles.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.completedQuestIds));

/**
 * Réécrit les données d'une sauvegarde. Recharger la page juste après, sinon l'interface en cours
 * réécrit ses anciennes valeurs. La clé d'API actuelle est conservée.
 * `exact` retire aussi les données absentes de la sauvegarde, pour revenir à un état précis.
 */
export function restoreData(data: Record<string, unknown>, exact = false) {
  const apiKey = parse<Partial<AppSettings>>(localStorage.getItem(SETTINGS_KEY), {}).aiApiKey || '';
  if (exact) {
    for (const key of Object.keys(collectData())) if (!(key in data)) localStorage.removeItem(key);
  }
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string' || !OWN_KEY.test(key) || SKIPPED.has(key)) continue;
    localStorage.setItem(key, key === SETTINGS_KEY ? JSON.stringify({ ...parse(value, {}), aiApiKey: apiKey }) : value);
  }
}
