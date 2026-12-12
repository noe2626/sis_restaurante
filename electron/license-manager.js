const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { safeStorage } = require('electron');
const configStore = require('./config-store');
const PUBLIC_KEY_PEM = require('./license-public-key');

const LICENSE_PREFIX = 'POSC1';
const LICENSE_FILE_NAME = 'license.dat';

let cachedMachineId = null;

function fromBase64Url(str) {
  let b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  return Buffer.from(b64, 'base64');
}

function readWindowsMachineGuid() {
  if (process.platform !== 'win32') return null;
  try {
    const out = execFileSync(
      'reg',
      ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
      { encoding: 'utf8', windowsHide: true, timeout: 4000 }
    );
    const match = out.match(/MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]+)/i);
    if (match && match[1]) {
      return match[1].trim().toLowerCase();
    }
  } catch (err) {
    console.warn('[license] No se pudo leer MachineGuid de Windows:', err.message);
  }
  return null;
}

/**
 * Genera un Código de Equipo estable ligado al equipo Windows actual.
 * Formato amigable para compartir por WhatsApp: PCX-XXXX-XXXX-XXXX-XXXX
 */
function getMachineId() {
  if (cachedMachineId) return cachedMachineId;

  const winGuid = readWindowsMachineGuid();
  let rawSource = winGuid;

  if (!rawSource) {
    const cpuModel = (os.cpus() && os.cpus()[0] && os.cpus()[0].model) || 'cpu';
    rawSource = `${os.hostname()}|${cpuModel}|${os.totalmem()}|${process.platform}|${process.arch}`;
  }

  const hash = crypto
    .createHash('sha256')
    .update(`POSComandex-HWID-v1:${rawSource}`)
    .digest('hex')
    .toUpperCase()
    .slice(0, 16);

  cachedMachineId = `PCX-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}`;
  return cachedMachineId;
}

function getLicenseFilePath() {
  const paths = configStore.getDataPaths();
  const dir = paths.root;
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, LICENSE_FILE_NAME);
}

function encryptText(plain) {
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return 'enc:' + safeStorage.encryptString(plain).toString('base64');
    }
  } catch (err) {
    console.warn('[license] safeStorage no disponible al guardar:', err.message);
  }
  return 'b64:' + Buffer.from(plain, 'utf8').toString('base64');
}

function decryptText(stored) {
  const raw = String(stored || '').trim();
  if (!raw) return null;
  try {
    if (raw.startsWith('enc:') && safeStorage && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(raw.slice(4), 'base64'));
    }
    if (raw.startsWith('b64:')) {
      return Buffer.from(raw.slice(4), 'base64').toString('utf8');
    }
    return raw;
  } catch (err) {
    console.warn('[license] No se pudo descifrar archivo de licencia:', err.message);
    return null;
  }
}

/**
 * Verifica criptográficamente una clave POSC1.<payload>.<firma> contra la clave pública Ed25519
 * y el Código de Equipo esperado.
 */
function verifyLicenseKey(keyStr, expectedMachineId = getMachineId()) {
  const cleaned = String(keyStr || '').replace(/\s+/g, '').trim();
  if (!cleaned) {
    return { valid: false, reason: 'Ingresa una clave de activación.' };
  }

  const parts = cleaned.split('.');
  if (parts.length !== 3 || parts[0] !== LICENSE_PREFIX) {
    return { valid: false, reason: 'El formato de la clave de activación no es válido.' };
  }

  const [, payloadB64, sigB64] = parts;

  let sigOk = false;
  try {
    const sigBuf = fromBase64Url(sigB64);
    sigOk = crypto.verify(null, Buffer.from(payloadB64, 'utf8'), PUBLIC_KEY_PEM, sigBuf);
  } catch {
    sigOk = false;
  }

  if (!sigOk) {
    return { valid: false, reason: 'La firma de la licencia es inválida o fue alterada.' };
  }

  let payload = null;
  try {
    payload = JSON.parse(fromBase64Url(payloadB64).toString('utf8'));
  } catch {
    return { valid: false, reason: 'No se pudo leer el contenido de la licencia.' };
  }

  if (!payload || payload.v !== 1 || payload.app !== 'POSComandex') {
    return { valid: false, reason: 'Esta licencia no corresponde a POSComandex.' };
  }

  const expected = String(expectedMachineId || '').trim().toUpperCase();
  const tokenMid = String(payload.mid || '').trim().toUpperCase();
  if (!tokenMid || tokenMid !== expected) {
    return {
      valid: false,
      reason: `Esta licencia pertenece a otro equipo (${tokenMid || 'desconocido'}) y no coincide con este equipo (${expected}).`
    };
  }

  if (payload.exp) {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (todayIso > String(payload.exp)) {
      return {
        valid: false,
        reason: `La licencia venció el ${payload.exp}. Solicita una renovación a tu proveedor.`
      };
    }
  }

  return { valid: true, cleanedKey: cleaned, payload };
}

