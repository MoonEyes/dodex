import { useCallback, useEffect, useState } from 'react';
import type { DofusWindowInfo, OverlayMode } from '../types/dofus';
import type { ToastState } from '../app/types';

/** Vrai dans la fenêtre HUD (deuxième fenêtre Electron chargée avec ?hud=1). */
export const IS_HUD_WINDOW =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('hud') === '1';

/** État de la fenêtre overlay Electron : mode, maximisation, verrouillage, fenêtres Dofus détectées. */
export function useOverlayWindow(showToast: (title: string, subtitle?: string, tone?: ToastState['tone']) => void) {
  const [overlayMode, setOverlayMode] = useState<OverlayMode>(IS_HUD_WINDOW ? 'hud' : 'expanded');
  const [isMaximized, setIsMaximized] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [dofusWindows, setDofusWindows] = useState<DofusWindowInfo[]>([]);

  const refreshDofusWindows = useCallback(async () => {
    if (!window.krosmoAPI) return [];
    const list = (await window.krosmoAPI.listDofusWindows()) || [];
    setDofusWindows(list);
    return list;
  }, []);

  useEffect(() => {
    refreshDofusWindows();
    const timer = setInterval(refreshDofusWindows, 12000);
    const offLock = window.krosmoAPI?.onLockChanged((locked) => {
      setIsLocked(locked);
      showToast(
        locked ? 'Overlay verrouillé (clic traversant)' : 'Overlay déverrouillé',
        locked ? 'Appuie sur Alt+L pour reprendre le contrôle' : undefined,
        'info'
      );
    });
    return () => {
      clearInterval(timer);
      offLock?.();
    };
  }, [refreshDofusWindows, showToast]);

  // Deux fenêtres : « hud » ouvre la fenêtre HUD, « expanded » ramène la grande fenêtre devant.
  // Hors Electron (aperçu navigateur), on bascule directement l'état local pour pouvoir tester le HUD.
  const handleModeChange = async (mode: OverlayMode) => {
    if (window.krosmoAPI?.setMode) {
      await window.krosmoAPI.setMode(mode);
    } else {
      setOverlayMode(mode);
    }
  };
  const setOwnMode = useCallback((mode: OverlayMode) => {
    if (!window.krosmoAPI) setOverlayMode(mode);
  }, []);

  useEffect(() => {
    window.krosmoAPI?.isMaximized?.().then((m) => setIsMaximized(Boolean(m))).catch(() => {});
    const unsubMax = window.krosmoAPI?.onMaximizeChanged?.((m) => setIsMaximized(Boolean(m)));
    return () => {
      unsubMax?.();
    };
  }, []);

  const handleToggleMaximize = async () => {
    if (window.krosmoAPI?.toggleMaximize) {
      const next = await window.krosmoAPI.toggleMaximize();
      setIsMaximized(Boolean(next));
    }
  };

  return {
    overlayMode,
    setOverlayMode: setOwnMode,
    isMaximized,
    isLocked,
    dofusWindows,
    refreshDofusWindows,
    handleModeChange,
    handleToggleMaximize,
  };
}
