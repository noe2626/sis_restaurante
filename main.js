const {
  app,
  BrowserWindow,
  ipcMain,
  Tray,
  Menu,
  dialog,
  nativeImage,
  globalShortcut,
  screen
} = require('electron');
const path = require('path');
const fs = require('fs');
const url = require('url');
const configStore = require('./electron/config-store');
const RuntimeManager = require('./electron/runtime-manager');
const licenseManager = require('./electron/license-manager');

const runtime = new RuntimeManager();

let mainWindow = null;
let kioscoWindow = null;
let posWindow = null;
let splashWindow = null;
let setupWindow = null;
let licenseWindow = null;
let tray = null;
let activeConfig = null;
let isQuitting = false;

// Evitar doble instancia en la misma PC (protege puertos MariaDB y PHP)
const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    } else if (licenseWindow && !licenseWindow.isDestroyed()) {
      if (licenseWindow.isMinimized()) licenseWindow.restore();
      licenseWindow.show();
      licenseWindow.focus();
    } else if (setupWindow && !setupWindow.isDestroyed()) {
      if (setupWindow.isMinimized()) setupWindow.restore();
      setupWindow.show();
      setupWindow.focus();
    }
  });
}

function getAppIcon() {
  const candidates = [
    path.join(__dirname, 'dist', 'sis_restaurante', 'assets', 'images', 'IconoPC.ico'),
    path.join(__dirname, 'src', 'assets', 'images', 'IconoPC.ico'),
    path.join(__dirname, 'dist', 'sis_restaurante', 'assets', 'images', 'Logo_general.png'),
    path.join(__dirname, 'src', 'assets', 'images', 'Logo_general.png')
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return nativeImage.createFromPath(p);
    }
  }
  return nativeImage.createEmpty();
}

function createSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.show();
    return splashWindow;
  }

  splashWindow = new BrowserWindow({
    width: 480,
    height: 310,
    resizable: false,
    frame: false,
    center: true,
    alwaysOnTop: false,
    icon: getAppIcon(),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  splashWindow.loadFile(path.join(__dirname, 'electron', 'splash.html'));
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
  return splashWindow;
}

function updateSplashStatus(message) {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.webContents.executeJavaScript(
      `window.setSplashStatus && window.setSplashStatus(${JSON.stringify(String(message))});`
    ).catch(() => {});
  }
}

function showSplashError(errMessage) {
  if (!splashWindow || splashWindow.isDestroyed()) {
    createSplashWindow();
  }
  const send = () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.webContents.executeJavaScript(
        `window.setSplashError && window.setSplashError(${JSON.stringify(String(errMessage))});`
      ).catch(() => {});
    }
  };
  if (splashWindow.webContents.isLoading()) {
    splashWindow.webContents.once('did-finish-load', send);
  } else {
    send();
  }
}

function closeSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
    splashWindow = null;
  }
}

