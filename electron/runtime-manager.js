const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const net = require('net');
const http = require('http');
const { spawn, execFile } = require('child_process');
const { app } = require('electron');
const configStore = require('./config-store');

class RuntimeManager {
  constructor() {
    this.dbProcess = null;
    this.phpProcesses = [];
    this.nginxProcess = null;
    this.activeConfig = null;
    this.isStopping = false;
  }

  /**
   * Resuelve rutas de binarios (empaquetado en resources/ o desarrollo local en desktop-runtime/).
   */
  getRuntimePaths() {
    const isPackaged = app.isPackaged;
    const baseResources = isPackaged
      ? process.resourcesPath
      : path.join(__dirname, '..');

    const runtimeDir = isPackaged
      ? path.join(baseResources, 'runtime')
      : path.join(baseResources, 'desktop-runtime');

    const apiDir = isPackaged
      ? path.join(baseResources, 'api')
      : path.join(baseResources, '..', 'api_restaurante');

    const phpDir = path.join(runtimeDir, 'php');
    const phpExe = path.join(phpDir, 'php.exe');
    const phpCgiExe = path.join(phpDir, 'php-cgi.exe');
    const phpIni = fs.existsSync(path.join(phpDir, 'php.ini'))
      ? path.join(phpDir, 'php.ini')
      : null;

    const dbDir = path.join(runtimeDir, 'mariadb');
    const dbBinDir = path.join(dbDir, 'bin');
    const mysqldExe = fs.existsSync(path.join(dbBinDir, 'mariadbd.exe'))
      ? path.join(dbBinDir, 'mariadbd.exe')
      : path.join(dbBinDir, 'mysqld.exe');
    const installDbExe = fs.existsSync(path.join(dbBinDir, 'mariadb-install-db.exe'))
      ? path.join(dbBinDir, 'mariadb-install-db.exe')
      : null;
    const mysqlAdminExe = fs.existsSync(path.join(dbBinDir, 'mariadb-admin.exe'))
      ? path.join(dbBinDir, 'mariadb-admin.exe')
      : path.join(dbBinDir, 'mysqladmin.exe');
    const mysqlDumpExe = fs.existsSync(path.join(dbBinDir, 'mariadb-dump.exe'))
      ? path.join(dbBinDir, 'mariadb-dump.exe')
      : path.join(dbBinDir, 'mysqldump.exe');

    const nginxDir = path.join(runtimeDir, 'nginx');
    const nginxExe = path.join(nginxDir, 'nginx.exe');

    const webDistDir = isPackaged
      ? path.join(baseResources, 'app.asar.unpacked', 'dist', 'sis_restaurante')
      : path.join(baseResources, 'dist', 'sis_restaurante');

    const cacertCandidates = [
      path.join(phpDir, 'cacert.pem'),
      path.join(apiDir, 'config', 'certs', 'cacert.pem')
    ];
    const cacertPem = cacertCandidates.find((p) => fs.existsSync(p)) || null;

    return {
      isPackaged,
      runtimeDir,
      apiDir,
      webDistDir,
      hasWebDist: fs.existsSync(path.join(webDistDir, 'index.html')),
      phpDir,
      phpExe,
      phpCgiExe,
      phpIni,
      cacertPem,
      dbDir,
      dbBinDir,
      mysqldExe,
      installDbExe,
      mysqlAdminExe,
      mysqlDumpExe,
      nginxDir,
      nginxExe,
      hasNginx: fs.existsSync(nginxExe) && fs.existsSync(phpCgiExe)
    };
  }

  /**
   * Construye el entorno en memoria para PHP/Laravel según el modo elegido.
   */
  buildLaravelEnv(cfg) {
    const dataPaths = configStore.ensureDataDirectories();
    const isServer = cfg.mode === 'servidor';

    const dbHost = isServer ? '127.0.0.1' : cfg.cloud.host;
    const dbPort = isServer ? String(cfg.server.dbPort || 3307) : String(cfg.cloud.port || 3306);
    const dbDatabase = isServer ? (cfg.server.dbName || 'restaurante') : cfg.cloud.database;
    const dbUser = isServer ? (cfg.server.dbUser || 'restaurante_app') : cfg.cloud.username;
    const dbPass = isServer ? cfg.server.dbPassword : cfg.cloud.password;
    const apiPort = isServer ? (cfg.server.apiPort || 8000) : (cfg.cloud.apiPort || 8000);

    return {
      ...process.env,
      APP_NAME: 'POSComandex',
      APP_ENV: 'production',
      APP_KEY: cfg.appKey,
      APP_DEBUG: 'false',
      APP_TIMEZONE: 'America/Mexico_City',
      APP_URL: `http://127.0.0.1:${apiPort}`,
      APP_STORAGE_PATH: dataPaths.storage,
      APP_UPLOADS_PATH: dataPaths.uploads,
      LOG_CHANNEL: 'single',
      LOG_LEVEL: 'error',
      DB_CONNECTION: 'mysql',
      DB_HOST: dbHost,
      DB_PORT: dbPort,
      DB_DATABASE: dbDatabase,
      DB_USERNAME: dbUser,
      DB_PASSWORD: dbPass,
      SESSION_DRIVER: 'file',
      CACHE_STORE: 'file',
      QUEUE_CONNECTION: 'sync',
      BROADCAST_CONNECTION: 'log'
    };
  }

