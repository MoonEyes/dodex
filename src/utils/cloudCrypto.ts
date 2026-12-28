/** Chiffrement des sauvegardes Cloud : tout se passe sur le PC, le Code Sync n'est jamais envoyé. */
export interface CloudKeys {
  /** Identifiant de la sauvegarde dans le Cloud. Il ne permet pas de la déchiffrer. */
  syncKey: string;
  cipherKey: CryptoKey;
}

export interface SealedData {
  v: 3;
  iv: string;
  cipher: string;
}

export const MIN_SYNC_CODE = 12;
const ITERATIONS = 600_000;

const utf8 = (text: string) => new TextEncoder().encode(text);
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Le sel est fixe par projet Supabase : un autre PC doit retrouver les mêmes clés avec le seul Code Sync. */
export async function deriveCloudKeys(code: string, supabaseOrigin: string): Promise<CloudKeys> {
  const base = await crypto.subtle.importKey('raw', utf8(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: utf8(`dodex-cloud-v3:${supabaseOrigin}`), iterations: ITERATIONS },
      base,
      512
    )
  );
  return {
    syncKey: `v3:${hex(bits.slice(0, 32))}`,
    cipherKey: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}

/** Identifiant utilisé jusqu'à la 2.13, pour retrouver les anciennes sauvegardes en clair. */
export async function legacySyncKey(code: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(`dodex-v2:${code}`))));
}

export async function sealData(value: unknown, keys: CloudKeys): Promise<SealedData> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8(keys.syncKey) },
    keys.cipherKey,
    utf8(JSON.stringify(value))
  );
  return { v: 3, iv: toBase64(iv), cipher: toBase64(new Uint8Array(cipher)) };
}

export async function openData(sealed: SealedData, keys: CloudKeys): Promise<unknown> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(sealed.iv), additionalData: utf8(keys.syncKey) },
    keys.cipherKey,
    fromBase64(sealed.cipher)
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
