const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { app, safeStorage } = require('electron');

const CONFIG_FILENAME = 'desktop-config.json';
const VERSION_FILENAME = 'version.txt';

function getDataPaths() {
  const userData = app.getPath('userData');
  return {
    root: userData,
    configFile: path.join(userData, CONFIG_FILENAME),
    versionFile: path.join(userData, VERSION_FILENAME),
    dbData: path.join(userData, 'db-data'),
    storage: path.join(userData, 'storage'),
    uploads: path.join(userData, 'uploads'),
    backups: path.join(userData, 'backups'),
    nginxTemp: path.join(userData, 'nginx-runtime'),
    logs: path.join(userData, 'desktop-logs')
  };
}

function ensureDataDirectories() {
  const p = getDataPaths();
  const dirs = [
    p.root,
    p.dbData,
    p.storage,
    path.join(p.storage, 'app'),
    path.join(p.storage, 'app', 'public'),
    path.join(p.storage, 'framework'),
    path.join(p.storage, 'framework', 'cache'),
    path.join(p.storage, 'framework', 'cache', 'data'),
    path.join(p.storage, 'framework', 'sessions'),
    path.join(p.storage, 'framework', 'testing'),
    path.join(p.storage, 'framework', 'views'),
    path.join(p.storage, 'logs'),
    p.uploads,
    path.join(p.uploads, 'productos'),
    path.join(p.uploads, 'sistema'),
    p.backups,
    p.nginxTemp,
    path.join(p.nginxTemp, 'logs'),
    path.join(p.nginxTemp, 'temp'),
    p.logs
  ];

  for (const d of dirs) {
    if (!fs.existsSync(d)) {
      fs.mkdirSync(d, { recursive: true });
    }
  }

  return p;
}

function encryptSecret(plainText) {
  if (!plainText) return '';
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return 'enc:' + safeStorage.encryptString(String(plainText)).toString('base64');
    }
  } catch (err) {
    console.warn('[config-store] safeStorage no disponible, usando fallback base64:', err.message);
  }
  return 'b64:' + Buffer.from(String(plainText), 'utf8').toString('base64');
}

function decryptSecret(stored) {
  if (!stored) return '';
  try {
    if (stored.startsWith('enc:') && safeStorage && safeStorage.isEncryptionAvailable()) {
      const buf = Buffer.from(stored.slice(4), 'base64');
      return safeStorage.decryptString(buf);
    }
    if (stored.startsWith('b64:')) {
      return Buffer.from(stored.slice(4), 'base64').toString('utf8');
    }
  } catch (err) {
    console.error('[config-store] Error al descifrar secreto:', err.message);
    return '';
  }
  return stored;
}

function generateRandomPassword(bytes = 20) {
  return crypto.randomBytes(bytes).toString('hex');
}

function generateLaravelAppKey() {
  return 'base64:' + crypto.randomBytes(32).toString('base64');
}

function loadRawConfig() {
  const { configFile } = getDataPaths();
  if (!fs.existsSync(configFile)) {
    return null;
  }
  try {
    const content = fs.readFileSync(configFile, 'utf8');
    return JSON.parse(content);
  } catch (err) {
    console.error('[config-store] Error leyendo desktop-config.json:', err.message);
    return null;
  }
}

function saveRawConfig(cfg) {
  const paths = ensureDataDirectories();
  fs.writeFileSync(paths.configFile, JSON.stringify(cfg, null, 2), 'utf8');
}

function loadConfig() {
  const raw = loadRawConfig();
  if (!raw) return null;

  return {
    mode: raw.mode, // 'servidor' | 'cliente' | 'cliente_web'
    appKey: decryptSecret(raw.appKeyEnc) || generateLaravelAppKey(),
    server: {
      apiPort: Number(raw.server?.apiPort) || 8000,
      dbPort: Number(raw.server?.dbPort) || 3307,
      dbName: raw.server?.dbName || 'restaurante',
      dbUser: raw.server?.dbUser || 'restaurante_app',
      dbPassword: decryptSecret(raw.server?.dbPasswordEnc),
      rootPassword: decryptSecret(raw.server?.rootPasswordEnc),
      dbInitialized: Boolean(raw.server?.dbInitialized),
      minimizeToTray: raw.server?.minimizeToTray !== false,
      openAtLogin: Boolean(raw.server?.openAtLogin)
    },
    client: {
      serverHost: raw.client?.serverHost || '192.168.1.100',
      serverPort: Number(raw.client?.serverPort) || 8000
    },
    cloud: {
      apiPort: Number(raw.cloud?.apiPort) || 8000,
      host: raw.cloud?.host || '',
      port: Number(raw.cloud?.port) || 3306,
      database: raw.cloud?.database || '',
      username: raw.cloud?.username || '',
      password: decryptSecret(raw.cloud?.passwordEnc),
      runMigrationsOnStart: raw.cloud?.runMigrationsOnStart !== false,
      minimizeToTray: raw.cloud?.minimizeToTray !== false,
      openAtLogin: Boolean(raw.cloud?.openAtLogin)
    }
  };
}

