const { contextBridge, ipcRenderer } = require('electron');

const unityAssetsBaseUrl = (() => {
  try {
    return ipcRenderer.sendSync('unity:get-assets-url') || '';
  } catch {
    return '';
  }
})();

contextBridge.exposeInMainWorld('krosmoAPI', {
  isElectron: true,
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
  setClickThrough: (flag) => ipcRenderer.invoke('window:set-click-through', flag),
  listDofusWindows: () => ipcRenderer.invoke('window:list-dofus'),
  travel: (payload) => ipcRenderer.invoke('travel:execute', payload),
  copyText: (text) => ipcRenderer.invoke('clipboard:copy', text),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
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
