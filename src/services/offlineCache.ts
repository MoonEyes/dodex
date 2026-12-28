/**
 * Cache persistant DofusDB sur disque (IndexedDB) avec stratégie Stale-While-Revalidate (0 ms) :
 * - Les données stables (quêtes, items, panoplies, donjons, sorts, monstres) sont servies
 *   instantanément depuis le cache disque pendant 24h (et rafraîchies en arrière-plan au-delà).
 * - Les données dynamiques (Almanax, Chasse au Trésor) ont un TTL court (15 min).
 * - En cas de panne ou hors-ligne, la dernière copie enregistrée reste toujours disponible.
 */
export const STALE_EVENT = 'dodex-donnees-hors-ligne';
export const FRESH_EVENT = 'dodex-donnees-a-jour';

const MAX_PAGES = 1500;
const STATIC_TTL_MS = 24 * 60 * 60 * 1000; // 24 h
const DYNAMIC_TTL_MS = 15 * 60 * 1000; // 15 min (almanax / treasure hunts)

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

function getTtlForUrl(url: string): number {
  if (/\/almanax|treasure-hunt|point-of-interest/i.test(url)) return DYNAMIC_TTL_MS;
  return STATIC_TTL_MS;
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
const downUntil = new Map<string, number>();
const hostOf = (url: string) => new URL(url).host;
const isDown = (url: string) => Date.now() < (downUntil.get(hostOf(url)) ?? 0);
/** Le bandeau « hors ligne » parle de DofusDB : une panne de Ganymède ou de Tougli ne doit pas l'afficher. */
const isDofusDb = (url: string) => hostOf(url) === 'api.dofusdb.fr';
let stale = false;
const inFlightRefresh = new Set<string>();

function serveCopy(url: string, copy: { data: unknown; at: number }) {
  if (isDofusDb(url)) {
    stale = true;
    window.dispatchEvent(new CustomEvent(STALE_EVENT, { detail: copy.at }));
  }
  return copy.data;
}

function received(url: string, data: unknown) {
  downUntil.delete(hostOf(url));
  if (stale && isDofusDb(url)) {
    stale = false;
    window.dispatchEvent(new Event(FRESH_EVENT));
  }
  void save(url, data);
}

function backgroundRevalidate(url: string, load: () => Promise<unknown>) {
  if (inFlightRefresh.has(url) || navigator.onLine === false || isDown(url)) return;
  inFlightRefresh.add(url);
  load()
    .then((data) => received(url, data))
    .catch(() => {
      // silencieux en arrière-plan : la copie déjà servie reste valide
    })
    .finally(() => {
      inFlightRefresh.delete(url);
    });
}

export const cachedJson = <T>(url: string): Promise<T> =>
  cachedLoad<T>(url, () => download(url, 2, 15000), () => download(url, 1, 7000));

/** `load` doit échouer si la réponse est inutilisable : elle ne remplace alors pas la copie. */
export async function cachedLoad<T>(url: string, load: () => Promise<unknown>, refresh = load): Promise<T> {
  const copy = await lastCopy(url);
  const now = Date.now();

  if (copy) {
    if (navigator.onLine === false || isDown(url)) {
      return serveCopy(url, copy) as T;
    }
    const age = now - copy.at;
    const ttl = getTtlForUrl(url);
    if (age < ttl) {
      // Cache disque frais → 0 ms !
      return copy.data as T;
    }
    // Cache périmé → retour immédiat 0 ms + rafraîchissement silencieux en arrière-plan
    backgroundRevalidate(url, refresh);
    return copy.data as T;
  }

  try {
    const data = await load();
    received(url, data);
    return data as T;
  } catch (error) {
    if (temporary(error)) downUntil.set(hostOf(url), Date.now() + 60_000);
    throw error;
  }
}

export async function getOfflineCacheCount(): Promise<number> {
  const db = await open();
  if (!db) return 0;
  return new Promise((resolve) => {
    try {
      const req = db.transaction('pages').objectStore('pages').count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function clearOfflineCache(): Promise<boolean> {
  const db = await open();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(['pages', 'records'], 'readwrite');
      tx.objectStore('pages').clear();
      tx.objectStore('records').clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
