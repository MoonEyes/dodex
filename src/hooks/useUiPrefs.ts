import { useEffect, useState } from 'react';
import { loadKeybinds, pushKeybinds } from '../lib/keybinds';
import { IS_HUD_WINDOW } from './useOverlayWindow';

/** Préférences d'interface persistées dans localStorage (FX, barre latérale, densité, ambiance). */
export function useUiPrefs() {
  const [lite, setLite] = useState(() => localStorage.getItem('dodex-lite') === '1');
  useEffect(() => {
    document.documentElement.classList.toggle('ec-lite', lite);
    localStorage.setItem('dodex-lite', lite ? '1' : '0');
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
    const enabled = () => localStorage.getItem('dodex_hud_fade') === '1';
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
    window.krosmoAPI?.setRespectReducedMotion?.(localStorage.getItem('dodex_respect_os_motion') === '1');
  }, []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem('dodex_sidebar_collapsed') === '1'
  );
  const [uiDensity, setUiDensity] = useState<'comfort' | 'compact'>(() =>
    localStorage.getItem('dodex_ui_density') === 'compact' ? 'compact' : 'comfort'
  );
  const [adaptiveAmbiance, setAdaptiveAmbiance] = useState<boolean>(
    () => localStorage.getItem('dodex_adaptive_ambiance') !== '0'
  );

  useEffect(() => {
    localStorage.setItem('dodex_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
  }, [sidebarCollapsed]);

  useEffect(() => {
    localStorage.setItem('dodex_ui_density', uiDensity);
  }, [uiDensity]);

  useEffect(() => {
    localStorage.setItem('dodex_adaptive_ambiance', adaptiveAmbiance ? '1' : '0');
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
