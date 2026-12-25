// Registre des envois et des pauses, conservé au redémarrage. Ne contient ni clé ni message.
export interface LedgerStore {
  load(): string | null; // null : premier lancement
  save(data: string): void;
}

export interface Debit {
  checkedAt: number; // date et quota du relevé débité
  remaining: number;
  sentAt: number; // dernier envoi : un autre relevé doit lui être postérieur
  calls: number;
}

export interface Book {
  debits: Map<string, Debit>; // une ligne par compte et une par destination
  cooldowns: Map<string, number>;
}

// Bien plus long que la validité d'un relevé : un petit recul d'horloge ne doit pas rouvrir un quota purgé
export const LEDGER_RETENTION_MS = 24 * 60 * 60 * 1000;

export function isTime(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 8.64e15;
}

function parse(raw: string): Book | null {
  const data = JSON.parse(raw);
  if (data?.v !== 3 || Object.keys(data).length !== 3 || !Array.isArray(data.debits) || !Array.isArray(data.cooldowns)) return null;
  const book: Book = { debits: new Map(), cooldowns: new Map() };
  for (const row of data.debits) {
    const [key, checkedAt, remaining, sentAt, calls] = row;
    if (row.length !== 5) return null;
    if (typeof key !== 'string' || book.debits.has(key)) return null;
    if (!isTime(checkedAt) || !isTime(sentAt) || sentAt < checkedAt) return null;
    if (!Number.isSafeInteger(remaining) || !Number.isSafeInteger(calls) || calls < 1 || calls > remaining) return null;
    book.debits.set(key, { checkedAt, remaining, sentAt, calls });
  }
  for (const row of data.cooldowns) {
    const [providerId, until] = row;
    if (row.length !== 2) return null;
    if (typeof providerId !== 'string' || book.cooldowns.has(providerId) || !isTime(until)) return null;
    book.cooldowns.set(providerId, until);
  }
  return book;
}

// null : illisible ou corrompu, à ne jamais confondre avec un registre vide
export function readBook(store: LedgerStore): Book | null {
  try {
    const raw = store.load();
    return raw === null ? { debits: new Map(), cooldowns: new Map() } : parse(raw);
  } catch {
    return null;
  }
}

export function writeBook(store: LedgerStore, book: Book, now: number): boolean {
  if (!isTime(now)) return false; // la purge comparerait à NaN et viderait tout le registre
  const raw = JSON.stringify({
    v: 3,
    debits: [...book.debits]
      .filter(([, d]) => d.sentAt + LEDGER_RETENTION_MS >= now)
      .map(([key, d]) => [key, d.checkedAt, d.remaining, d.sentAt, d.calls]),
    cooldowns: [...book.cooldowns].filter(([, until]) => until + LEDGER_RETENTION_MS >= now),
  });
  try {
    if (!parse(raw)) return false; // ne jamais écrire ce que la relecture refuserait
    store.save(raw);
    return store.load() === raw; // un stockage qui ignore l'écriture sans lever est un échec
  } catch {
    return false;
  }
}