function openSetupWizardWindow() {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.show();
    setupWindow.focus();
    return;
  }

  closeSplashWindow();

  setupWindow = new BrowserWindow({
    width: 900,
    height: 700,
    resizable: true,
    center: true,
    autoHideMenuBar: true,
    icon: getAppIcon(),
    title: 'Configuración — POSComandex',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  setupWindow.loadFile(path.join(__dirname, 'electron', 'setup.html'));
  setupWindow.on('closed', () => {
    setupWindow = null;
    if (!mainWindow && !splashWindow && !licenseWindow && !isQuitting) {
      app.quit();
    }
  });
}

function openLicenseWindow() {
  if (licenseWindow && !licenseWindow.isDestroyed()) {
    licenseWindow.show();
    licenseWindow.focus();
    return;
  }

  closeSplashWindow();

  licenseWindow = new BrowserWindow({
    width: 640,
    height: 600,
    resizable: true,
    center: true,
    autoHideMenuBar: true,
    icon: getAppIcon(),
    title: 'Activación de Licencia — POSComandex',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  licenseWindow.loadFile(path.join(__dirname, 'electron', 'license.html'));
  licenseWindow.on('closed', () => {
    licenseWindow = null;
    if (!mainWindow && !splashWindow && !setupWindow && !isQuitting) {
      app.quit();
    }
  });
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    fullscreen: true,
    autoHideMenuBar: true,
    icon: getAppIcon(),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.loadURL(
    url.format({
      pathname: path.join(__dirname, 'dist', 'sis_restaurante', 'index.html'),
      protocol: 'file:',
      slashes: true
    })
  );

  // Ventana Kiosco dedicada para el Checador de Personal
  mainWindow.webContents.setWindowOpenHandler(({ frameName }) => {
    if (frameName === 'pcx_checador_kiosco') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1280,
          height: 800,
          fullscreen: true,
          kiosk: true,
          center: true,
          autoHideMenuBar: true,
          icon: getAppIcon(),
          title: 'Checador de Personal — POSComandex',
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
          }
        }
      };
    }
    return { action: 'allow' };
  });

  // En Modo Servidor o Cliente Web con "minimizar a bandeja", oculta la ventana en vez de tirar la red local
  mainWindow.on('close', (event) => {
    const shouldMinimize =
      (activeConfig?.mode === 'servidor' && activeConfig.server?.minimizeToTray) ||
      (activeConfig?.mode === 'cliente_web' && activeConfig.cloud?.minimizeToTray !== false);
    if (!isQuitting && shouldMinimize) {
      event.preventDefault();
      mainWindow.hide();
      if (tray) {
        tray.displayBalloon && tray.displayBalloon({
          title: 'POSComandex en segundo plano',
          content: 'El servidor sigue activo para cajas cliente y tablets. Haz clic derecho en el ícono para salir.'
        });
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupTray() {
  if (tray) {
    refreshTrayMenu();
    return;
  }
  try {
    tray = new Tray(getAppIcon());
    tray.setToolTip('POSComandex');
    tray.on('double-click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    refreshTrayMenu();
  } catch (err) {
    console.warn('[Electron] No se pudo crear ícono en bandeja del sistema:', err.message);
  }
}

function refreshTrayMenu() {
  if (!tray) return;
  const ips = configStore.getLocalIpv4Addresses();
  const mode = activeConfig?.mode || 'sin_configurar';
  const modeLabels = {
    servidor: `Modo: Servidor (${ips[0] || '127.0.0.1'}:${activeConfig?.server?.apiPort || 8000})`,
    cliente: `Modo: Cliente (${activeConfig?.client?.serverHost || ''}:${activeConfig?.client?.serverPort || 8000})`,
    cliente_web: `Modo: Cliente Web (${ips[0] || '127.0.0.1'}:${activeConfig?.cloud?.apiPort || 8000})`,
    sin_configurar: 'Modo: Sin configurar'
  };

  const menuTemplate = [
    { label: modeLabels[mode] || mode, enabled: false }
  ];

  if (licenseManager.requiresLicenseForMode(mode)) {
    const licInfo = licenseManager.validateStoredLicense();
    const licLabel = licInfo.valid && licInfo.payload
      ? `Licencia: ${licInfo.payload.cli} (${licInfo.payload.exp ? 'Vence ' + licInfo.payload.exp : 'Perpetua'})`
      : 'Licencia: Sin activar';
    menuTemplate.push({ label: licLabel, enabled: false });
  }

  menuTemplate.push(
    { type: 'separator' },
    {
      label: 'Abrir ventana',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.focus();
        } else if (licenseWindow && !licenseWindow.isDestroyed()) {
          licenseWindow.show();
          licenseWindow.focus();
        } else {
          openSetupWizardWindow();
        }
      }
    }
  );

  if (mode === 'servidor' || mode === 'cliente_web') {
    menuTemplate.push({
      label: 'Respaldar Base de Datos (.sql)...',
      click: () => handleBackupDialog()
    });
  }

  if (licenseManager.requiresLicenseForMode(mode)) {
    menuTemplate.push({
      label: 'Licencia de POSComandex...',
      click: () => openLicenseWindow()
    });
  }

  menuTemplate.push(
    {
      label: 'Cambiar Modo / Configuración...',
      click: () => openSetupWizardWindow()
    },
    { type: 'separator' },
    {
      label: 'Salir completamente',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  );

  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate));
}

async function handleBackupDialog() {
  try {
    const fecha = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const result = await dialog.showSaveDialog(mainWindow || undefined, {
      title: 'Guardar respaldo de base de datos',
      defaultPath: path.join(configStore.getDataPaths().backups, `respaldo_${fecha}.sql`),
      filters: [{ name: 'Archivo SQL', extensions: ['sql'] }]
    });

    if (result.canceled || !result.filePath) {
      return { ok: false, canceled: true };
    }

    await runtime.backupDatabase(result.filePath);
    dialog.showMessageBox({
      type: 'info',
      title: 'Respaldo completado',
      message: `La base de datos se respaldó correctamente en:\n${result.filePath}`
    });
    return { ok: true, filePath: result.filePath };
  } catch (err) {
    dialog.showErrorBox('Error al respaldar', err.message || 'No se pudo generar el respaldo SQL.');
    return { ok: false, message: err.message };
  }
}

function applyLoginItemSetting(cfg) {
  if (!app.isPackaged) return;
  try {
    const shouldOpen = Boolean(
      (cfg && cfg.mode === 'servidor' && cfg.server && cfg.server.openAtLogin) ||
      (cfg && cfg.mode === 'cliente_web' && cfg.cloud && cfg.cloud.openAtLogin)
    );
    app.setLoginItemSettings({ openAtLogin: shouldOpen });
  } catch (err) {
    console.warn('[Electron] No se pudo configurar inicio automático con Windows:', err.message);
  }
}

async function bootWithConfig(cfg) {
  activeConfig = cfg;

  // Validar licencia obligatoria en Modo Servidor y Modo Cliente Web (100% offline)
  try {
    if (licenseManager.requiresLicenseForMode(cfg.mode)) {
      const lic = licenseManager.validateStoredLicense();
      if (!lic.valid) {
        closeSplashWindow();
        setupTray();
        refreshTrayMenu();
        openLicenseWindow();
        return;
      }
    }
  } catch (err) {
    console.error('[Electron] Error al validar licencia:', err);
    dialog.showErrorBox('Error de licencia', err.message || 'No se pudo verificar la licencia del equipo.');
    openLicenseWindow();
    return;
  }

  applyLoginItemSetting(cfg);
  createSplashWindow();
  setupTray();

  try {
    await runtime.startForConfig(cfg, (msg) => updateSplashStatus(msg));
    closeSplashWindow();
    createMainWindow();
    refreshTrayMenu();
  } catch (err) {
    console.error('[Electron] Error al iniciar servicios:', err);
    showSplashError(err.message || 'Error desconocido al iniciar los servicios.');
  }
}

// =========================================================================
// CICLO DE VIDA DE ELECTRON
// =========================================================================
app.on('ready', () => {
  // Atajo global Ctrl+Shift+C para abrir el asistente de modo/conexión en cualquier momento
  try {
    globalShortcut.register('CommandOrControl+Shift+C', () => {
      openSetupWizardWindow();
    });
  } catch {}

  const existing = configStore.loadConfig();
  if (!existing || !existing.mode) {
    openSetupWizardWindow();
  } else {
    bootWithConfig(existing);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  } else if (process.platform !== 'darwin' && (!activeConfig || activeConfig.mode !== 'servidor' || !activeConfig.server.minimizeToTray)) {
    isQuitting = true;
    app.quit();
  }
});

let cleanupDone = false;
app.on('before-quit', async (event) => {
  isQuitting = true;
  if (!cleanupDone) {
    event.preventDefault();
    cleanupDone = true;
    try {
      globalShortcut.unregisterAll();
      await runtime.stopAll();
    } catch (err) {
      console.error('[Electron] Error al detener servicios:', err);
    } finally {
      app.quit();
    }
  }
});

app.on('activate', () => {
  if (mainWindow === null && activeConfig) {
    createMainWindow();
  }
});

// =========================================================================
// IPC: API URL DINÁMICA, INFO ESCRITORIO Y ASISTENTE DE CONFIGURACIÓN
// =========================================================================
ipcMain.on('get-api-url-sync', (event) => {
  const cfg = activeConfig || configStore.loadConfig();
  event.returnValue = configStore.getApiUrlForConfig(cfg);
});

ipcMain.handle('get-desktop-info', () => {
  const cfg = activeConfig || configStore.loadConfig();
  return {
    version: app.getVersion(),
    mode: cfg ? cfg.mode : null,
    apiUrl: configStore.getApiUrlForConfig(cfg),
    localIps: configStore.getLocalIpv4Addresses()
  };
});

function getDirectorySizeBytesSafe(dirPath) {
  let total = 0;
  if (!dirPath || !fs.existsSync(dirPath)) return 0;
  try {
    const stack = [dirPath];
    while (stack.length > 0) {
      const current = stack.pop();
      let entries;
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          try {
            total += fs.statSync(full).size;
          } catch {}
        }
      }
    }
  } catch {
    return total;
  }
  return total;
}

