import { useEffect, useState } from 'react';

/** Préférences d'interface persistées dans localStorage (FX, barre latérale, densité, ambiance). */
export function useUiPrefs() {
  const [lite, setLite] = useState(() => localStorage.getItem('dodex-lite') === '1');
  useEffect(() => {
    document.documentElement.classList.toggle('ec-lite', lite);
    localStorage.setItem('dodex-lite', lite ? '1' : '0');
  }, [lite]);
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
