import type { AppSettings } from '../types/dofus';

/** Copie des réglages sans les clés API, pour tout ce qui entre ou sort d'une sauvegarde. */
export function withoutApiKey(settings: unknown): Partial<AppSettings> {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return {};
  const { aiApiKey, aiApiKeys, ...rest } = settings as Partial<AppSettings> & { aiApiKey?: unknown };
  return rest;
}

/** Où vont les questions posées à l'Oracle : seul le joueur le choisit, dans les réglages de ce PC. */
export function withoutOracleTarget(settings: Partial<AppSettings>): Partial<AppSettings> {
  const { aiProvider, aiModel, ollamaUrl, ...rest } = settings;
  return rest;
}