ipcMain.handle('get-about-info', () => {
  const os = require('os');
  const cfg = activeConfig || configStore.loadConfig();
  const mode = cfg ? cfg.mode : null;
  const dataPaths = configStore.getDataPaths();
  const lic = licenseManager.validateStoredLicense();
  const requiereLicencia = licenseManager.requiresLicenseForMode(mode);

  let diasRestantes = null;
  const esPerpetua = Boolean(lic.valid && lic.payload && !lic.payload.exp);
  if (lic.valid && lic.payload && lic.payload.exp) {
    const expDate = new Date(`${lic.payload.exp}T23:59:59`);
    if (!Number.isNaN(expDate.getTime())) {
      diasRestantes = Math.ceil((expDate.getTime() - Date.now()) / (24 * 3600 * 1000));
    }
  }

  const datosBytes = getDirectorySizeBytesSafe(dataPaths.root);
  const instalacionBytes = app.isPackaged
    ? getDirectorySizeBytesSafe(path.dirname(process.execPath))
    : 0;
  const totalBytes = datosBytes + instalacionBytes;

  return {
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron || '',
    nodeVersion: process.versions.node || '',
    platform: `${process.platform === 'win32' ? 'Windows' : process.platform} ${os.release()} (${process.arch})`,
    mode,
    apiUrl: configStore.getApiUrlForConfig(cfg),
    apiPort: mode === 'cliente_web' ? (cfg?.cloud?.apiPort || 8000) : (cfg?.server?.apiPort || 8000),
    localIps: configStore.getLocalIpv4Addresses(),
    dataPath: dataPaths.root,
    isPackaged: app.isPackaged,
    storage: {
      datosBytes,
      datosMb: Number((datosBytes / 1048576).toFixed(2)),
      instalacionBytes,
      instalacionMb: Number((instalacionBytes / 1048576).toFixed(2)),
      totalBytes,
      totalMb: Number((totalBytes / 1048576).toFixed(2))
    },
    licencia: {
      requiereLicencia,
      valid: Boolean(lic.valid),
      machineId: lic.machineId || licenseManager.getMachineId(),
      reason: lic.reason || null,
      payload: lic.payload || null,
      activatedAt: lic.activatedAt || null,
      esPerpetua,
      diasRestantes
    }
  };
});

