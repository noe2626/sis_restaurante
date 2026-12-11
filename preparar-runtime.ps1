<#
.SYNOPSIS
  Prepara la carpeta sis_restaurante\desktop-runtime con PHP portable, MariaDB/MySQL portable
  y (opcionalmente) Nginx portable para generar el instalador .exe todo-en-uno con Electron.

.DESCRIPTION
  Detecta automáticamente los binarios instalados en Laragon (C:\laragon\bin\...) o permite
  indicar rutas manuales mediante parámetros (-PhpDir, -DbDir, -NginxDir).
  Genera además un php.ini portable limpio con las extensiones requeridas por Laravel.

.EXAMPLE
  .\preparar-runtime.ps1
  .\preparar-runtime.ps1 -PhpDir "C:\php-8.3" -DbDir "C:\mariadb-10.11" -NginxDir "C:\nginx"
#>
param(
  [string]$PhpDir = '',
  [string]$DbDir = '',
  [string]$NginxDir = '',
  [switch]$Clean
)

$ErrorActionPreference = 'Stop'
$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$runtimeRoot = Join-Path $scriptRoot 'desktop-runtime'

Write-Host "=== Preparando desktop-runtime en $runtimeRoot ===" -ForegroundColor Cyan

if ($Clean -and (Test-Path $runtimeRoot)) {
  Remove-Item -Recurse -Force $runtimeRoot
}

New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null

# 1. Auto-detectar PHP desde Laragon si no se especificó
if (-not $PhpDir) {
  $laragonPhp = Get-ChildItem 'C:\laragon\bin\php' -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
  if ($laragonPhp) {
    $PhpDir = $laragonPhp.FullName
  }
}

if (-not $PhpDir -or -not (Test-Path (Join-Path $PhpDir 'php.exe'))) {
  throw "No se encontró php.exe. Pasa -PhpDir 'C:\ruta\a\php' (ZIP portable oficial de windows.php.net)."
}

Write-Host "[1/3] Copiando PHP portable desde: $PhpDir" -ForegroundColor Green
$destPhp = Join-Path $runtimeRoot 'php'
if (Test-Path $destPhp) { Remove-Item -Recurse -Force $destPhp }
New-Item -ItemType Directory -Force -Path $destPhp | Out-Null

# Copiar binarios y ext/ excluyendo archivos de desarrollo innecesarios
Copy-Item -Path (Join-Path $PhpDir '*') -Destination $destPhp -Recurse -Force -Exclude '*.pdb','phpdbg.exe','dev'

# Generar php.ini portable limpio con extensiones requeridas por Laravel
$phpIniPath = Join-Path $destPhp 'php.ini'
$phpIniContent = @"
[PHP]
engine = On
short_open_tag = Off
precision = 14
output_buffering = 4096
zlib.output_compression = Off
max_execution_time = 120
max_input_time = 60
memory_limit = 256M
error_reporting = E_ALL & ~E_DEPRECATED & ~E_STRICT
display_errors = Off
log_errors = On
post_max_size = 24M
upload_max_filesize = 20M
default_charset = "UTF-8"
date.timezone = "America/Mexico_City"
extension_dir = "ext"

extension=curl
extension=fileinfo
extension=gd
extension=mbstring
extension=openssl
extension=pdo_mysql
extension=mysqli
extension=zip
"@
Set-Content -Path $phpIniPath -Value $phpIniContent -Encoding ASCII

# 2. Auto-detectar MariaDB / MySQL desde Laragon si no se especificó
if (-not $DbDir) {
  $laragonMaria = Get-ChildItem 'C:\laragon\bin\mysql' -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match 'mariadb' } |
    Sort-Object Name -Descending | Select-Object -First 1
  if ($laragonMaria) {
    $DbDir = $laragonMaria.FullName
  } else {
    $laragonMysql = Get-ChildItem 'C:\laragon\bin\mysql' -Directory -ErrorAction SilentlyContinue |
      Sort-Object Name -Descending | Select-Object -First 1
    if ($laragonMysql) {
      $DbDir = $laragonMysql.FullName
    }
  }
}

if (-not $DbDir -or (-not (Test-Path (Join-Path $DbDir 'bin\mysqld.exe')) -and -not (Test-Path (Join-Path $DbDir 'bin\mariadbd.exe')))) {
  throw "No se encontró MariaDB/MySQL portable. Pasa -DbDir 'C:\ruta\a\mariadb' (ZIP portable oficial de mariadb.org)."
}

Write-Host "[2/3] Copiando MariaDB/MySQL portable desde: $DbDir" -ForegroundColor Green
$destDb = Join-Path $runtimeRoot 'mariadb'
if (Test-Path $destDb) { Remove-Item -Recurse -Force $destDb }
New-Item -ItemType Directory -Force -Path (Join-Path $destDb 'bin') | Out-Null

# Copiar solo binarios necesarios + share/ + lib/ (ahorra cientos de MB de símbolos debug y tests)
$binSrc = Join-Path $DbDir 'bin'
$binDst = Join-Path $destDb 'bin'
$binKeepPatterns = @(
  'mysqld.exe', 'mariadbd.exe',
  'mariadb-install-db.exe', 'mysql_install_db.exe',
  'mysqladmin.exe', 'mariadb-admin.exe',
  'mysqldump.exe', 'mariadb-dump.exe',
  'mysql.exe', 'mariadb.exe',
  '*.dll'
)
foreach ($pat in $binKeepPatterns) {
  Get-ChildItem -Path $binSrc -Filter $pat -ErrorAction SilentlyContinue | Copy-Item -Destination $binDst -Force
}

foreach ($sub in @('share', 'lib')) {
  $subSrc = Join-Path $DbDir $sub
  if (Test-Path $subSrc) {
    Copy-Item -Path $subSrc -Destination (Join-Path $destDb $sub) -Recurse -Force -Exclude '*.pdb','*.lib'
  }
}

# 3. Auto-detectar Nginx (opcional, recomendado para concurrencia multihilo en LAN)
if (-not $NginxDir) {
  $laragonNginx = Get-ChildItem 'C:\laragon\bin\nginx' -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending | Select-Object -First 1
  if ($laragonNginx) {
    $NginxDir = $laragonNginx.FullName
  }
}

$destNginx = Join-Path $runtimeRoot 'nginx'
if (Test-Path $destNginx) { Remove-Item -Recurse -Force $destNginx }

if ($NginxDir -and (Test-Path (Join-Path $NginxDir 'nginx.exe'))) {
  Write-Host "[3/3] Copiando Nginx portable desde: $NginxDir" -ForegroundColor Green
  New-Item -ItemType Directory -Force -Path $destNginx | Out-Null
  Copy-Item -Path (Join-Path $NginxDir 'nginx.exe') -Destination $destNginx -Force
  $confSrc = Join-Path $NginxDir 'conf'
  if (Test-Path $confSrc) {
    New-Item -ItemType Directory -Force -Path (Join-Path $destNginx 'conf') | Out-Null
    $mimeFile = Join-Path $confSrc 'mime.types'
    if (Test-Path $mimeFile) {
      Copy-Item -Path $mimeFile -Destination (Join-Path $destNginx 'conf') -Force
    }
  }
} else {
  Write-Host "[3/3] Nginx no detectado (opcional). El instalador usará el servidor embebido de PHP." -ForegroundColor Yellow
}

$sizeMb = [math]::Round(((Get-ChildItem $runtimeRoot -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB), 1)
Write-Host "=== Listo: desktop-runtime preparado ($sizeMb MB) ===" -ForegroundColor Cyan
Write-Host "Ahora puedes ejecutar: npm run dist" -ForegroundColor White
