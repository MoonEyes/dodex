import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

export interface ShoppingItem {
  key: string; // itemId as string or normalized name
  itemId?: number;
  name: string;
  qty: number;
  iconUrl?: string;
  sources: string[];
  checked: boolean;
}

const PRICES_KEY = 'dodex_hdv_prices_v1';
const EVENT_NAME = 'dodex:shopping-list-updated';

function storageKey(profileId: string) {
  return `dodex_shopping_list_${profileId || 'default'}`;
}

export function loadShoppingList(profileId: string): ShoppingItem[] {
  try {
    const raw = localStorage.getItem(storageKey(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveShoppingList(profileId: string, items: ShoppingItem[]) {
  localStorage.setItem(storageKey(profileId), JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { profileId } }));
}

/** À appeler quand les listes ou les prix ont été remplacés directement dans le stockage. */
export function notifyShoppingListChanged() {
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function loadHdvUnitPrices(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PRICES_KEY) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const entries = Object.entries(parsed).filter(
      (pair): pair is [string, number] => typeof pair[1] === 'number' && Number.isFinite(pair[1]) && pair[1] >= 0
    );
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

export function saveHdvUnitPrice(key: string | number, price: number) {
  const prices = loadHdvUnitPrices();
  prices[String(key)] = Math.max(0, Math.round(price || 0));
  localStorage.setItem(PRICES_KEY, JSON.stringify(prices));
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { prices: true } }));
}

export function addItemsToShoppingList(
  profileId: string,
  incoming: { itemId?: number; name: string; qty: number; iconUrl?: string }[],
  sourceLabel: string
): number {
  if (!Array.isArray(incoming) || !incoming.length) return 0;
  // Même contrat que le panier affiché : un stockage illisible ne constitue
  // pas une liste vide à écraser. Préparer toute la fusion en mémoire.
  const snapshot = shoppingStore(profileId).read();
  if (!snapshot.readable) return 0;
  const byKey = new Map<string, ShoppingItem>(snapshot.items.map((it) => [it.key, { ...it, sources: [...it.sources] }]));
  let addedCount = 0;

  for (const inc of incoming) {
    if (!inc || typeof inc !== 'object' || Array.isArray(inc)) return 0;
    const name = inc.name || '';
    if (typeof name !== 'string') return 0;
    const cleanName = name.trim();
    if (!cleanName) continue;
    if (!Number.isFinite(inc.qty)) return 0;
    if (inc.qty <= 0) continue;
    // Le contrat de lecture exige un identifiant numérique fini lorsqu'il est présent.
    // Refuser avant toute écriture : JSON convertirait NaN/Infinity en null.
    if (inc.itemId !== undefined && !Number.isFinite(inc.itemId)) return 0;
    const key = inc.itemId ? `id:${inc.itemId}` : `name:${cleanName.toLowerCase()}`;
    const existing = byKey.get(key);
    if (existing) {
      const total = existing.qty + inc.qty;
      if (!Number.isFinite(total)) return 0;
      existing.qty = total;
      existing.checked = false;
      if (inc.iconUrl && !existing.iconUrl) existing.iconUrl = inc.iconUrl;
      if (sourceLabel && !existing.sources.includes(sourceLabel)) {
        existing.sources.push(sourceLabel);
      }
    } else {
      byKey.set(key, {
        key,
        itemId: inc.itemId,
        name: cleanName,
        qty: inc.qty,
        iconUrl: inc.iconUrl,
        sources: sourceLabel ? [sourceLabel] : [],
        checked: false,
      });
    }
    addedCount++;
  }

  // Une quantité non finie ou un dépassement refuse toute la recette, y compris
  // les lignes préparées avant elle. Zéro entrée effective = aucune écriture.
  if (addedCount === 0) return 0;
  const next = [...byKey.values()];
  // Recipe payloads can contain runtime values that TypeScript cannot check.
  // Validate exactly what would be persisted, not fields that were ignored.
  if (!shoppingItemsReadable(next)) return 0;
  saveShoppingList(profileId, next);
  return addedCount;
}

// A snapshot is tied to both the profile and the raw value actually displayed.
// This also distinguishes a missing (empty) list from an unreadable one; the
// latter must never be treated as permission to overwrite the storage.
type ShoppingSnapshot = { raw: string | null | undefined; items: ShoppingItem[]; readable: boolean };

// Read and commit share the same invariant. Unknown legacy fields do not
// change this contract. Duplicate keys would make targeted edits ambiguous.
function shoppingItemsReadable(value: unknown): value is ShoppingItem[] {
  return Array.isArray(value) && value.every(it => it &&
    typeof it.key === 'string' && typeof it.name === 'string' &&
    typeof it.checked === 'boolean' && Number.isFinite(it.qty) && it.qty > 0 &&
    Array.isArray(it.sources) && it.sources.every((source: unknown) => typeof source === 'string') &&
    (it.itemId === undefined || Number.isFinite(it.itemId)) &&
    (it.iconUrl === undefined || typeof it.iconUrl === 'string')) &&
    new Set(value.map(it => it.key)).size === value.length;
}

