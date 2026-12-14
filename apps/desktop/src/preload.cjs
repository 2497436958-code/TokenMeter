const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tokenMeterDesktop', {
  isDesktop: true,
  platform: process.platform,
  openDataFolder: () => ipcRenderer.invoke('desktop:open-data-folder'),
  syncNow: () => ipcRenderer.invoke('desktop:sync-now'),
  getStatus: () => ipcRenderer.invoke('desktop:get-status'),
  setLocale: (locale) => ipcRenderer.invoke('desktop:set-locale', locale),
  onSynced: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop:synced', handler);
    return () => {
      ipcRenderer.removeListener('desktop:synced', handler);
    };
  },
});