/**
 * Guarda configuración recibida del asistente preservando credenciales autogeneradas previas
 * del modo servidor (si ya existían) y cifrando todas las contraseñas con safeStorage.
 */
function saveConfigFromSetup(input) {
  const existingRaw = loadRawConfig() || {};
  const existingServer = existingRaw.server || {};
  const existingCloud = existingRaw.cloud || {};

  const appKeyEnc = existingRaw.appKeyEnc || encryptSecret(generateLaravelAppKey());

  // Preservar contraseñas autogeneradas de MariaDB local si ya existen
  const dbPasswordEnc = existingServer.dbPasswordEnc || encryptSecret(generateRandomPassword(18));
  const rootPasswordEnc = existingServer.rootPasswordEnc || encryptSecret(generateRandomPassword(20));

  // Para modo cliente_web, conservar contraseña previa si el usuario no la reescribió al editar
  let cloudPasswordEnc = existingCloud.passwordEnc || '';
  if (input.cloud && typeof input.cloud.password === 'string' && input.cloud.password.length > 0) {
    cloudPasswordEnc = encryptSecret(input.cloud.password);
  }

  const toSave = {
    mode: input.mode,
    appKeyEnc,
    updatedAt: new Date().toISOString(),
    server: {
      apiPort: Number(input.server?.apiPort) || Number(existingServer.apiPort) || 8000,
      dbPort: Number(input.server?.dbPort) || Number(existingServer.dbPort) || 3307,
      dbName: existingServer.dbName || 'restaurante',
      dbUser: existingServer.dbUser || 'restaurante_app',
      dbPasswordEnc,
      rootPasswordEnc,
      dbInitialized: Boolean(existingServer.dbInitialized),
      minimizeToTray: input.server?.minimizeToTray !== undefined ? Boolean(input.server.minimizeToTray) : true,
      openAtLogin: input.server?.openAtLogin !== undefined ? Boolean(input.server.openAtLogin) : Boolean(existingServer.openAtLogin)
    },
    client: {
      serverHost: (input.client?.serverHost || existingRaw.client?.serverHost || '').trim(),
      serverPort: Number(input.client?.serverPort) || Number(existingRaw.client?.serverPort) || 8000
    },
    cloud: {
      apiPort: Number(input.cloud?.apiPort) || Number(existingCloud.apiPort) || 8000,
      host: (input.cloud?.host || existingCloud.host || '').trim(),
      port: Number(input.cloud?.port) || Number(existingCloud.port) || 3306,
      database: (input.cloud?.database || existingCloud.database || '').trim(),
      username: (input.cloud?.username || existingCloud.username || '').trim(),
      passwordEnc: cloudPasswordEnc,
      runMigrationsOnStart: input.cloud?.runMigrationsOnStart !== false,
      minimizeToTray: input.cloud?.minimizeToTray !== undefined ? Boolean(input.cloud.minimizeToTray) : (existingCloud.minimizeToTray !== false),
      openAtLogin: input.cloud?.openAtLogin !== undefined ? Boolean(input.cloud.openAtLogin) : Boolean(existingCloud.openAtLogin)
    }
  };

  saveRawConfig(toSave);
  return loadConfig();
}

function markLocalDbInitialized() {
  const raw = loadRawConfig();
  if (!raw) return;
  raw.server = raw.server || {};
  raw.server.dbInitialized = true;
  saveRawConfig(raw);
}

function getLastAppliedVersion() {
  const { versionFile } = getDataPaths();
  if (!fs.existsSync(versionFile)) return null;
  try {
    return fs.readFileSync(versionFile, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

function setLastAppliedVersion(version) {
  const { versionFile } = ensureDataDirectories();
  fs.writeFileSync(versionFile, String(version || ''), 'utf8');
}

function getApiUrlForConfig(cfg) {
  if (!cfg) return 'http://127.0.0.1:8000/api/';
  if (cfg.mode === 'cliente') {
    const host = (cfg.client.serverHost || '127.0.0.1').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = cfg.client.serverPort || 8000;
    return `http://${host}:${port}/api/`;
  }
  if (cfg.mode === 'cliente_web') {
    const port = cfg.cloud.apiPort || 8000;
    return `http://127.0.0.1:${port}/api/`;
  }
  const port = cfg.server.apiPort || 8000;
  return `http://127.0.0.1:${port}/api/`;
}

function getLocalIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

module.exports = {
  getDataPaths,
  ensureDataDirectories,
  loadConfig,
  saveConfigFromSetup,
  markLocalDbInitialized,
  getLastAppliedVersion,
  setLastAppliedVersion,
  getApiUrlForConfig,
  getLocalIpv4Addresses
};
