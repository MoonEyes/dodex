import { useCallback, useEffect, useRef, useState } from 'react';
import type { UpdateInfo, UpdateProgress } from '../types/dofus';
import type { ToastState } from '../app/types';

export function useAppUpdates(showToast: (title: string, subtitle?: string, tone?: ToastState['tone']) => void) {
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMsg, setUpdateCheckMsg] = useState<string | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress>({
    status: 'idle',
    percent: 0,
    transferredBytes: 0,
    totalBytes: 0,
    speedBps: 0,
  });

  const handleCheckUpdates = useCallback(
    async (silent = false) => {
      if (!window.krosmoAPI?.checkForUpdates) {
        if (!silent) setUpdateCheckMsg('Disponible dans la version desktop Windows.');
        return;
      }
      setCheckingUpdate(true);
      if (!silent) setUpdateCheckMsg(null);
      try {
        const res = await window.krosmoAPI.checkForUpdates();
        if (res.ok && res.info) {
          setUpdateInfo(res.info);
          if (res.info.hasUpdate) {
            setUpdateModalVisible(true);
            setUpdateCheckMsg(null);
          } else if (!silent) {
            setUpdateCheckMsg(`DODEX v${res.info.currentVersion} est à jour.`);
          }
        } else if (!silent) {
          setUpdateCheckMsg(res.error || 'Vérification impossible.');
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    []
  );

  const handleStartUpdateDownload = useCallback(async () => {
    if (!updateInfo?.downloadUrl || !window.krosmoAPI?.downloadUpdate) return;
    setUpdateModalVisible(true);
    await window.krosmoAPI.downloadUpdate({
      downloadUrl: updateInfo.downloadUrl,
      assetName: updateInfo.assetName,
    });
  }, [updateInfo]);

  const handleCancelUpdateDownload = useCallback(async () => {
    await window.krosmoAPI?.cancelUpdateDownload?.();
  }, []);

  const installingRef = useRef(false);
  const handleInstallUpdate = useCallback(async () => {
    if (!updateProgress.filePath || !window.krosmoAPI?.installUpdate) return;
    if (installingRef.current) return;
    installingRef.current = true;
    // La décompression prend jusqu'à une minute : on l'affiche et on bloque un second clic.
    setUpdateProgress((p) => ({ ...p, status: 'installing' }));
    const res = await window.krosmoAPI.installUpdate(updateProgress.filePath);
    if (!res.ok) {
      installingRef.current = false;
      setUpdateProgress((p) => ({ ...p, status: 'ready' }));
      showToast('Erreur installation', res.error || "Impossible de lancer l'installeur", 'warn');
    }
  }, [updateProgress.filePath, showToast]);

  // Subscribe to native download progress & silently check GitHub Releases 3.5s after startup
  useEffect(() => {
    const offProgress = window.krosmoAPI?.onUpdateProgress?.((prog) => {
      setUpdateProgress(prog);
      if (prog.status === 'ready') {
        setUpdateModalVisible(true);
      }
    });
    const startupTimer = setTimeout(() => {
      handleCheckUpdates(true);
    }, 3500);
    return () => {
      clearTimeout(startupTimer);
      offProgress?.();
    };
  }, [handleCheckUpdates]);

  return {
    updateInfo,
    updateModalVisible,
    setUpdateModalVisible,
    checkingUpdate,
    updateCheckMsg,
    updateProgress,
    handleCheckUpdates,
    handleStartUpdateDownload,
    handleCancelUpdateDownload,
    handleInstallUpdate,
  };
}
