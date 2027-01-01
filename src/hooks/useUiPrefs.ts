import { useEffect, useState } from 'react';
import { loadKeybinds, pushKeybinds } from '../lib/keybinds';
import { IS_HUD_WINDOW } from './useOverlayWindow';

// Le stockage local peut être bloqué (SecurityError) ou saturé (QuotaExceededError).
// Les préférences continuent alors de fonctionner pour la fenêtre en cours.
function readUiPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeUiPref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // L'état React et les classes de la fenêtre restent utilisables.
  }
}

/** Préférences d'interface persistées dans localStorage (FX, barre latérale, densité, ambiance). */
export function useUiPrefs() {
  const [lite, setLite] = useState(() => readUiPref('dodex-lite') === '1');
  useEffect(() => {
    document.documentElement.classList.toggle('ec-lite', lite);
    writeUiPref('dodex-lite', lite ? '1' : '0');
  }, [lite]);
  useEffect(() => {
    // Réglage depuis les paramètres (même fenêtre) ou depuis l'autre fenêtre (HUD / grande fenêtre).
    const onSet = (e: Event) => setLite(Boolean((e as CustomEvent<boolean>).detail));
    const onStorage = (e: StorageEvent) => { if (e.key === 'dodex-lite') setLite(e.newValue === '1'); };
    window.addEventListener('dodex:lite', onSet);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('dodex:lite', onSet);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  useEffect(() => {
    // HUD estompé : quand la souris quitte la fenêtre HUD (tu joues), elle devient discrète ; elle redevient nette au survol.
    if (!IS_HUD_WINDOW) return undefined;
    const root = document.documentElement;
    const enabled = () => readUiPref('dodex_hud_fade') === '1';
    const dim = () => root.classList.toggle('hud-dim', enabled());
    const undim = () => root.classList.remove('hud-dim');
    const onStorage = (e: StorageEvent) => { if (e.key === 'dodex_hud_fade') { if (e.newValue !== '1') undim(); } };
    const onSet = (e: Event) => { if (!(e as CustomEvent<boolean>).detail) undim(); };
    document.addEventListener('mouseleave', dim);
    document.addEventListener('mouseenter', undim);
    window.addEventListener('storage', onStorage);
    window.addEventListener('dodex:hud-fade', onSet);
    return () => {
      document.removeEventListener('mouseleave', dim);
      document.removeEventListener('mouseenter', undim);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dodex:hud-fade', onSet);
      undim();
    };
  }, []);
  useEffect(() => {
    // Raccourcis globaux personnalisés : envoyés à Electron au démarrage.
    void pushKeybinds(loadKeybinds());
  }, []);
  useEffect(() => {
    // Par défaut on force les animations, même si Windows a désactivé ses effets.
    window.krosmoAPI?.setRespectReducedMotion?.(readUiPref('dodex_respect_os_motion') === '1');
  }, []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => readUiPref('dodex_sidebar_collapsed') === '1'
  );
  const [uiDensity, setUiDensity] = useState<'comfort' | 'compact'>(() =>
    readUiPref('dodex_ui_density') === 'compact' ? 'compact' : 'comfort'
  );
  const [adaptiveAmbiance, setAdaptiveAmbiance] = useState<boolean>(
    () => readUiPref('dodex_adaptive_ambiance') !== '0'
  );

  useEffect(() => {
    writeUiPref('dodex_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
  }, [sidebarCollapsed]);

  useEffect(() => {
    writeUiPref('dodex_ui_density', uiDensity);
  }, [uiDensity]);

  useEffect(() => {
    writeUiPref('dodex_adaptive_ambiance', adaptiveAmbiance ? '1' : '0');
  }, [adaptiveAmbiance]);

  return {
    lite,
    setLite,
    sidebarCollapsed,
    setSidebarCollapsed,
    uiDensity,
    setUiDensity,
    adaptiveAmbiance,
    setAdaptiveAmbiance,
  };
}