  /**
   * Inicia todos los servicios requeridos según el modo (servidor / cliente / cliente_web).
   */
  async startForConfig(cfg, onStatus = () => {}) {
    this.activeConfig = cfg;
    this.isStopping = false;

    if (cfg.mode === 'cliente') {
      onStatus('Verificando conexión con el servidor...');
      const check = await this.testClientServerConnection(cfg.client.serverHost, cfg.client.serverPort);
      if (!check.ok) {
        throw new Error(`No se pudo conectar al servidor (${cfg.client.serverHost}:${cfg.client.serverPort}): ${check.message}`);
      }
      onStatus('Conectado al servidor.');
      return;
    }

    const rt = this.getRuntimePaths();
    if (!fs.existsSync(rt.phpExe)) {
      throw new Error(
        `No se encontró php.exe en "${rt.phpExe}". Ejecuta preparar-runtime.ps1 antes de iniciar o empaquetar.`
      );
    }
    if (!fs.existsSync(path.join(rt.apiDir, 'artisan'))) {
      throw new Error(`No se encontró el backend Laravel en "${rt.apiDir}".`);
    }

    const dataPaths = configStore.ensureDataDirectories();
    const isServer = cfg.mode === 'servidor';
    let needsInitialSeed = false;

    // 1. Modo Servidor: inicializar y levantar MariaDB Portable
    if (isServer) {
      if (!fs.existsSync(rt.mysqldExe)) {
        throw new Error(
          `No se encontró mysqld.exe/mariadbd.exe en "${rt.dbBinDir}". Ejecuta preparar-runtime.ps1 para incluir MariaDB/MySQL portable.`
        );
      }

      const isDataDirEmpty = this.isDbDataEmpty(dataPaths.dbData);
      if (isDataDirEmpty) {
        onStatus('Inicializando base de datos local por primera vez...');
        await this.initializeLocalDatabaseDir(rt, dataPaths);
        needsInitialSeed = true;
      }

      onStatus('Iniciando servidor de base de datos local...');
      await this.startLocalDatabase(rt, dataPaths, cfg);

      if (needsInitialSeed || !cfg.server.dbInitialized) {
        onStatus('Configurando base de datos y credenciales seguras...');
        await this.provisionLocalDatabaseUser(rt, cfg);
        configStore.markLocalDbInitialized();
        cfg.server.dbInitialized = true;
        needsInitialSeed = true;
      }
    }

    // 2. Migraciones automáticas (detecta nueva versión, nuevas migraciones .php o cambio de BD destino)
    const laravelEnv = this.buildLaravelEnv(cfg);
    const currentAppVersion = app.getVersion();
    const currentMigrationStamp = this.computeMigrationsFingerprint(rt, cfg, currentAppVersion);
    const lastAppliedStamp = configStore.getLastAppliedVersion();
    const hasPendingSchemaCheck = lastAppliedStamp !== currentMigrationStamp;
    const shouldRunCloudMigrations = !isServer && cfg.cloud.runMigrationsOnStart;

    if (needsInitialSeed) {
      onStatus('Creando tablas y datos iniciales...');
      await this.runArtisan(rt, laravelEnv, ['migrate', '--seed', '--force']);
      configStore.setLastAppliedVersion(currentMigrationStamp);
    } else if (isServer && hasPendingSchemaCheck) {
      onStatus(`Actualizando base de datos (v${currentAppVersion})...`);
      try {
        const autoBackup = path.join(
          dataPaths.backups,
          `pre_update_${currentAppVersion.replace(/[^a-zA-Z0-9._-]/g, '_')}_${Date.now()}.sql`
        );
        await this.backupDatabase(autoBackup);
      } catch (bkErr) {
        console.warn('[runtime] Respaldo previo a actualización omitido:', bkErr.message);
      }
      await this.runArtisan(rt, laravelEnv, ['optimize:clear']).catch(() => {});
      await this.runArtisan(rt, laravelEnv, ['migrate', '--force']);
      configStore.setLastAppliedVersion(currentMigrationStamp);
    } else if (shouldRunCloudMigrations && hasPendingSchemaCheck) {
      onStatus('Aplicando migraciones pendientes en base de datos externa...');
      await this.runArtisan(rt, laravelEnv, ['optimize:clear']).catch(() => {});
      await this.runArtisan(rt, laravelEnv, ['migrate', '--force']);
      const cloudEmpty = await this.isCloudUsersTableEmpty(rt, cfg).catch(() => false);
      if (cloudEmpty) {
        onStatus('Inicializando datos base en base de datos externa...');
        await this.runArtisan(rt, laravelEnv, ['db:seed', '--force']);
      }
      configStore.setLastAppliedVersion(currentMigrationStamp);
    }

    // 3. Levantar API Laravel + Frontend LAN en 0.0.0.0 (tanto en Servidor Local como en Cliente Web)
    const listenHost = '0.0.0.0';
    const apiPort = isServer ? (cfg.server.apiPort || 8000) : (cfg.cloud.apiPort || 8000);

    onStatus('Iniciando servidor API del restaurante...');
    if (rt.hasNginx) {
      await this.startNginxAndPhpCgi(rt, dataPaths, laravelEnv, listenHost, apiPort);
    } else {
      await this.startPhpBuiltInServer(rt, dataPaths, laravelEnv, listenHost, apiPort);
    }

    // 4. Esperar a que la API responda HTTP 200
    onStatus('Esperando respuesta del servidor...');
    await this.waitForHttpReady(`http://127.0.0.1:${apiPort}/api/configuracion-sistema`, 25000);
    onStatus('Sistema listo.');
  }

