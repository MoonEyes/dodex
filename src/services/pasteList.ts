import { createMatcher } from './captureImport';

export interface PastedEntry {
  name: string;
  qty: number;
}

export interface PastedMatch {
  found: { id: number; name: string; qty: number }[];
  unknown: string[];
}

const MAX_QTY = 1_000_000;

/** « 2x Nom », « Nom x2 », « Nom 2x », « Nom (x2) », « Nom,2 », « Nom : 2 » ou « Nom » seul. */
function readEntry(raw: string): PastedEntry | null {
  // Une virgule ou un point-virgule en fin de morceau (« Orge,3, ») ne fait pas partie du nom
  const text = raw.replace(/[\s,;]+$/, '').trim().replace(/^[-•*]\s*/, '').replace(/^\[(.+?)\]/, '$1').trim();
  if (!/\p{L}/u.test(text)) return null;
  const number = String.raw`(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)`;
  const before = new RegExp(`^${number}\\s*[x×]?\\s+(.+)$`, 'iu').exec(text) ?? new RegExp(`^${number}[x×]\\s*(.+)$`, 'iu').exec(text);
  const after = new RegExp(`^(.+?)(?:\\s*[,;:\\t]\\s*|\\s*\\(?\\s*[x×]\\s*)${number}\\s*\\)?$`, 'iu').exec(text)
    ?? new RegExp(`^(.+?)\\s+${number}\\s*[x×]$`, 'iu').exec(text);
  const [name, qty] = before ? [before[2], before[1]] : after ? [after[1], after[2]] : [text, '1'];
  return { name: name.trim(), qty: Math.min(MAX_QTY, Number(qty.replace(/\D/g, ''))) };
}

/** L'en-tête de la liste d'échange copiée depuis la page Ocre, qui n'est pas un nom. */
const TRADE_HEADER = /^\s*\[Éternelle Moisson\b.*?\]\s*(?:Cherche|Échange doublons)\s*\(\d+\)\s*:/u;

/** Une ligne par objet, ou une seule ligne séparée par des virgules ou des points-virgules. */
export function parsePastedList(text: string): PastedEntry[] {
  let parts = text.split(/\r?\n/).map((l) => l.replace(TRADE_HEADER, '')).filter((l) => l.trim());
  // « Nom,2 » sur une ligne reste un seul objet : la virgule ne sépare que si un nom la suit
  if (parts.length === 1) parts = parts[0].split(/[,;](?=\s*(?:\d+\s*[x×]?\s*)?[^\s\d(,;])/u);
  return parts.map(readEntry).filter((e): e is PastedEntry => e !== null);
}

/** Rapproche la liste des noms connus, en tolérant accents et petites fautes ; les doublons de lignes s'additionnent. */
export function matchPasted(entries: PastedEntry[], catalog: readonly (readonly [number, string, ...unknown[]])[]): PastedMatch {
  const match = createMatcher(catalog);
  const names = new Map(catalog.map(([id, name]) => [id, name]));
  const found = new Map<number, number>();
  const unknown: string[] = [];
  for (const { name, qty } of entries) {
    const id = match(name);
    if (id === null) unknown.push(name);
    else found.set(id, Math.min(MAX_QTY, (found.get(id) ?? 0) + qty));
  }
  return { found: [...found].map(([id, qty]) => ({ id, name: names.get(id)!, qty })), unknown };
}
