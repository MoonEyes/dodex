const { contextBridge, ipcRenderer } = require('electron');

const unityAssetsBaseUrl = (() => {
  try {
    return ipcRenderer.sendSync('unity:get-assets-url') || '';
  } catch {
    return '';
  }
})();

const appVersion = (() => {
  try {
    return ipcRenderer.sendSync('app:get-version') || 'inconnue';
  } catch {
    return 'inconnue';
  }
})();

contextBridge.exposeInMainWorld('krosmoAPI', {
  isElectron: true,
  appVersion,
  unityAssetsBaseUrl,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  close: () => ipcRenderer.invoke('window:close'),
  hide: () => ipcRenderer.invoke('window:hide'),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('window:set-always-on-top', flag),
  setOpacity: (val) => ipcRenderer.invoke('window:set-opacity', val),
  setZoom: (val) => ipcRenderer.invoke('window:set-zoom', val),
  setMode: (mode) => ipcRenderer.invoke('window:set-mode', mode),
  setHudSizePreset: (preset) => ipcRenderer.invoke('window:set-hud-preset', preset),
  snapHudEdge: (edge) => ipcRenderer.invoke('window:snap-hud-edge', edge),
  setClickThrough: (flag) => ipcRenderer.invoke('window:set-click-through', flag),
  setRespectReducedMotion: (flag) => ipcRenderer.invoke('window:set-respect-motion', flag),
  listDofusWindows: () => ipcRenderer.invoke('window:list-dofus'),
  readDofusWindow: (payload) => ipcRenderer.invoke('capture:read', payload),
  stopDofusReading: () => ipcRenderer.invoke('capture:stop'),
  travel: (payload) => ipcRenderer.invoke('travel:execute', payload),
  copyText: (text) => ipcRenderer.invoke('clipboard:copy', text),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  fetchDplnGuide: (payload) => ipcRenderer.invoke('dpln:fetch-quest', payload),
  openHintBubble: (payload) => ipcRenderer.invoke('hint:open-bubble', payload),
  closeHintBubble: () => ipcRenderer.invoke('hint:close-bubble'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: (payload) => ipcRenderer.invoke('update:download', payload),
  cancelUpdateDownload: () => ipcRenderer.invoke('update:cancel'),
  installUpdate: (filePath) => ipcRenderer.invoke('update:install', filePath),
  onUpdateProgress: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('update:progress', listener);
    return () => ipcRenderer.removeListener('update:progress', listener);
  },
  setKeybinds: (map) => ipcRenderer.invoke('window:set-keybinds', map),
  onHudShortcut: (cb) => {
    const listener = (_e, action) => cb(action);
    ipcRenderer.on('hud:shortcut', listener);
    return () => ipcRenderer.removeListener('hud:shortcut', listener);
  },
  onModeChanged: (cb) => {
    const listener = (_e, mode) => cb(mode);
    ipcRenderer.on('overlay:mode-changed', listener);
    return () => ipcRenderer.removeListener('overlay:mode-changed', listener);
  },
  onLockChanged: (cb) => {
    const listener = (_e, locked) => cb(locked);
    ipcRenderer.on('overlay:lock-changed', listener);
    return () => ipcRenderer.removeListener('overlay:lock-changed', listener);
  },
  onMaximizeChanged: (cb) => {
    const listener = (_e, maximized) => cb(maximized);
    ipcRenderer.on('window:maximize-changed', listener);
    return () => ipcRenderer.removeListener('window:maximize-changed', listener);
  },
});