ipcMain.handle('open-setup-wizard', () => {
  openSetupWizardWindow();
  return { ok: true };
});

ipcMain.handle('backup-database', () => handleBackupDialog());

ipcMain.handle('setup-get-config', () => {
  const cfg = configStore.loadConfig();
  return {
    version: app.getVersion(),
    localIps: configStore.getLocalIpv4Addresses(),
    config: cfg
      ? {
          mode: cfg.mode,
          server: {
            apiPort: cfg.server.apiPort,
            dbPort: cfg.server.dbPort,
            minimizeToTray: cfg.server.minimizeToTray,
            openAtLogin: cfg.server.openAtLogin
          },
          client: cfg.client,
          cloud: {
            apiPort: cfg.cloud.apiPort,
            host: cfg.cloud.host,
            port: cfg.cloud.port,
            database: cfg.cloud.database,
            username: cfg.cloud.username,
            runMigrationsOnStart: cfg.cloud.runMigrationsOnStart,
            minimizeToTray: cfg.cloud.minimizeToTray !== false,
            openAtLogin: Boolean(cfg.cloud.openAtLogin),
            hasSavedPassword: Boolean(cfg.cloud.password)
          }
        }
      : null
  };
});

ipcMain.handle('setup-test-client', (_event, payload) => {
  return runtime.testClientServerConnection(payload?.serverHost, payload?.serverPort);
});

ipcMain.handle('setup-test-cloud-db', (_event, payload) => {
  const existing = configStore.loadConfig();
  const password = payload?.password || existing?.cloud?.password || '';
  return runtime.testCloudDbConnection({ ...payload, password });
});

