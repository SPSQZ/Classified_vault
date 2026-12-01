const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vaultDesktop', {
  isDesktop: true,
  minimize: () => ipcRenderer.send('vault-win-minimize'),
  maximize: () => ipcRenderer.send('vault-win-maximize'),
  close: () => ipcRenderer.send('vault-win-close')
});
