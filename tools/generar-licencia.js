#!/usr/bin/env node
/**
 * Herramienta privada de generación de licencias offline (Ed25519) para POSComandex.
 *
 * IMPORTANTE:
 *   - La clave privada se guarda en: sis_restaurante/licencias-privado/private.pem
 *   - Esa carpeta está en .gitignore y NO se incluye en el instalador .exe.
 *   - Haz respaldo seguro de private.pem (USB / gestor de contraseñas) para poder seguir
 *     generando licencias si cambias o formateas tu PC de desarrollo.
 *
 * USO:
 *   1) Inicializar claves (solo la primera vez):
 *        node tools/generar-licencia.js --init
 *
 *   2) Generar licencia por consola (pago único / perpetua):
 *        node tools/generar-licencia.js --equipo PCX-XXXX-XXXX-XXXX-XXXX --cliente "Tacos El Primo"
 *
 *      (Opcional con fecha de vencimiento):
 *        node tools/generar-licencia.js --equipo PCX-XXXX-XXXX-XXXX-XXXX --cliente "Demo" --expira 2027-01-31
 *
 *   3) Abrir interfaz visual en el navegador local:
 *        node tools/generar-licencia.js --ui
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { exec } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const privateDir = path.join(projectRoot, 'licencias-privado');
const privateKeyPath = path.join(privateDir, 'private.pem');
const publicKeyPemPath = path.join(privateDir, 'public.pem');
const registryPath = path.join(privateDir, 'registro-licencias.json');
const electronPublicKeyJsPath = path.join(projectRoot, 'electron', 'license-public-key.js');

const LICENSE_PREFIX = 'POSC1';

function normalizeMachineId(raw) {
  return String(raw || '').trim().toUpperCase();
}

function isValidMachineId(mid) {
  return /^PCX-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(mid);
}

function toBase64Url(bufOrStr) {
  const buf = Buffer.isBuffer(bufOrStr) ? bufOrStr : Buffer.from(String(bufOrStr), 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function initKeyPair(force = false) {
  fs.mkdirSync(privateDir, { recursive: true });

  if (fs.existsSync(privateKeyPath) && !force) {
    console.log('[OK] Ya existe una clave privada en:', privateKeyPath);
    if (fs.existsSync(publicKeyPemPath)) {
      writeElectronPublicKey(fs.readFileSync(publicKeyPemPath, 'utf8'));
    }
    return;
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  fs.writeFileSync(privateKeyPath, privateKey, { encoding: 'utf8', mode: 0o600 });
  fs.writeFileSync(publicKeyPemPath, publicKey, 'utf8');
  writeElectronPublicKey(publicKey);

  console.log('==============================================================');
  console.log(' Par de claves Ed25519 generado correctamente.');
  console.log(' Clave PRIVADA (NO COMPARTIR):', privateKeyPath);
  console.log(' Clave PÚBLICA integrada en:  ', electronPublicKeyJsPath);
  console.log(' IMPORTANTE: Guarda una copia de seguridad de private.pem.');
  console.log('==============================================================');
}

function writeElectronPublicKey(publicPem) {
  fs.mkdirSync(path.dirname(electronPublicKeyJsPath), { recursive: true });
  const content = `// Clave pública Ed25519 para verificar licencias offline de POSComandex.
// Archivo seguro para distribuir dentro del instalador (no permite crear claves).
module.exports = ${JSON.stringify(publicPem)};
`;
  fs.writeFileSync(electronPublicKeyJsPath, content, 'utf8');
}

function loadPrivateKey() {
  if (!fs.existsSync(privateKeyPath)) {
    throw new Error(
      `No se encontró la clave privada en ${privateKeyPath}.\n` +
      'Ejecuta primero: node tools/generar-licencia.js --init'
    );
  }
  return fs.readFileSync(privateKeyPath, 'utf8');
}

function loadRegistry() {
  try {
    if (!fs.existsSync(registryPath)) return [];
    const parsed = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRegistryEntry(entry) {
  fs.mkdirSync(privateDir, { recursive: true });
  const list = loadRegistry();
  list.unshift(entry);
  fs.writeFileSync(registryPath, JSON.stringify(list, null, 2), 'utf8');
}

function generateLicense({ machineId, cliente, expira = null, notas = '' }) {
  const mid = normalizeMachineId(machineId);
  const cli = String(cliente || '').trim();

  if (!isValidMachineId(mid)) {
    throw new Error('Código de Equipo inválido. Debe tener el formato PCX-XXXX-XXXX-XXXX-XXXX.');
  }
  if (cli.length < 2) {
    throw new Error('Ingresa el nombre del cliente o restaurante (mínimo 2 caracteres).');
  }

  let expClean = null;
  if (expira && String(expira).trim() !== '') {
    const s = String(expira).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      throw new Error('La fecha de vencimiento debe tener formato AAAA-MM-DD (o dejarse vacía para perpetua).');
    }
    expClean = s;
  }

  const privateKeyPem = loadPrivateKey();
  const today = new Date().toISOString().slice(0, 10);

  const payload = {
    v: 1,
    app: 'POSComandex',
    mid,
    cli,
    exp: expClean,
    iat: today
  };

  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signature = crypto.sign(null, Buffer.from(payloadB64, 'utf8'), privateKeyPem);
  const sigB64 = toBase64Url(signature);
  const licenseKey = `${LICENSE_PREFIX}.${payloadB64}.${sigB64}`;

  const record = {
    fechaEmision: new Date().toISOString(),
    cliente: cli,
    machineId: mid,
    tipo: expClean ? `Vence ${expClean}` : 'Perpetua (Pago único)',
    expira: expClean,
    notas: String(notas || '').trim(),
    clave: licenseKey
  };
  saveRegistryEntry(record);

  return { payload, licenseKey, record };
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--init') args.init = true;
    else if (a === '--force') args.force = true;
    else if (a === '--ui') args.ui = true;
    else if (a === '--list') args.list = true;
    else if (a === '--equipo' || a === '-e') args.equipo = argv[++i];
    else if (a === '--cliente' || a === '-c') args.cliente = argv[++i];
    else if (a === '--expira' || a === '-x') args.expira = argv[++i];
    else if (a === '--notas' || a === '-n') args.notas = argv[++i];
    else if (a === '--port' || a === '-p') args.port = Number(argv[++i]) || 4789;
    else if (a === '--help' || a === '-h') args.help = true;
  }
  return args;
}

function startUiServer(port = 4789) {
  loadPrivateKey(); // Asegura que exista private.pem

  const htmlPage = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Generador de Licencias — POSComandex (Privado)</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0f172a;
      color: #e2e8f0;
      padding: 28px 18px;
    }
    .wrap { max-width: 860px; margin: 0 auto; }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 14px;
      padding: 24px;
      margin-bottom: 20px;
      box-shadow: 0 12px 30px rgba(0,0,0,0.3);
    }
    h1 { margin: 0 0 6px; font-size: 22px; color: #fff; }
    .sub { color: #94a3b8; font-size: 13px; margin: 0 0 20px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    @media (max-width: 680px) { .grid { grid-template-columns: 1fr; } }
    label { display: block; font-size: 12px; font-weight: 600; color: #cbd5e1; margin-bottom: 6px; }
    input, textarea {
      width: 100%;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #475569;
      background: #0f172a;
      color: #f8fafc;
      font-size: 14px;
    }
    input:focus, textarea:focus { outline: none; border-color: #38bdf8; }
    .mono { font-family: Consolas, Monaco, monospace; letter-spacing: 0.4px; }
    .btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 10px 18px; border-radius: 8px; border: 0;
      font-weight: 600; font-size: 14px; cursor: pointer;
    }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-primary:hover { background: #1d4ed8; }
    .btn-success { background: #16a34a; color: #fff; }
    .btn-success:hover { background: #15803d; }
    .btn-sm { padding: 6px 10px; font-size: 12px; }
    .result-box {
      display: none;
      margin-top: 18px;
      padding: 16px;
      border-radius: 10px;
      background: #052e16;
      border: 1px solid #15803d;
    }
    .result-box textarea {
      background: #022c22;
      border-color: #16a34a;
      color: #dcfce7;
      font-size: 12px;
      min-height: 76px;
      margin: 8px 0 12px;
    }
    .err {
      display: none;
      margin-top: 14px;
      padding: 12px;
      border-radius: 8px;
      background: #450a0a;
      border: 1px solid #dc2626;
      color: #fecaca;
      font-size: 13px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 8px; border-bottom: 1px solid #334155; text-align: left; }
    th { color: #94a3b8; font-weight: 600; }
    .badge {
      display: inline-block; padding: 3px 8px; border-radius: 999px;
      font-size: 11px; font-weight: 600; background: #1e3a8a; color: #bfdbfe;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Generador Privado de Licencias — POSComandex</h1>
      <p class="sub">Herramienta local (127.0.0.1). Firma licencias offline con Ed25519 ligadas al Código de Equipo del cliente.</p>

      <div class="grid">
        <div>
          <label for="machineId">Código de Equipo del cliente *</label>
          <input id="machineId" class="mono" placeholder="PCX-XXXX-XXXX-XXXX-XXXX" autocomplete="off">
        </div>
        <div>
          <label for="cliente">Nombre del Restaurante / Cliente *</label>
          <input id="cliente" placeholder="Ej. Tacos El Primo - Sucursal Centro" autocomplete="off">
        </div>
        <div>
          <label for="expira">Fecha de vencimiento (vacío = Perpetua / Pago único)</label>
          <input id="expira" type="date">
        </div>
        <div>
          <label for="notas">Notas internas (opcional)</label>
          <input id="notas" placeholder="Ej. Pagado transferencia, contacto WhatsApp...">
        </div>
      </div>

      <div style="margin-top: 16px;">
        <button class="btn btn-primary" onclick="generar()">Generar Clave de Activación</button>
      </div>

      <div id="errBox" class="err"></div>

      <div id="resultBox" class="result-box">
        <strong style="color:#86efac;">Clave generada correctamente:</strong>
        <textarea id="claveOut" class="mono" readonly></textarea>
        <button class="btn btn-success btn-sm" onclick="copiarClave()">Copiar clave para WhatsApp</button>
        <span id="copyOk" style="margin-left:10px; font-size:12px; color:#86efac; display:none;">¡Copiada!</span>
      </div>
    </div>

    <div class="card">
      <h1 style="font-size:17px; margin-bottom:12px;">Historial de licencias emitidas (local)</h1>
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Código de Equipo</th>
              <th>Tipo</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody id="histBody"></tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    async function cargarHistorial() {
      const res = await fetch('/api/historial');
      const data = await res.json();
      const tbody = document.getElementById('histBody');
      if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="color:#64748b; text-align:center;">Aún no has generado licencias.</td></tr>';
        return;
      }
      tbody.innerHTML = data.map((item, idx) => \`
        <tr>
          <td>\${new Date(item.fechaEmision).toLocaleString()}</td>
          <td><strong>\${esc(item.cliente)}</strong>\${item.notas ? '<br><small style="color:#94a3b8;">' + esc(item.notas) + '</small>' : ''}</td>
          <td class="mono">\${esc(item.machineId)}</td>
          <td><span class="badge">\${esc(item.tipo)}</span></td>
          <td><button class="btn btn-primary btn-sm" onclick="copiarTexto(\${idx})">Copiar clave</button></td>
        </tr>
      \`).join('');
      window.__hist = data;
    }

    function esc(s) {
      return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    async function generar() {
      const errBox = document.getElementById('errBox');
      const resultBox = document.getElementById('resultBox');
      errBox.style.display = 'none';
      resultBox.style.display = 'none';

      const body = {
        machineId: document.getElementById('machineId').value.trim(),
        cliente: document.getElementById('cliente').value.trim(),
        expira: document.getElementById('expira').value.trim() || null,
        notas: document.getElementById('notas').value.trim()
      };

      const res = await fetch('/api/generar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!data.success) {
        errBox.textContent = data.message || 'Error generando licencia';
        errBox.style.display = 'block';
        return;
      }

      document.getElementById('claveOut').value = data.licenseKey;
      resultBox.style.display = 'block';
      document.getElementById('copyOk').style.display = 'none';
      cargarHistorial();
    }

    function copiarClave() {
      const txt = document.getElementById('claveOut').value;
      navigator.clipboard.writeText(txt).then(() => {
        const ok = document.getElementById('copyOk');
        ok.style.display = 'inline';
        setTimeout(() => { ok.style.display = 'none'; }, 2000);
      });
    }

    function copiarTexto(idx) {
      const item = window.__hist && window.__hist[idx];
      if (!item) return;
      navigator.clipboard.writeText(item.clave).then(() => {
        alert('Clave de "' + item.cliente + '" copiada al portapapeles.');
      });
    }

    cargarHistorial();
  </script>
</body>
</html>`;

  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(htmlPage);
      return;
    }

    if (req.method === 'GET' && req.url === '/api/historial') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(loadRegistry()));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/generar') {
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(raw || '{}');
          const out = generateLicense(payload);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: true, licenseKey: out.licenseKey, record: out.record }));
        } catch (err) {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, message: err.message }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}`;
    console.log(`Generador de Licencias POSComandex abierto en: ${url}`);
    console.log('Presiona Ctrl+C para cerrar.');
    if (process.platform === 'win32') {
      exec(`start "" "${url}"`);
    }
  });
}

function main() {
  const args = parseCliArgs(process.argv.slice(2));

  if (args.help) {
    console.log(`Uso:
  node tools/generar-licencia.js --init
  node tools/generar-licencia.js --ui
  node tools/generar-licencia.js --equipo PCX-XXXX-XXXX-XXXX-XXXX --cliente "Nombre Restaurante" [--expira AAAA-MM-DD] [--notas "..."]
  node tools/generar-licencia.js --list`);
    return;
  }

  if (args.init) {
    initKeyPair(!!args.force);
    return;
  }

  if (args.list) {
    const list = loadRegistry();
    if (!list.length) {
      console.log('No hay licencias registradas aún.');
      return;
    }
    for (const item of list) {
      console.log(`- [${item.fechaEmision.slice(0, 10)}] ${item.cliente} | ${item.machineId} | ${item.tipo}`);
    }
    return;
  }

  if (args.ui) {
    startUiServer(args.port || 4789);
    return;
  }

  if (args.equipo && args.cliente) {
    const { licenseKey, record } = generateLicense({
      machineId: args.equipo,
      cliente: args.cliente,
      expira: args.expira || null,
      notas: args.notas || ''
    });
    console.log('\n==============================================================');
    console.log(` Cliente:          ${record.cliente}`);
    console.log(` Código de Equipo: ${record.machineId}`);
    console.log(` Tipo:             ${record.tipo}`);
    console.log('--------------------------------------------------------------');
    console.log(' CLAVE DE ACTIVACIÓN (envía esta cadena completa al cliente):');
    console.log('');
    console.log(licenseKey);
    console.log('==============================================================\n');
    return;
  }

  console.error('Faltan parámetros. Usa --ui para interfaz visual o --equipo y --cliente por consola (--help para ver ejemplos).');
  process.exit(1);
}

main();
