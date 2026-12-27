import { useEffect, useState } from 'react';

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
    return JSON.parse(localStorage.getItem(PRICES_KEY) || '{}');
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
  if (!incoming.length) return 0;
  const current = loadShoppingList(profileId);
  const byKey = new Map<string, ShoppingItem>(current.map((it) => [it.key, { ...it, sources: [...it.sources] }]));
  let addedCount = 0;

  for (const inc of incoming) {
    const cleanName = (inc.name || '').trim();
    if (!cleanName || !inc.qty || inc.qty <= 0) continue;
    const key = inc.itemId ? `id:${inc.itemId}` : `name:${cleanName.toLowerCase()}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.qty += inc.qty;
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

  saveShoppingList(profileId, [...byKey.values()]);
  return addedCount;
}

export function useShoppingList(profileId: string) {
  const [items, setItems] = useState<ShoppingItem[]>(() => loadShoppingList(profileId));
  const [unitPrices, setUnitPrices] = useState<Record<string, number>>(() => loadHdvUnitPrices());

  useEffect(() => {
    setItems(loadShoppingList(profileId));
    setUnitPrices(loadHdvUnitPrices());
    const handler = () => {
      setItems(loadShoppingList(profileId));
      setUnitPrices(loadHdvUnitPrices());
    };
    // Le HUD est une autre fenêtre : sans cette relecture, cocher un objet effacerait les ajouts faits dans l'autre
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey(profileId) || e.key === PRICES_KEY) handler();
    };
    window.addEventListener(EVENT_NAME, handler);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, handler);
      window.removeEventListener('storage', onStorage);
    };
  }, [profileId]);

  const toggleItem = (key: string) => {
    const next = items.map((it) => (it.key === key ? { ...it, checked: !it.checked } : it));
    saveShoppingList(profileId, next);
  };

  const updateQty = (key: string, qty: number) => {
    const clean = Math.max(1, Math.round(qty || 1));
    const next = items.map((it) => (it.key === key ? { ...it, qty: clean } : it));
    saveShoppingList(profileId, next);
  };

  const removeItem = (key: string) => {
    const next = items.filter((it) => it.key !== key);
    saveShoppingList(profileId, next);
  };

  const clearChecked = () => {
    saveShoppingList(profileId, items.filter((it) => !it.checked));
  };

  const clearAll = () => {
    saveShoppingList(profileId, []);
  };

  const getPrice = (it: ShoppingItem): number => {
    if (it.itemId && unitPrices[String(it.itemId)]) return unitPrices[String(it.itemId)];
    return unitPrices[it.key] || 0;
  };

  const setPrice = (it: ShoppingItem, price: number) => {
    saveHdvUnitPrice(it.itemId ?? it.key, price);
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