  /**
   * Calcula una huella única a partir de la versión de la app, la lista de archivos
   * de migración en api/database/migrations y la BD destino.
   * Así detecta automáticamente migraciones nuevas incluso si no se cambió package.json version.
   */
  computeMigrationsFingerprint(rt, cfg, appVersion) {
    const migDir = path.join(rt.apiDir, 'database', 'migrations');
    let files = [];
    try {
      if (fs.existsSync(migDir)) {
        files = fs.readdirSync(migDir)
          .filter((f) => f.endsWith('.php'))
          .sort();
      }
    } catch (err) {
      console.warn('[runtime] No se pudo listar database/migrations:', err.message);
    }

    const dbTarget = cfg.mode === 'cliente_web'
      ? `cloud:${cfg.cloud?.host || ''}:${cfg.cloud?.port || 3306}:${cfg.cloud?.database || ''}`
      : `local:${cfg.server?.dbPort || 3307}:${cfg.server?.dbName || 'restaurante'}`;

    const hash = crypto
      .createHash('sha256')
      .update(`${appVersion}|${dbTarget}|${files.join(',')}`)
      .digest('hex')
      .slice(0, 16);

    return `${appVersion}|${hash}`;
  }

  async isCloudUsersTableEmpty(rt, cfg) {
    const script = `
      try {
        $pdo = new PDO(
          'mysql:host=' . getenv('CHK_HOST') . ';port=' . getenv('CHK_PORT') . ';dbname=' . getenv('CHK_DB') . ';charset=utf8mb4',
          getenv('CHK_USER'),
          getenv('CHK_PASS'),
          [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 6]
        );
        $count = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        echo $count === 0 ? 'EMPTY' : 'HAS_DATA';
      } catch (Throwable $e) {
        echo 'ERROR';
      }
    `;
    const args = [];
    if (rt.phpIni) args.push('-c', rt.phpIni);
    args.push('-r', script);
    const res = await this.execFilePromise(rt.phpExe, args, {
      cwd: rt.apiDir,
      env: {
        ...process.env,
        CHK_HOST: String(cfg.cloud?.host || ''),
        CHK_PORT: String(cfg.cloud?.port || 3306),
        CHK_DB: String(cfg.cloud?.database || ''),
        CHK_USER: String(cfg.cloud?.username || ''),
        CHK_PASS: String(cfg.cloud?.password || '')
      }
    });
    return String(res.stdout || '').trim() === 'EMPTY';
  }

