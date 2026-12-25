/**
 * Réponses de DofusDB gardées sur le PC (IndexedDB) : réseau d'abord, dernière copie si DofusDB
 * est lent, en panne ou si le PC est hors ligne. Le cache est un bonus : ses erreurs sont ignorées.
 */
export const STALE_EVENT = 'dodex-donnees-hors-ligne';
export const FRESH_EVENT = 'dodex-donnees-a-jour';

const MAX_PAGES = 800;
type Page = { url: string; data: unknown; at: number };
type Item = { key: string; data: unknown; at: number };

let database: Promise<IDBDatabase | null> | null = null;
const open = () =>
  (database ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open('dodex-offline', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('pages', { keyPath: 'url' }).createIndex('at', 'at');
        request.result.createObjectStore('records', { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));

async function read<T>(store: 'pages' | 'records', key: string): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const request = db.transaction(store).objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

/** Objets et panoplies sont aussi rangés un par un : une autre combinaison d'objets reste lisible. */
const recordKind = (url: URL) => url.pathname.match(/^\/(items|item-sets)(\/\d+)?$/)?.[1];

let writes = 0;
async function save(url: string, data: any) {
  const db = await open();
  if (!db) return;
  try {
    const at = Date.now();
    const transaction = db.transaction(['pages', 'records'], 'readwrite');
    transaction.objectStore('pages').put({ url, data, at });
    const kind = recordKind(new URL(url));
    if (kind && !url.includes('select')) {
      for (const record of Array.isArray(data?.data) ? data.data : [data]) {
        if (record?.id) transaction.objectStore('records').put({ key: `${kind}:${record.id}`, data: record, at });
      }
    }
    if (++writes % 50 === 0) prune(db);
  } catch {
    // disque plein ou base fermée : tant pis pour cette copie
  }
}

function prune(db: IDBDatabase) {
  const store = db.transaction('pages', 'readwrite').objectStore('pages');
  const count = store.count();
  count.onsuccess = () => {
    let extra = count.result - MAX_PAGES;
    if (extra <= 0) return;
    store.index('at').openCursor().onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (!cursor || extra-- <= 0) return;
      cursor.delete();
      cursor.continue();
    };
  };
}

async function lastCopy(url: string): Promise<{ data: unknown; at: number } | undefined> {
  const page = await read<Page>('pages', url);
  if (page) return page;
  const parsed = new URL(url);
  const kind = recordKind(parsed);
  if (!kind) return undefined;
  const single = parsed.pathname.split('/')[2];
  const params = [...parsed.searchParams.keys()];
  if (!single && !params.every((key) => key === '$limit' || key === 'id[$in][]')) return undefined;
  const ids = single ? [single] : parsed.searchParams.getAll('id[$in][]');
  const found = (await Promise.all(ids.map((id) => read<Item>('records', `${kind}:${id}`)))).filter((r): r is Item => !!r);
  if (!found.length) return undefined;
  const at = Math.min(...found.map((r) => r.at));
  return { at, data: single ? found[0].data : { data: found.map((r) => r.data), total: found.length } };
}

class HttpError extends Error {
  constructor(public status: number) {
    super(`DofusDB HTTP ${status}`);
  }
}
const temporary = (error: unknown) => !(error instanceof HttpError) || error.status >= 500 || error.status === 429;

async function download(url: string, attempts: number, timeout: number): Promise<unknown> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    if (!res.ok) throw new HttpError(res.status);
    return await res.json();
  } catch (error) {
    if (attempts <= 1 || !temporary(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return download(url, attempts - 1, timeout);
  }
}

/** Après une panne, on lit la copie tout de suite pendant une minute au lieu d'attendre à chaque fois. */
let downUntil = 0;
let stale = false;

function serveCopy(copy: { data: unknown; at: number }) {
  stale = true;
  window.dispatchEvent(new CustomEvent(STALE_EVENT, { detail: copy.at }));
  return copy.data;
}

export async function cachedJson<T>(url: string): Promise<T> {
  const copy = await lastCopy(url);
  if (copy && (navigator.onLine === false || Date.now() < downUntil)) return serveCopy(copy) as T;
  try {
    const data = await (copy ? download(url, 1, 6000) : download(url, 2, 15000));
    downUntil = 0;
    if (stale) {
      stale = false;
      window.dispatchEvent(new Event(FRESH_EVENT));
    }
    void save(url, data);
    return data as T;
  } catch (error) {
    if (!copy || !temporary(error)) throw error;
    downUntil = Date.now() + 60_000;
    return serveCopy(copy) as T;
  }
}
