const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  printSilent: (html, options) => {
    const payload = typeof html === 'string'
      ? { html, deviceName: options && options.deviceName ? String(options.deviceName) : '' }
      : html;
    ipcRenderer.send('print-silent', payload);
  },
  getPrinters: () => ipcRenderer.invoke('get-printers'),
  openCashDrawer: (options) => ipcRenderer.invoke('open-cash-drawer', options || {}),
  getDisplays: () => ipcRenderer.invoke('get-displays'),
  openKioscoWindow: (options) => ipcRenderer.invoke('open-kiosco-window', options || {}),
  closeKioscoWindow: () => ipcRenderer.invoke('close-kiosco-window'),
  openPosWindow: (options) => ipcRenderer.invoke('open-pos-window', options || {}),
  closePosWindow: () => ipcRenderer.invoke('close-pos-window'),
  isElectron: () => true,
  getApiUrlSync: () => ipcRenderer.sendSync('get-api-url-sync'),
  getDesktopInfo: () => ipcRenderer.invoke('get-desktop-info'),
  getAboutInfo: () => ipcRenderer.invoke('get-about-info'),
  openSetupWizard: () => ipcRenderer.invoke('open-setup-wizard'),
  backupDatabase: () => ipcRenderer.invoke('backup-database'),

  // Métodos usados por el asistente visual de configuración (setup.html)
  setup: {
    getConfig: () => ipcRenderer.invoke('setup-get-config'),
    testClientConnection: (payload) => ipcRenderer.invoke('setup-test-client', payload),
    testCloudDb: (payload) => ipcRenderer.invoke('setup-test-cloud-db', payload),
    saveConfigAndStart: (payload) => ipcRenderer.invoke('setup-save-and-start', payload),
    cancel: () => ipcRenderer.send('setup-cancel')
  },

  // Métodos usados por la pantalla de activación de licencia (license.html)
  license: {
    getStatus: () => ipcRenderer.invoke('license-get-status'),
    activate: (key) => ipcRenderer.invoke('license-activate', key),
    openSetup: () => ipcRenderer.send('license-open-setup'),
    close: () => ipcRenderer.send('license-close')
  }
});