  isDbDataEmpty(dbDataDir) {
    if (!fs.existsSync(dbDataDir)) return true;
    const hasMysqlDir = fs.existsSync(path.join(dbDataDir, 'mysql'));
    const hasMysqlIbd = fs.existsSync(path.join(dbDataDir, 'mysql.ibd'));
    return !hasMysqlDir && !hasMysqlIbd;
  }

  async initializeLocalDatabaseDir(rt, dataPaths) {
    // Limpiar cualquier residuo parcial de un intento fallido previo (MySQL 8 exige datadir 100% vacío)
    if (fs.existsSync(dataPaths.dbData)) {
      for (const entry of fs.readdirSync(dataPaths.dbData)) {
        fs.rmSync(path.join(dataPaths.dbData, entry), { recursive: true, force: true });
      }
    } else {
      fs.mkdirSync(dataPaths.dbData, { recursive: true });
    }

    if (rt.installDbExe && fs.existsSync(rt.installDbExe)) {
      // MariaDB portable oficial
      await this.execFilePromise(rt.installDbExe, [
        `--datadir=${dataPaths.dbData}`
      ], { cwd: rt.dbBinDir });
    } else {
      // MySQL 8 portable (--no-defaults y --basedir son obligatorios en Windows)
      await this.execFilePromise(rt.mysqldExe, [
        '--no-defaults',
        '--initialize-insecure',
        `--basedir=${rt.dbDir}`,
        `--datadir=${dataPaths.dbData}`,
        '--console'
      ], { cwd: rt.dbBinDir });
    }
  }

  async startLocalDatabase(rt, dataPaths, cfg) {
    const dbPort = cfg.server.dbPort || 3307;
    const errLog = path.join(dataPaths.logs, 'mariadb-error.log');

    // Si el puerto ya está escuchando de una instancia previa viva, no duplicar
    const alreadyUp = await this.isPortOpen('127.0.0.1', dbPort);
    if (alreadyUp) {
      return;
    }

    const args = [
      '--no-defaults',
      `--basedir=${rt.dbDir}`,
      `--datadir=${dataPaths.dbData}`,
      '--bind-address=127.0.0.1',
      `--port=${dbPort}`,
      `--log-error=${errLog}`,
      '--console'
    ];

    this.dbProcess = spawn(rt.mysqldExe, args, {
      cwd: rt.dbBinDir,
      windowsHide: true,
      stdio: 'ignore'
    });

    this.dbProcess.on('exit', (code) => {
      if (!this.isStopping) {
        console.error(`[runtime] MariaDB terminó inesperadamente con código ${code}`);
      }
      this.dbProcess = null;
    });

    await this.waitForPort('127.0.0.1', dbPort, 30000);
  }

  /**
   * Crea la BD `restaurante` y el usuario dedicado con contraseña aleatoria segura,
   * y protege `root@localhost` usando PHP PDO (sin depender de flags de consola de mysql.exe).
   */
  async provisionLocalDatabaseUser(rt, cfg) {
    const dbPort = String(cfg.server.dbPort || 3307);
    const dbName = cfg.server.dbName || 'restaurante';
    const dbUser = cfg.server.dbUser || 'restaurante_app';
    const dbPass = cfg.server.dbPassword;
    const rootPass = cfg.server.rootPassword;

    const phpScript = `
      $port = getenv('SETUP_DB_PORT');
      $db = getenv('SETUP_DB_NAME');
      $user = getenv('SETUP_DB_USER');
      $pass = getenv('SETUP_DB_PASS');
      $rootPass = getenv('SETUP_ROOT_PASS');
      $dsn = "mysql:host=127.0.0.1;port={$port};charset=utf8mb4";
      $pdo = null;
      try {
        $pdo = new PDO($dsn, 'root', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
      } catch (Throwable $e) {
        $pdo = new PDO($dsn, 'root', $rootPass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
      }
      $pdo->exec("CREATE DATABASE IF NOT EXISTS \`{$db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
      $qPass = $pdo->quote($pass);
      $qRoot = $pdo->quote($rootPass);
      $pdo->exec("CREATE USER IF NOT EXISTS '{$user}'@'127.0.0.1' IDENTIFIED BY {$qPass}");
      $pdo->exec("ALTER USER '{$user}'@'127.0.0.1' IDENTIFIED BY {$qPass}");
      $pdo->exec("CREATE USER IF NOT EXISTS '{$user}'@'localhost' IDENTIFIED BY {$qPass}");
      $pdo->exec("ALTER USER '{$user}'@'localhost' IDENTIFIED BY {$qPass}");
      $pdo->exec("GRANT ALL PRIVILEGES ON \`{$db}\`.* TO '{$user}'@'127.0.0.1'");
      $pdo->exec("GRANT ALL PRIVILEGES ON \`{$db}\`.* TO '{$user}'@'localhost'");
      try {
        $pdo->exec("ALTER USER 'root'@'localhost' IDENTIFIED BY {$qRoot}");
      } catch (Throwable $e) {}
      try {
        $pdo->exec("ALTER USER 'root'@'127.0.0.1' IDENTIFIED BY {$qRoot}");
      } catch (Throwable $e) {}
      $pdo->exec("FLUSH PRIVILEGES");
      echo "OK";
    `;

    const args = [];
    if (rt.phpIni) args.push('-c', rt.phpIni);
    args.push('-r', phpScript);

    await this.execFilePromise(rt.phpExe, args, {
      cwd: rt.phpDir,
      env: {
        ...process.env,
        SETUP_DB_PORT: dbPort,
        SETUP_DB_NAME: dbName,
        SETUP_DB_USER: dbUser,
        SETUP_DB_PASS: dbPass,
        SETUP_ROOT_PASS: rootPass
      }
    });
  }