ipcMain.handle('setup-save-and-start', async (_event, payload) => {
  try {
    // Detener servicios previos si estaba cambiando de modo
    if (mainWindow && !mainWindow.isDestroyed()) {
      const prevQuit = isQuitting;
      isQuitting = true;
      mainWindow.destroy();
      mainWindow = null;
      isQuitting = prevQuit;
    }
    await runtime.stopAll();

    const savedCfg = configStore.saveConfigFromSetup(payload);
    activeConfig = savedCfg;

    if (setupWindow && !setupWindow.isDestroyed()) {
      setupWindow.destroy();
      setupWindow = null;
    }

    await bootWithConfig(savedCfg);
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err.message || 'No se pudo aplicar la configuración.' };
  }
});

ipcMain.on('setup-cancel', () => {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.close();
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
  }
});

ipcMain.handle('license-get-status', () => {
  return licenseManager.validateStoredLicense();
});

ipcMain.handle('license-activate', async (_event, keyStr) => {
  const result = licenseManager.activateLicense(keyStr);
  if (!result.valid) {
    return result;
  }

  const shouldBoot = !mainWindow || mainWindow.isDestroyed();
  setTimeout(async () => {
    if (licenseWindow && !licenseWindow.isDestroyed()) {
      licenseWindow.destroy();
      licenseWindow = null;
    }
    refreshTrayMenu();
    if (shouldBoot && activeConfig) {
      await bootWithConfig(activeConfig);
    }
  }, 900);

  return result;
});

ipcMain.on('license-open-setup', () => {
  openSetupWizardWindow();
  if (licenseWindow && !licenseWindow.isDestroyed()) {
    licenseWindow.destroy();
    licenseWindow = null;
  }
});

ipcMain.on('license-close', () => {
  if (licenseWindow && !licenseWindow.isDestroyed()) {
    licenseWindow.close();
  }
});

// =========================================================================
// IPC: IMPRESIÓN SILENCIOSA, LISTA DE IMPRESORAS Y APERTURA DE CAJÓN ESC/POS
// =========================================================================
async function getInstalledPrintersSafe() {
  const targetWin = (mainWindow && !mainWindow.isDestroyed()) ? mainWindow : null;
  if (targetWin) {
    try {
      return await targetWin.webContents.getPrintersAsync();
    } catch (e) {
      console.error('[Electron main] Error listing printers from mainWindow:', e);
    }
  }
  return [];
}

