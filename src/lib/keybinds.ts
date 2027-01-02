/** Raccourcis globaux modifiables. Les valeurs sont des accélérateurs Electron (ex. « Alt+G », « Ctrl+Shift+Left »). */
export const KEYBIND_ACTIONS = [
  { id: 'toggleAll', label: 'Masquer / afficher DODEX', group: 'Fenêtres', def: 'Alt+G' },
  { id: 'toggleHud', label: 'Ouvrir / fermer le HUD', group: 'Fenêtres', def: 'Alt+H' },
  { id: 'clickThrough', label: 'Clics traversants', group: 'Fenêtres', def: 'Alt+L' },
  { id: 'validate', label: 'Valider l’étape', group: 'HUD', def: 'Alt+V' },
  { id: 'prev', label: 'Étape précédente', group: 'HUD', def: 'Alt+Left' },
  { id: 'next', label: 'Étape suivante', group: 'HUD', def: 'Alt+Right' },
  { id: 'copy', label: 'Copier la commande /travel', group: 'HUD', def: 'Alt+T' },
  { id: 'hint', label: 'Afficher / fermer l’indice', group: 'HUD', def: 'Alt+I' },
] as const;

export type KeybindId = (typeof KEYBIND_ACTIONS)[number]['id'];
export type Keybinds = Record<KeybindId, string>;

const STORAGE = 'dodex_keybinds';

export const DEFAULT_KEYBINDS = Object.fromEntries(KEYBIND_ACTIONS.map((a) => [a.id, a.def])) as Keybinds;

export function loadKeybinds(): Keybinds {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE) || '{}') as Partial<Keybinds>;
    return { ...DEFAULT_KEYBINDS, ...Object.fromEntries(Object.entries(raw).filter(([k, v]) => k in DEFAULT_KEYBINDS && typeof v === 'string' && v)) };
  } catch {
    return { ...DEFAULT_KEYBINDS };
  }
}

export function saveKeybinds(map: Keybinds) {
  localStorage.setItem(STORAGE, JSON.stringify(map));
}

/** Pousse les raccourcis vers Electron. Renvoie les actions refusées (touche prise, invalide ou en double). */
export async function pushKeybinds(map: Keybinds): Promise<string[]> {
  const res = await window.krosmoAPI?.setKeybinds?.(map);
  return res?.failed ?? [];
}

const KEY_NAMES: Record<string, string> = {
  ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', ' ': 'Space', Escape: 'Esc',
  Enter: 'Return', Backspace: 'Backspace', Delete: 'Delete', Tab: 'Tab', Home: 'Home', End: 'End',
  PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert',
};

/** Transforme une touche pressée en accélérateur. Renvoie null tant qu'il n'y a qu'un modificateur, ou si la combinaison est refusée. */
export function eventToAccelerator(e: KeyboardEvent): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return null;
  const key = (e.key === '+' ? ((e.code === 'NumpadAdd' || ((!e.code || e.code === 'Unidentified') && e.location === 3)) ? 'numadd' : 'Plus') : undefined)
    ?? KEY_NAMES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : /^F\d{1,2}$/.test(e.key) ? e.key : null);
  if (!key) return null;
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (e.metaKey) parts.push('Super');
  // Sans modificateur, une touche globale volerait cette touche à tous les autres logiciels (sauf F1–F24).
  if (!parts.length && !/^F\d{1,2}$/.test(key)) return null;
  return [...parts, key].join('+');
}