  buildPhpBaseArgs(rt) {
    const args = [];
    if (rt.phpIni) args.push('-c', rt.phpIni);
    if (rt.cacertPem) {
      args.push('-d', `curl.cainfo=${rt.cacertPem}`);
      args.push('-d', `openssl.cafile=${rt.cacertPem}`);
    }
    return args;
  }

  async runArtisan(rt, laravelEnv, artisanArgs) {
    const args = this.buildPhpBaseArgs(rt);
    args.push(path.join(rt.apiDir, 'artisan'), ...artisanArgs);

    return this.execFilePromise(rt.phpExe, args, {
      cwd: rt.apiDir,
      env: laravelEnv
    });
  }

  /**
   * Genera una copia de index.html con <base href="/"> para navegadores de tablets/celulares en LAN,
   * sin alterar el index.html con <base href="./"> que usa Electron vía file://.
   */
  prepareLanWebIndex(rt, dataPaths) {
    if (!rt.hasWebDist) return null;
    try {
      const srcIndex = path.join(rt.webDistDir, 'index.html');
      const rawHtml = fs.readFileSync(srcIndex, 'utf8');
      const lanHtml = rawHtml.replace(/<base\s+href="[^"]*"\s*\/?>/i, '<base href="/">');
      const lanIndexPath = path.join(dataPaths.nginxTemp, 'index-lan.html');
      fs.writeFileSync(lanIndexPath, lanHtml, 'utf8');
      return lanIndexPath;
    } catch (err) {
      console.warn('[runtime] No se pudo preparar index-lan.html:', err.message);
      return null;
    }
  }

  async startPhpBuiltInServer(rt, dataPaths, laravelEnv, listenHost, apiPort) {
    const routerFile = path.join(rt.apiDir, 'desktop-router.php');
    const publicDir = path.join(rt.apiDir, 'public');
    const lanIndexPath = listenHost === '0.0.0.0' ? this.prepareLanWebIndex(rt, dataPaths) : null;
    const args = this.buildPhpBaseArgs(rt);
    args.push('-S', `${listenHost}:${apiPort}`, '-t', publicDir);
    if (fs.existsSync(routerFile)) {
      args.push(routerFile);
    }

    const serverEnv = { ...laravelEnv };
    if (lanIndexPath && rt.hasWebDist) {
      serverEnv.DESKTOP_WEB_ROOT = rt.webDistDir;
      serverEnv.DESKTOP_LAN_INDEX = lanIndexPath;
    }

    const logStream = fs.createWriteStream(path.join(dataPaths.logs, 'php-api.log'), { flags: 'a' });
    const proc = spawn(rt.phpExe, args, {
      cwd: rt.apiDir,
      env: serverEnv,
      windowsHide: true
    });

    proc.stdout.pipe(logStream);
    proc.stderr.pipe(logStream);
    this.phpProcesses.push(proc);
  }

