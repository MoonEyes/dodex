import type { AppSettings } from '../types/dofus';

/** Copie des réglages sans la clé API, pour tout ce qui entre ou sort d'une sauvegarde. */
export function withoutApiKey(settings: unknown): Partial<AppSettings> {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return {};
  const { aiApiKey, ...rest } = settings as Partial<AppSettings>;
  return rest;
}
