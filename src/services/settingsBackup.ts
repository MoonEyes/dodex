import type { AppSettings } from '../types/dofus';

/** Copie des réglages sans les clés API, pour tout ce qui entre ou sort d'une sauvegarde. */
export function withoutApiKey(settings: unknown): Partial<AppSettings> {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return {};
  const { aiApiKey, aiApiKeys, ...rest } = settings as Partial<AppSettings> & { aiApiKey?: unknown };
  return rest;
}