  async startNginxAndPhpCgi(rt, dataPaths, laravelEnv, listenHost, apiPort) {
    const workerPorts = [9001, 9002, 9003, 9004];
    const cgiEnv = {
      ...laravelEnv,
      PHP_FCGI_MAX_REQUESTS: '0'
    };

    for (const wPort of workerPorts) {
      const args = this.buildPhpBaseArgs(rt);
      args.push('-b', `127.0.0.1:${wPort}`);
      const proc = spawn(rt.phpCgiExe, args, {
        cwd: rt.apiDir,
        env: cgiEnv,
        windowsHide: true,
        stdio: 'ignore'
      });
      this.phpProcesses.push(proc);
    }

    const apiPublicSlash = path.join(rt.apiDir, 'public').replace(/\\/g, '/');
    const uploadsSlash = dataPaths.uploads.replace(/\\/g, '/');
    const tempSlash = path.join(dataPaths.nginxTemp, 'temp').replace(/\\/g, '/');
    const logsSlash = path.join(dataPaths.nginxTemp, 'logs').replace(/\\/g, '/');
    const confPath = path.join(dataPaths.nginxTemp, 'nginx.conf');
    const mimeSrc = path.join(rt.nginxDir, 'conf', 'mime.types');
    const mimeLine = fs.existsSync(mimeSrc)
      ? `include "${mimeSrc.replace(/\\/g, '/')}";`
      : '';

    const serveLanWeb = listenHost === '0.0.0.0' && rt.hasWebDist;
    const lanIndexPath = serveLanWeb ? this.prepareLanWebIndex(rt, dataPaths) : null;
    const webDistSlash = rt.webDistDir.replace(/\\/g, '/');
    const nginxTempSlash = dataPaths.nginxTemp.replace(/\\/g, '/');

    const rootAndSpaLocations = (serveLanWeb && lanIndexPath)
      ? `
        location ^~ /api/ {
            root "${apiPublicSlash}";
            try_files $uri /index.php?$query_string;
        }

        location = /up {
            root "${apiPublicSlash}";
            try_files $uri /index.php?$query_string;
        }

        location ^~ /sanctum/ {
            root "${apiPublicSlash}";
            try_files $uri /index.php?$query_string;
        }

        location = /__lan_index {
            internal;
            root "${nginxTempSlash}";
            default_type text/html;
            add_header Cache-Control "no-cache";
            try_files /index-lan.html =404;
        }

        location = /index.html {
            try_files /__nonexistent__ /__lan_index;
        }

        location / {
            root "${webDistSlash}";
            try_files $uri /__lan_index;
        }
      `
      : `
        location / {
            try_files $uri $uri/ /index.php?$query_string;
        }
      `;

    const nginxConf = `
worker_processes 1;
error_log "${logsSlash}/error.log" warn;
pid "${logsSlash}/nginx.pid";

events {
    worker_connections 512;
}

http {
    ${mimeLine}
    default_type application/octet-stream;
    sendfile on;
    client_max_body_size 256M;
    access_log off;

    client_body_temp_path "${tempSlash}/client_body";
    fastcgi_temp_path "${tempSlash}/fastcgi";
    proxy_temp_path "${tempSlash}/proxy";
    uwsgi_temp_path "${tempSlash}/uwsgi";
    scgi_temp_path "${tempSlash}/scgi";

    upstream php_backend {
        server 127.0.0.1:9001;
        server 127.0.0.1:9002;
        server 127.0.0.1:9003;
        server 127.0.0.1:9004;
    }

    server {
        listen ${listenHost}:${apiPort};
        server_name _;
        root "${apiPublicSlash}";
        index index.php;

        location ^~ /uploads/ {
            alias "${uploadsSlash}/";
            expires 1d;
            add_header Access-Control-Allow-Origin *;
            try_files $uri =404;
        }
${rootAndSpaLocations}
        location ~ \\.php$ {
            root "${apiPublicSlash}";
            fastcgi_pass php_backend;
            fastcgi_index index.php;
            fastcgi_read_timeout 300;
            fastcgi_param SCRIPT_FILENAME "${apiPublicSlash}$fastcgi_script_name";
            fastcgi_param QUERY_STRING $query_string;
            fastcgi_param REQUEST_METHOD $request_method;
            fastcgi_param CONTENT_TYPE $content_type;
            fastcgi_param CONTENT_LENGTH $content_length;
            fastcgi_param REQUEST_URI $request_uri;
            fastcgi_param DOCUMENT_URI $document_uri;
            fastcgi_param DOCUMENT_ROOT "${apiPublicSlash}";
            fastcgi_param SERVER_PROTOCOL $server_protocol;
            fastcgi_param REMOTE_ADDR $remote_addr;
            fastcgi_param SERVER_PORT $server_port;
            fastcgi_param SERVER_NAME $server_name;
            fastcgi_param HTTP_AUTHORIZATION $http_authorization;
        }
    }
}
`;

    fs.writeFileSync(confPath, nginxConf, 'utf8');

    this.nginxProcess = spawn(rt.nginxExe, ['-p', rt.nginxDir, '-c', confPath], {
      cwd: rt.nginxDir,
      windowsHide: true,
      stdio: 'ignore'
    });
  }