function writeStoredRecord(record) {
  const filePath = getLicenseFilePath();
  const encoded = encryptText(JSON.stringify(record));
  fs.writeFileSync(filePath, encoded, 'utf8');
}

function readStoredRecord() {
  const filePath = getLicenseFilePath();
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const plain = decryptText(raw);
  if (!plain) return null;
  try {
    return JSON.parse(plain);
  } catch {
    return null;
  }
}

/**
 * Valida y guarda una nueva clave de activación en %APPDATA%\poscomandex\license.dat.
 */
function activateLicense(keyStr) {
  const machineId = getMachineId();
  const check = verifyLicenseKey(keyStr, machineId);
  if (!check.valid) {
    return { valid: false, machineId, reason: check.reason };
  }

  const nowMs = Date.now();
  const record = {
    key: check.cleanedKey,
    activatedAt: new Date(nowMs).toISOString(),
    lastSeenMs: nowMs
  };
  writeStoredRecord(record);

  return {
    valid: true,
    machineId,
    payload: check.payload,
    activatedAt: record.activatedAt
  };
}

/**
 * Valida la licencia almacenada actualmente en esta PC.
 */
function validateStoredLicense() {
  const machineId = getMachineId();
  const record = readStoredRecord();
  if (!record || !record.key) {
    return {
      valid: false,
      machineId,
      reason: 'Este equipo aún no cuenta con una licencia activada de POSComandex.'
    };
  }

  const check = verifyLicenseKey(record.key, machineId);
  if (!check.valid) {
    return { valid: false, machineId, reason: check.reason };
  }

  // Protección anti-retroceso de reloj si la licencia tiene fecha de vencimiento
  const nowMs = Date.now();
  if (check.payload.exp && record.lastSeenMs && (nowMs + 24 * 3600 * 1000) < Number(record.lastSeenMs)) {
    return {
      valid: false,
      machineId,
      reason: 'Se detectó un retroceso en la fecha del sistema. Corrige la fecha de Windows para continuar.'
    };
  }

  // Avanzar marca de último uso
  if (!record.lastSeenMs || nowMs > Number(record.lastSeenMs)) {
    try {
      record.lastSeenMs = nowMs;
      writeStoredRecord(record);
    } catch {
      // No bloquear arranque si no se pudo actualizar timestamp
    }
  }

  return {
    valid: true,
    machineId,
    payload: check.payload,
    activatedAt: record.activatedAt || null
  };
}

/**
 * Determina si el modo seleccionado requiere licencia local en esta PC.
 * - Modo Servidor y Cliente Web: SÍ requieren licencia local.
 * - Modo Cliente (LAN): NO requiere licencia propia (se conecta al Servidor licenciado).
 */
function requiresLicenseForMode(mode) {
  return mode === 'servidor' || mode === 'cliente_web';
}

module.exports = {
  getMachineId,
  verifyLicenseKey,
  activateLicense,
  validateStoredLicense,
  requiresLicenseForMode
};
