import { useCallback, useEffect, useState } from 'react';
import type { DofusWindowInfo, OverlayMode } from '../types/dofus';
import type { ToastState } from '../app/types';

/** État de la fenêtre overlay Electron : mode, maximisation, verrouillage, fenêtres Dofus détectées. */
export function useOverlayWindow(showToast: (title: string, subtitle?: string, tone?: ToastState['tone']) => void) {
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('expanded');
  const [isMaximized, setIsMaximized] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [dofusWindows, setDofusWindows] = useState<DofusWindowInfo[]>([]);

  const refreshDofusWindows = useCallback(async () => {
    if (!window.krosmoAPI) return;
    const list = await window.krosmoAPI.listDofusWindows();
    setDofusWindows(list || []);
  }, []);

  useEffect(() => {
    refreshDofusWindows();
    const timer = setInterval(refreshDofusWindows, 12000);
    const offMode = window.krosmoAPI?.onModeChanged((m) => setOverlayMode(m));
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
      offMode?.();
      offLock?.();
    };
  }, [refreshDofusWindows, showToast]);

  const handleModeChange = async (mode: OverlayMode) => {
    setOverlayMode(mode);
    await window.krosmoAPI?.setMode(mode);
  };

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
    setOverlayMode,
    isMaximized,
    isLocked,
    dofusWindows,
    refreshDofusWindows,
    handleModeChange,
    handleToggleMaximize,
  };
}