  /**
   * Genera un respaldo .sql usando mysqldump/mariadb-dump (en Modo Servidor o Cliente Web).
   */
  async backupDatabase(targetFilePath) {
    const cfg = this.activeConfig || configStore.loadConfig();
    if (!cfg || (cfg.mode !== 'servidor' && cfg.mode !== 'cliente_web')) {
      throw new Error('El respaldo desde la bandeja solo está disponible en Modo Servidor o Cliente Web.');
    }
    const rt = this.getRuntimePaths();
    if (!fs.existsSync(rt.mysqlDumpExe)) {
      throw new Error('No se encontró mysqldump.exe/mariadb-dump.exe en el runtime.');
    }

    const isServer = cfg.mode === 'servidor';
    const dbHost = isServer ? '127.0.0.1' : cfg.cloud.host;
    const dbPort = isServer ? (cfg.server.dbPort || 3307) : (cfg.cloud.port || 3306);
    const dbUser = isServer ? (cfg.server.dbUser || 'restaurante_app') : cfg.cloud.username;
    const dbPass = isServer ? cfg.server.dbPassword : cfg.cloud.password;
    const dbName = isServer ? (cfg.server.dbName || 'restaurante') : cfg.cloud.database;

    return new Promise((resolve, reject) => {
      const outStream = fs.createWriteStream(targetFilePath);
      const dump = spawn(rt.mysqlDumpExe, [
        `--host=${dbHost}`,
        `--port=${dbPort}`,
        `--user=${dbUser}`,
        '--single-transaction',
        '--routines',
        '--triggers',
        dbName
      ], {
        cwd: rt.dbBinDir,
        env: { ...process.env, MYSQL_PWD: dbPass },
        windowsHide: true
      });

      let stderr = '';
      dump.stdout.pipe(outStream);
      dump.stderr.on('data', (d) => { stderr += d.toString(); });
      dump.on('error', reject);
      dump.on('close', (code) => {
        outStream.end(() => {
          if (code === 0) {
            resolve(targetFilePath);
          } else {
            reject(new Error(stderr.trim() || `mysqldump terminó con código ${code}`));
          }
        });
      });
    });
  }