function sendRawBytesToWindowsPrinter(printerName, bytesArray) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ ok: false, message: 'La apertura directa de cajón vía spooler solo está disponible en Windows.' });
      return;
    }

    const { execFile } = require('child_process');
    const safePrinter = String(printerName || '').replace(/'/g, "''");
    const bytesCsv = bytesArray.map((b) => Number(b) & 0xff).join(',');

    const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class RawPrinterHelper {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFOA {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }
  [DllImport("winspool.Drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);
  [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In] DOCINFOA di);
  [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr hPrinter, byte[] pBytes, int dwCount, out int dwWritten);

  public static bool SendBytes(string printerName, byte[] bytes) {
    IntPtr hPrinter;
    if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) return false;
    try {
      DOCINFOA di = new DOCINFOA { pDocName = "POSComandex Cash Drawer", pDataType = "RAW" };
      if (!StartDocPrinter(hPrinter, 1, di)) return false;
      try {
        if (!StartPagePrinter(hPrinter)) return false;
        try {
          int written = 0;
          return WritePrinter(hPrinter, bytes, bytes.Length, out written) && written == bytes.Length;
        } finally { EndPagePrinter(hPrinter); }
      } finally { EndDocPrinter(hPrinter); }
    } finally { ClosePrinter(hPrinter); }
  }
}
"@
$bytes = [byte[]]@(${bytesCsv})
$ok = [RawPrinterHelper]::SendBytes('${safePrinter}', $bytes)
if (-not $ok) { throw "No se pudo enviar el pulso de apertura a la impresora '${safePrinter}'." }
Write-Output "OK"
`;

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { windowsHide: true, timeout: 10000 },
      (err, stdout, stderr) => {
        if (err) {
          resolve({ ok: false, message: (stderr || err.message || 'Error al abrir cajón').trim() });
        } else {
          resolve({ ok: true, printer: printerName });
        }
      }
    );
  });
}

ipcMain.handle('get-displays', () => {
  try {
    const primary = screen.getPrimaryDisplay();
    const displays = screen.getAllDisplays();
    return displays.map((d, idx) => ({
      id: String(d.id),
      label: d.label && String(d.label).trim()
        ? `${String(d.label).trim()} (${d.bounds.width}×${d.bounds.height})`
        : `Monitor ${idx + 1} (${d.bounds.width}×${d.bounds.height})`,
      isPrimary: d.id === primary.id,
      x: d.bounds.x,
      y: d.bounds.y,
      width: d.bounds.width,
      height: d.bounds.height
    }));
  } catch (err) {
    console.error('[Electron main] get-displays error:', err);
    return [];
  }
});

ipcMain.handle('open-kiosco-window', (_event, options = {}) => {
  try {
    const displays = screen.getAllDisplays();
    const primary = screen.getPrimaryDisplay();
    const requestedId = options && options.displayId ? String(options.displayId) : '';
    const targetDisplay = displays.find((d) => String(d.id) === requestedId) || primary;
    const bounds = targetDisplay.bounds;

    const targetUrl = (options && options.url && /^https?:\/\//i.test(String(options.url)))
      ? String(options.url)
      : url.format({
          pathname: path.join(__dirname, 'dist', 'sis_restaurante', 'index.html'),
          protocol: 'file:',
          slashes: true,
          query: { kiosco: '1' }
        });

    if (kioscoWindow && !kioscoWindow.isDestroyed()) {
      try {
        kioscoWindow.setKiosk(false);
        kioscoWindow.setFullScreen(false);
        kioscoWindow.setBounds({
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height
        });
        kioscoWindow.setFullScreen(true);
        kioscoWindow.setKiosk(true);
      } catch (e) {
        console.warn('[Electron main] move kioscoWindow warning:', e.message);
      }
      kioscoWindow.show();
      kioscoWindow.focus();
      return { ok: true };
    }

    kioscoWindow = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      fullscreen: true,
      kiosk: true,
      autoHideMenuBar: true,
      icon: getAppIcon(),
      title: 'Checador de Personal — POSComandex',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js')
      }
    });

    kioscoWindow.loadURL(targetUrl);
    kioscoWindow.on('closed', () => {
      kioscoWindow = null;
    });

    return { ok: true };
  } catch (err) {
    console.error('[Electron main] open-kiosco-window error:', err);
    return { ok: false, message: err.message || 'No se pudo abrir la ventana del Checador.' };
  }
});

ipcMain.handle('close-kiosco-window', () => {
  try {
    if (kioscoWindow && !kioscoWindow.isDestroyed()) {
      kioscoWindow.setKiosk(false);
      kioscoWindow.setFullScreen(false);
      kioscoWindow.close();
      kioscoWindow = null;
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err.message || 'Error al cerrar Checador.' };
  }
});

ipcMain.handle('open-pos-window', (_event, options = {}) => {
  try {
    const displays = screen.getAllDisplays();
    const primary = screen.getPrimaryDisplay();
    const requestedId = options && options.displayId ? String(options.displayId) : '';
    const targetDisplay = displays.find((d) => String(d.id) === requestedId) || primary;
    const bounds = targetDisplay.bounds;

    const targetUrl = (options && options.url && /^https?:\/\//i.test(String(options.url)))
      ? String(options.url)
      : url.format({
          pathname: path.join(__dirname, 'dist', 'sis_restaurante', 'index.html'),
          protocol: 'file:',
          slashes: true,
          query: { pos: '1' }
        });

    if (posWindow && !posWindow.isDestroyed()) {
      try {
        posWindow.setFullScreen(false);
        posWindow.setBounds({
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height
        });
        posWindow.setFullScreen(true);
      } catch (e) {
        console.warn('[Electron main] move posWindow warning:', e.message);
      }
      posWindow.show();
      posWindow.focus();
      return { ok: true };
    }

    posWindow = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      fullscreen: true,
      autoHideMenuBar: true,
      icon: getAppIcon(),
      title: 'Punto de Venta — POSComandex',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js')
      }
    });

    posWindow.loadURL(targetUrl);
    posWindow.on('closed', () => {
      posWindow = null;
    });

    return { ok: true };
  } catch (err) {
    console.error('[Electron main] open-pos-window error:', err);
    return { ok: false, message: err.message || 'No se pudo abrir la ventana de Punto de Venta.' };
  }
});

ipcMain.handle('close-pos-window', () => {
  try {
    if (posWindow && !posWindow.isDestroyed()) {
      posWindow.setFullScreen(false);
      posWindow.close();
      posWindow = null;
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err.message || 'Error al cerrar Punto de Venta.' };
  }
});

ipcMain.handle('get-printers', async () => {
  const printers = await getInstalledPrintersSafe();
  return printers.map((p) => ({
    name: p.name,
    displayName: p.displayName || p.name,
    isDefault: Boolean(p.isDefault),
    status: p.status
  }));
});

ipcMain.handle('open-cash-drawer', async (_event, options = {}) => {
  try {
    const printers = await getInstalledPrintersSafe();
    const requestedName = options && options.deviceName ? String(options.deviceName).trim() : '';
    let targetPrinter = '';

    if (requestedName && printers.some((p) => p.name === requestedName)) {
      targetPrinter = requestedName;
    } else {
      const def = printers.find((p) => p.isDefault) || printers[0];
      targetPrinter = def ? def.name : requestedName;
    }

    if (!targetPrinter) {
      return { ok: false, message: 'No se encontró ninguna impresora instalada en Windows para abrir el cajón.' };
    }

    // ESC p m t1 t2 (m = 0 para Pin 2 estándar, m = 1 para Pin 5 alternativo)
    const pinSelector = Number(options && options.pin) === 5 ? 0x01 : 0x00;
    const escPosPulse = [0x1B, 0x70, pinSelector, 0x19, 0xFA];

    return await sendRawBytesToWindowsPrinter(targetPrinter, escPosPulse);
  } catch (err) {
    console.error('[Electron main] open-cash-drawer error:', err);
    return { ok: false, message: err.message || 'Error inesperado al abrir el cajón.' };
  }
});

ipcMain.on('print-silent', (_event, payload) => {
  const htmlContent = typeof payload === 'string' ? payload : String(payload?.html || '');
  const requestedDeviceName = (typeof payload === 'object' && payload && payload.deviceName)
    ? String(payload.deviceName).trim()
    : '';

  if (!htmlContent) return;
  console.log('[Electron main] print-silent event received. HTML Content length:', htmlContent.length, 'device:', requestedDeviceName || '(default)');

  let workerWindow = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  workerWindow.loadURL('about:blank');

  workerWindow.webContents.on('did-finish-load', () => {
    workerWindow.webContents.executeJavaScript(`
      document.open();
      document.write(${JSON.stringify(htmlContent)});
      document.close();
    `).then(() => {
      // Breve espera para asegurar que cargue el logo remoto/local antes de imprimir
      setTimeout(async () => {
        if (!workerWindow || workerWindow.isDestroyed()) return;

        const printOpts = {
          silent: true,
          printBackground: true,
          margins: { marginType: 'none' }
        };

        if (requestedDeviceName) {
          try {
            const printers = await workerWindow.webContents.getPrintersAsync();
            if (printers.some((p) => p.name === requestedDeviceName)) {
              printOpts.deviceName = requestedDeviceName;
            } else {
              console.warn(`[Electron main] Impresora "${requestedDeviceName}" no encontrada; usando predeterminada.`);
            }
          } catch (e) {
            console.warn('[Electron main] No se pudo verificar impresora solicitada:', e.message);
          }
        }

        if (!workerWindow || workerWindow.isDestroyed()) return;
        workerWindow.webContents.print(printOpts, (success, failureReason) => {
          if (!success) {
            console.error('[Electron main] Silent print failure reason:', failureReason);
          }
          if (workerWindow && !workerWindow.isDestroyed()) {
            workerWindow.close();
          }
          workerWindow = null;
        });
      }, 250);
    }).catch((err) => {
      console.error('[Electron main] Error writing HTML content to workerWindow:', err);
      if (workerWindow && !workerWindow.isDestroyed()) {
        workerWindow.close();
      }
      workerWindow = null;
    });
  });

  workerWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error('[Electron main] workerWindow failed to load blank page:', errorCode, errorDescription);
    if (workerWindow && !workerWindow.isDestroyed()) {
      workerWindow.close();
    }
    workerWindow = null;
  });
});