function shoppingStore(profileId: string) {
  const key = storageKey(profileId);
  let cached: ShoppingSnapshot | undefined;
  const read = (): ShoppingSnapshot => {
    let raw: string | null | undefined;
    try { raw = localStorage.getItem(key); } catch { raw = undefined; }
    if (cached && raw === cached.raw) return cached;
    try {
      const parsed = raw === null ? [] : raw === undefined ? null : JSON.parse(raw);
      if (!shoppingItemsReadable(parsed)) throw new Error('Liste illisible');
      return cached = { raw, items: parsed, readable: true };
    } catch {
      return cached = { raw, items: [], readable: false };
    }
  };
  const subscribe = (changed: () => void) => {
    const onStorage = (e: StorageEvent) => { if (e.key === key || e.key === null) changed(); };
    window.addEventListener(EVENT_NAME, changed);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, changed);
      window.removeEventListener('storage', onStorage);
    };
  };
  return { read, subscribe };
}

export function useShoppingList(profileId: string) {
  const store = useMemo(() => shoppingStore(profileId), [profileId]);
  const snapshot = useSyncExternalStore(store.subscribe, store.read);
  const items = snapshot.items;
  const activeStore = useRef<typeof store | null>(null);
  useLayoutEffect(() => {
    activeStore.current = store;
    return () => { if (activeStore.current === store) activeStore.current = null; };
  }, [store]);

  const [unitPrices, setUnitPrices] = useState<Record<string, number>>(() => loadHdvUnitPrices());
  useEffect(() => {
    const handler = () => setUnitPrices(loadHdvUnitPrices());
    const onStorage = (e: StorageEvent) => { if (e.key === PRICES_KEY || e.key === null) handler(); };
    handler();
    window.addEventListener(EVENT_NAME, handler);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, handler);
      window.removeEventListener('storage', onStorage);
    };
  }, [profileId]);

  // Read synchronously at the point of action, not from a possibly stale React
  // render. Storage events can arrive after this click. This is intentionally
  // not a cross-window transaction: localStorage has no compare-and-set API.
  const mutate = (change: (fresh: ShoppingSnapshot) => ShoppingItem[] | null) => {
    if (activeStore.current !== store || !snapshot.readable) return;
    const fresh = store.read();
    const next = fresh.readable ? change(fresh) : null;
    if (next !== null) saveShoppingList(profileId, next);
    else notifyShoppingListChanged(); // show the actual current view on a no-op
  };

  const toggleItem = (key: string) => {
    const displayed = items.find(it => it.key === key);
    if (!displayed) return;
    const checked = !displayed.checked; // the button's displayed intent, not a fresh toggle
    mutate(({ items: latest }) => latest.some(it => it.key === key && it.checked !== checked)
      ? latest.map(it => it.key === key ? { ...it, checked } : it) : null);
  };

  const updateQty = (key: string, qty: number) => {
    if (!items.some(it => it.key === key)) return;
    const clean = Number.isFinite(qty) ? Math.max(1, Math.round(qty)) : 1;
    mutate(({ items: latest }) => latest.some(it => it.key === key && it.qty !== clean)
      ? latest.map(it => it.key === key ? { ...it, qty: clean } : it) : null);
  };

  const removeItem = (key: string) => {
    if (!items.some(it => it.key === key)) return;
    mutate(({ items: latest }) => latest.some(it => it.key === key)
      ? latest.filter(it => it.key !== key) : null);
  };

  const clearChecked = () => {
    const displayedChecked = new Set(items.filter(it => it.checked).map(it => it.key));
    mutate(({ items: latest }) => {
      const next = latest.filter(it => !(it.checked && displayedChecked.has(it.key)));
      return next.length === latest.length ? null : next;
    });
  };

  const clearAll = () => {
    // « Vider » is only authorised for the exact list the user could see.
    // If it changed meanwhile, refresh and let the user decide again.
    mutate(fresh => fresh.raw === snapshot.raw && fresh.items.length > 0 ? [] : null);
  };

  const getPrice = (it: ShoppingItem): number => {
    // Un prix canonique enregistré à zéro est une valeur, pas une absence.
    // Ne consulter l'ancienne clé qu'en l'absence d'une entrée canonique valide.
    const canonical = String(it.itemId);
    if (it.itemId != null && Object.prototype.hasOwnProperty.call(unitPrices, canonical)) return unitPrices[canonical];
    return Object.prototype.hasOwnProperty.call(unitPrices, it.key) ? unitPrices[it.key] : 0;
  };

  const setPrice = (it: ShoppingItem, price: number) => {
    if (activeStore.current === store && items.some(item => item.key === it.key)) {
      saveHdvUnitPrice(it.itemId ?? it.key, price);
    }
  };

  const pendingCount = items.filter((i) => !i.checked).length;
  const totalRemainingKamas = items
    .filter((i) => !i.checked)
    .reduce((acc, it) => acc + it.qty * getPrice(it), 0);

  return {
    items,
    pendingCount,
    totalRemainingKamas,
    toggleItem,
    updateQty,
    removeItem,
    clearChecked,
    clearAll,
    getPrice,
    setPrice,
  };
}