  /**
   * Prueba conectividad a un servidor local (Modo Cliente).
   */
  testClientServerConnection(serverHost, serverPort = 8000) {
    const hostClean = String(serverHost || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!hostClean) {
      return Promise.resolve({ ok: false, message: 'Ingresa la IP o nombre del servidor.' });
    }
    const targetUrl = `http://${hostClean}:${Number(serverPort) || 8000}/api/configuracion-sistema`;

    return new Promise((resolve) => {
      const req = http.get(targetUrl, { timeout: 5000 }, (res) => {
        let body = '';
        res.on('data', (c) => { body += c.toString(); });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              const json = JSON.parse(body);
              const name = json?.data?.nombre_negocio || 'Servidor POSComandex';
              resolve({ ok: true, businessName: name, message: `Conexión exitosa con "${name}".` });
            } catch {
              resolve({ ok: true, businessName: 'Servidor', message: 'Conexión exitosa con el servidor.' });
            }
          } else {
            resolve({ ok: false, message: `El servidor respondió HTTP ${res.statusCode}.` });
          }
        });
      });

      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false, message: 'Tiempo de espera agotado. Verifica la IP, puerto y firewall de Windows.' });
      });
      req.on('error', (err) => {
        resolve({ ok: false, message: err.message });
      });
    });
  }

  /**
   * Prueba credenciales de BD en la nube usando PHP PDO (Modo Cliente Web).
   */
  async testCloudDbConnection(cloud) {
    const rt = this.getRuntimePaths();
    if (!fs.existsSync(rt.phpExe)) {
      return { ok: false, message: `No se encontró php.exe en "${rt.phpExe}".` };
    }
    if (!cloud.host || !cloud.database || !cloud.username) {
      return { ok: false, message: 'Completa Host, Base de Datos y Usuario.' };
    }

    const phpCode = `
      $host = getenv('TEST_DB_HOST');
      $port = getenv('TEST_DB_PORT') ?: '3306';
      $db = getenv('TEST_DB_NAME');
      $user = getenv('TEST_DB_USER');
      $pass = getenv('TEST_DB_PASS');
      try {
        $dsn = "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4";
        $pdo = new PDO($dsn, $user, $pass, [
          PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
          PDO::ATTR_TIMEOUT => 6
        ]);
        $pdo->query('SELECT 1');
        echo "OK";
      } catch (Throwable $e) {
        fwrite(STDERR, $e->getMessage());
        exit(1);
      }
    `;

    const args = [];
    if (rt.phpIni) args.push('-c', rt.phpIni);
    args.push('-r', phpCode);

    try {
      await this.execFilePromise(rt.phpExe, args, {
        cwd: rt.phpDir,
        env: {
          ...process.env,
          TEST_DB_HOST: String(cloud.host).trim(),
          TEST_DB_PORT: String(cloud.port || 3306),
          TEST_DB_NAME: String(cloud.database).trim(),
          TEST_DB_USER: String(cloud.username).trim(),
          TEST_DB_PASS: String(cloud.password || '')
        }
      });
      return { ok: true, message: 'Conexión exitosa con la base de datos en la nube.' };
    } catch (err) {
      return { ok: false, message: err.message || 'No se pudo conectar a la base de datos.' };
    }
  }

  /**
   * Detiene limpiamente Nginx, PHP y MariaDB.
   */
  async stopAll() {
    this.isStopping = true;
    const rt = this.getRuntimePaths();

    // 1. Detener Nginx
    if (this.nginxProcess) {
      try {
        const dataPaths = configStore.getDataPaths();
        const confPath = path.join(dataPaths.nginxTemp, 'nginx.conf');
        if (fs.existsSync(rt.nginxExe) && fs.existsSync(confPath)) {
          await this.execFilePromise(rt.nginxExe, ['-p', rt.nginxDir, '-c', confPath, '-s', 'quit'], {
            cwd: rt.nginxDir
          }).catch(() => {});
        }
      } catch {}
      try { this.nginxProcess.kill(); } catch {}
      this.nginxProcess = null;
    }

    // 2. Detener procesos PHP / php-cgi
    for (const p of this.phpProcesses) {
      try { p.kill(); } catch {}
    }
    this.phpProcesses = [];

    // 3. Apagado limpio de MariaDB para no corromper tablas InnoDB
    if (this.dbProcess) {
      const cfg = this.activeConfig || configStore.loadConfig();
      if (cfg && fs.existsSync(rt.mysqlAdminExe)) {
        try {
          await this.execFilePromise(rt.mysqlAdminExe, [
            '--host=127.0.0.1',
            `--port=${cfg.server.dbPort || 3307}`,
            '--user=root',
            'shutdown'
          ], {
            cwd: rt.dbBinDir,
            env: { ...process.env, MYSQL_PWD: cfg.server.rootPassword }
          });
        } catch {
          try { this.dbProcess.kill(); } catch {}
        }
      } else {
        try { this.dbProcess.kill(); } catch {}
      }
      this.dbProcess = null;
    }
  }

  execFilePromise(file, args, options = {}) {
    return new Promise((resolve, reject) => {
      execFile(file, args, { windowsHide: true, maxBuffer: 10 * 1024 * 1024, ...options }, (err, stdout, stderr) => {
        if (err) {
          const msg = (stderr || stdout || err.message || '').trim();
          reject(new Error(msg));
        } else {
          resolve({ stdout, stderr });
        }
      });
    });
  }

  isPortOpen(host, port) {
    return new Promise((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(1000);
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('timeout', () => { socket.destroy(); resolve(false); });
      socket.once('error', () => { socket.destroy(); resolve(false); });
      socket.connect(port, host);
    });
  }

  async waitForPort(host, port, timeoutMs = 20000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (await this.isPortOpen(host, port)) return;
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error(`Tiempo agotado esperando el puerto ${host}:${port}.`);
  }

  async waitForHttpReady(targetUrl, timeoutMs = 25000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await new Promise((resolve) => {
        const req = http.get(targetUrl, { timeout: 2000 }, (res) => {
          res.resume();
          resolve(res.statusCode >= 200 && res.statusCode < 500);
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => { req.destroy(); resolve(false); });
      });
      if (ok) return;
      await new Promise((r) => setTimeout(r, 350));
    }
    throw new Error(`El servidor API no respondió a tiempo en ${targetUrl}.`);
  }
}

module.exports = RuntimeManager;
