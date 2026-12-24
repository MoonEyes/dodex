import type { AppSettings } from '../types/dofus';

const own = (value: unknown, key: string): unknown =>
  value && typeof value === 'object' && Object.hasOwn(value, key) ? (value as Record<string, unknown>)[key] : undefined;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Clés par fournisseur à partir des réglages stockés, avec migration de l'ancienne clé unique. */
export function readApiKeys(stored: unknown): AppSettings['aiApiKeys'] {
  const current = own(stored, 'aiApiKeys');
  const keys = { gemini: text(own(current, 'gemini')), openai: text(own(current, 'openai')) };
  if (stored && typeof stored === 'object' && Object.hasOwn(stored, 'aiApiKeys')) return keys;

  const legacy = text(own(stored, 'aiApiKey'));
  const trimmed = legacy.trim();
  if (!trimmed) return keys;
  // Sans préfixe reconnu ni fournisseur cloud choisi, la clé est abandonnée : on ne devine pas le destinataire.
  const provider = trimmed.startsWith('sk-') ? 'openai' : trimmed.startsWith('AIza') ? 'gemini' : own(stored, 'aiProvider');
  if (provider === 'gemini' || provider === 'openai') keys[provider] = legacy;
  return keys;
}
