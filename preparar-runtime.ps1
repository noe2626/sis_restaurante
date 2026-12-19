<#
.SYNOPSIS
  Prepara sis_restaurante\desktop-runtime con PHP portable, MariaDB/MySQL portable
  y Nginx portable para generar el instalador .exe todo-en-uno de POSComandex.

.DESCRIPTION
  Orden de búsqueda para cada componente:
    1) Ruta manual por parámetro (-PhpDir, -DbDir, -NginxDir).
    2) Instalación local de Laragon (C:\laragon\bin\...), salvo si se pasa -ForceDownload.
    3) Descarga automática desde los sitios oficiales (windows.php.net, mariadb.org, nginx.org)
       con caché local reutilizable en sis_restaurante\.runtime-cache\.

  Además, si ../api_restaurante/vendor no existe (por ejemplo, en una PC recién formateada),
  descarga composer.phar y ejecuta `composer install --no-dev` usando el PHP portable.

.EXAMPLE
  .\preparar-runtime.ps1
  .\preparar-runtime.ps1 -ForceDownload
  .\preparar-runtime.ps1 -PhpDir "C:\php-8.3" -DbDir "C:\mariadb-11.4" -NginxDir "C:\nginx"
#>
param(
  [string]$PhpDir = '',
  [string]$DbDir = '',
  [string]$NginxDir = '',
  [switch]$Clean,
  [switch]$ForceDownload,
  [switch]$NoDownload,
  [switch]$SkipNginx,
  [switch]$CleanCache
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$scriptRoot  = Split-Path -Parent $MyInvocation.MyCommand.Path
$runtimeRoot = Join-Path $scriptRoot 'desktop-runtime'
$cacheRoot   = Join-Path $scriptRoot '.runtime-cache'
$apiRoot     = Resolve-Path (Join-Path $scriptRoot '..\api_restaurante') -ErrorAction SilentlyContinue
$httpHeaders = @{ 'User-Agent' = 'POSComandex-RuntimeBuilder/1.0 (+https://poscomandex.local)' }

Write-Host "=== Preparando desktop-runtime en $runtimeRoot ===" -ForegroundColor Cyan

if ($Clean -and (Test-Path $runtimeRoot)) {
  Remove-Item -Recurse -Force $runtimeRoot
}
if ($CleanCache -and (Test-Path $cacheRoot)) {
  Remove-Item -Recurse -Force $cacheRoot
}

New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null
New-Item -ItemType Directory -Force -Path $cacheRoot   | Out-Null

# ---------------------------------------------------------------------------
# Utilidades de descarga y extracción
# ---------------------------------------------------------------------------
function Invoke-WebGet {
  param(
    [Parameter(Mandatory = $true)][string]$Url,
    [Parameter(Mandatory = $true)][string]$OutFile,
    [string]$Label = 'archivo'
  )

  $tmpFile = "$OutFile.part"
  if (Test-Path $tmpFile) { Remove-Item -Force $tmpFile }

  Write-Host "   -> Descargando $Label desde: $Url" -ForegroundColor DarkCyan
  $prevProgress = $ProgressPreference
  $ProgressPreference = 'SilentlyContinue'
  try {
    Invoke-WebRequest -Uri $Url -OutFile $tmpFile -Headers $httpHeaders -UseBasicParsing -TimeoutSec 300
  } finally {
    $ProgressPreference = $prevProgress
  }

  if (-not (Test-Path $tmpFile) -or (Get-Item $tmpFile).Length -lt 1024) {
    if (Test-Path $tmpFile) { Remove-Item -Force $tmpFile }
    throw "La descarga de $Label falló o devolvió un archivo inválido ($Url)."
  }

  if (Test-Path $OutFile) { Remove-Item -Force $OutFile }
  Move-Item -Path $tmpFile -Destination $OutFile
}

function Expand-CachedZip {
  param(
    [Parameter(Mandatory = $true)][string]$ZipPath,
    [Parameter(Mandatory = $true)][string]$ExtractDir
  )

  if (Test-Path $ExtractDir) { Remove-Item -Recurse -Force $ExtractDir }
  New-Item -ItemType Directory -Force -Path $ExtractDir | Out-Null

  Write-Host "   -> Descomprimiendo $(Split-Path -Leaf $ZipPath)..." -ForegroundColor DarkCyan
  $prevProgress = $ProgressPreference
  $ProgressPreference = 'SilentlyContinue'
  try {
    Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force
  } finally {
    $ProgressPreference = $prevProgress
  }

  # Si el ZIP contiene una sola carpeta raíz (como mariadb-x.y-winx64 o nginx-x.y), devolverla
  $entries = Get-ChildItem -Path $ExtractDir
  if ($entries.Count -eq 1 -and $entries[0].PSIsContainer) {
    return $entries[0].FullName
  }
  return $ExtractDir
}

function Resolve-PhpDownloadUrl {
  $baseUrl = 'https://windows.php.net/downloads/releases/'

  # 1) Consultar el manifiesto oficial releases.json (preferir 8.3 NTS x64, luego 8.4/8.2)
  try {
    $json = Invoke-RestMethod -Uri "${baseUrl}releases.json" -Headers $httpHeaders -UseBasicParsing -TimeoutSec 30
    foreach ($branch in @('8.3', '8.4', '8.2')) {
      $relProp = $json.PSObject.Properties[$branch]
      if (-not $relProp) { continue }
      $rel = $relProp.Value

      # Preferir builds NTS x64 (óptimo para FastCGI/Nginx), si no TS x64
      $buildKeys = @($rel.PSObject.Properties | Where-Object { $_.Name -match '^nts-vs\d+-x64$' })
      if ($buildKeys.Count -eq 0) {
        $buildKeys = @($rel.PSObject.Properties | Where-Object { $_.Name -match '^ts-vs\d+-x64$' })
      }
      foreach ($bk in $buildKeys) {
        if ($bk.Value.zip -and $bk.Value.zip.path) {
          $file = ([string]$bk.Value.zip.path).TrimStart('/')
          if ($file -match '^https?://') { return $file }
          if ($file -match '^downloads/') { return "https://windows.php.net/$file" }
          return "${baseUrl}$file"
        }
      }
    }
  } catch {
    Write-Host "   [aviso] No se pudo leer releases.json de windows.php.net, intentando índice HTML..." -ForegroundColor Yellow
  }

  # 2) Respaldo: leer listado oficial de releases en windows.php.net
  $html = (Invoke-WebRequest -Uri $baseUrl -Headers $httpHeaders -UseBasicParsing -TimeoutSec 30).Content
  $m = [regex]::Matches($html, 'php-8\.3\.\d+-nts-Win32-vs\d+-x64\.zip')
  if ($m.Count -eq 0) {
    $m = [regex]::Matches($html, 'php-8\.\d+\.\d+-nts-Win32-vs\d+-x64\.zip')
  }
  if ($m.Count -gt 0) {
    $file = $m[$m.Count - 1].Value
    return "${baseUrl}$file"
  }

  throw "No se pudo resolver la URL oficial de PHP portable desde $baseUrl."
}

function Resolve-MariaDbDownloadUrl {
  $apiBase = 'https://downloads.mariadb.org/rest-api/mariadb/'

  # Intentar primero la rama LTS 11.4, luego 10.11
  foreach ($series in @('11.4', '10.11')) {
    try {
      $seriesData = Invoke-RestMethod -Uri "${apiBase}${series}/" -Headers $httpHeaders -UseBasicParsing -TimeoutSec 30
      if (-not $seriesData.releases) { continue }

      $releaseIds = @($seriesData.releases.PSObject.Properties.Name | Sort-Object {
        try { [version]$_ } catch { [version]'0.0.0' }
      } -Descending)
      foreach ($relId in $releaseIds) {
        $relData = Invoke-RestMethod -Uri "${apiBase}${relId}/" -Headers $httpHeaders -UseBasicParsing -TimeoutSec 30
        $relObj = $relData.releases.PSObject.Properties[$relId].Value
        if (-not $relObj -or -not $relObj.files) { continue }

        $winZip = $relObj.files | Where-Object {
          $_.file_name -match 'winx64\.zip$' -and $_.file_download_url
        } | Select-Object -First 1

        if ($winZip) {
          return @{
            Version = $relId
            FileName = $winZip.file_name
            Url = $winZip.file_download_url
          }
        }
      }
    } catch {
      Write-Host "   [aviso] No se pudo consultar MariaDB $series ($($_.Exception.Message))" -ForegroundColor Yellow
    }
  }

  throw "No se pudo resolver la URL oficial de MariaDB portable winx64.zip desde downloads.mariadb.org."
}

function Resolve-NginxDownloadUrl {
  $downloadPage = 'https://nginx.org/en/download.html'
  $html = (Invoke-WebRequest -Uri $downloadPage -Headers $httpHeaders -UseBasicParsing -TimeoutSec 30).Content

  # Buscar la versión estable (rama menor par: 1.26.x, 1.28.x, 1.30.x...)
  $stableMatches = [regex]::Matches($html, '/download/(nginx-1\.\d*[02468]\.\d+\.zip)')
  if ($stableMatches.Count -gt 0) {
    $file = $stableMatches[0].Groups[1].Value
    return "https://nginx.org/download/$file"
  }

  $anyMatches = [regex]::Matches($html, '/download/(nginx-\d+\.\d+\.\d+\.zip)')
  if ($anyMatches.Count -gt 0) {
    $file = $anyMatches[0].Groups[1].Value
    return "https://nginx.org/download/$file"
  }

  throw "No se pudo resolver la URL oficial de Nginx para Windows desde $downloadPage."
}

function Get-DownloadedPhpDir {
  $cachedExtract = Join-Path $cacheRoot 'php-extracted'
  if ((Test-Path (Join-Path $cachedExtract 'php.exe')) -and -not $CleanCache) {
    Write-Host "   -> Usando PHP portable desde caché local ($cachedExtract)" -ForegroundColor DarkGray
    return $cachedExtract
  }

  $url = Resolve-PhpDownloadUrl
  $zipName = Split-Path -Leaf $url
  $zipPath = Join-Path $cacheRoot $zipName
  if (-not (Test-Path $zipPath)) {
    Invoke-WebGet -Url $url -OutFile $zipPath -Label "PHP portable ($zipName)"
  } else {
    Write-Host "   -> Reutilizando ZIP en caché: $zipName" -ForegroundColor DarkGray
  }

  return (Expand-CachedZip -ZipPath $zipPath -ExtractDir $cachedExtract)
}

function Get-DownloadedMariaDbDir {
  $cachedExtract = Join-Path $cacheRoot 'mariadb-extracted'
  if (Test-Path $cachedExtract) {
    $existingBin = Get-ChildItem -Path $cachedExtract -Recurse -Filter 'mariadbd.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $existingBin) {
      $existingBin = Get-ChildItem -Path $cachedExtract -Recurse -Filter 'mysqld.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    }
    if ($existingBin -and -not $CleanCache) {
      $rootDir = Split-Path -Parent (Split-Path -Parent $existingBin.FullName)
      Write-Host "   -> Usando MariaDB portable desde caché local ($rootDir)" -ForegroundColor DarkGray
      return $rootDir
    }
  }

  $info = Resolve-MariaDbDownloadUrl
  $zipPath = Join-Path $cacheRoot $info.FileName
  if (-not (Test-Path $zipPath)) {
    Invoke-WebGet -Url $info.Url -OutFile $zipPath -Label "MariaDB $($info.Version) portable"
  } else {
    Write-Host "   -> Reutilizando ZIP en caché: $($info.FileName)" -ForegroundColor DarkGray
  }

  return (Expand-CachedZip -ZipPath $zipPath -ExtractDir $cachedExtract)
}

function Get-DownloadedNginxDir {
  $cachedExtract = Join-Path $cacheRoot 'nginx-extracted'
  if (Test-Path $cachedExtract) {
    $existingExe = Get-ChildItem -Path $cachedExtract -Recurse -Filter 'nginx.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($existingExe -and -not $CleanCache) {
      $rootDir = Split-Path -Parent $existingExe.FullName
      Write-Host "   -> Usando Nginx portable desde caché local ($rootDir)" -ForegroundColor DarkGray
      return $rootDir
    }
  }

  $url = Resolve-NginxDownloadUrl
  $zipName = Split-Path -Leaf $url
  $zipPath = Join-Path $cacheRoot $zipName
  if (-not (Test-Path $zipPath)) {
    Invoke-WebGet -Url $url -OutFile $zipPath -Label "Nginx portable ($zipName)"
  } else {
    Write-Host "   -> Reutilizando ZIP en caché: $zipName" -ForegroundColor DarkGray
  }

  return (Expand-CachedZip -ZipPath $zipPath -ExtractDir $cachedExtract)
}

# ---------------------------------------------------------------------------
# [1/4] PHP portable
# ---------------------------------------------------------------------------
if (-not $PhpDir -and -not $ForceDownload) {
  $laragonPhp = Get-ChildItem 'C:\laragon\bin\php' -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending | Select-Object -First 1
  if ($laragonPhp) {
    $PhpDir = $laragonPhp.FullName
  }
}

if ((-not $PhpDir -or -not (Test-Path (Join-Path $PhpDir 'php.exe'))) -and -not $NoDownload) {
  Write-Host "[1/4] PHP no encontrado localmente. Descargando PHP portable oficial..." -ForegroundColor Cyan
  $PhpDir = Get-DownloadedPhpDir
}

if (-not $PhpDir -or -not (Test-Path (Join-Path $PhpDir 'php.exe'))) {
  throw "No se encontró php.exe. Verifica tu conexión a internet o pasa -PhpDir 'C:\ruta\a\php'."
}

Write-Host "[1/4] Copiando PHP portable desde: $PhpDir" -ForegroundColor Green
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
max_execution_time = 300
max_input_time = 300
memory_limit = 512M
error_reporting = E_ALL & ~E_DEPRECATED & ~E_STRICT
display_errors = Off
log_errors = On
post_max_size = 260M
upload_max_filesize = 256M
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

# Incluir bundle de certificados raíz (cacert.pem) para HTTPS/cURL (Facturama, etc.)
$destCacert = Join-Path $destPhp 'cacert.pem'
$apiCacert = if ($apiRoot) { Join-Path $apiRoot 'config\certs\cacert.pem' } else { '' }
if ($apiCacert -and (Test-Path $apiCacert)) {
  Copy-Item -Path $apiCacert -Destination $destCacert -Force
  Write-Host "   -> Certificado raíz cacert.pem copiado desde api_restaurante" -ForegroundColor DarkGray
} elseif (Test-Path 'C:\laragon\etc\ssl\cacert.pem') {
  Copy-Item -Path 'C:\laragon\etc\ssl\cacert.pem' -Destination $destCacert -Force
  Write-Host "   -> Certificado raíz cacert.pem copiado desde Laragon" -ForegroundColor DarkGray
} elseif (-not $NoDownload) {
  Invoke-WebGet -Url 'https://curl.se/ca/cacert.pem' -OutFile $destCacert -Label 'certificados raíz SSL (cacert.pem)'
}

# ---------------------------------------------------------------------------
# [2/4] MariaDB / MySQL portable
# ---------------------------------------------------------------------------
if (-not $DbDir -and -not $ForceDownload) {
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

$hasDbExe = $DbDir -and ((Test-Path (Join-Path $DbDir 'bin\mysqld.exe')) -or (Test-Path (Join-Path $DbDir 'bin\mariadbd.exe')))
if (-not $hasDbExe -and -not $NoDownload) {
  Write-Host "[2/4] MariaDB/MySQL no encontrado localmente. Descargando MariaDB LTS portable oficial..." -ForegroundColor Cyan
  $DbDir = Get-DownloadedMariaDbDir
  $hasDbExe = $DbDir -and ((Test-Path (Join-Path $DbDir 'bin\mysqld.exe')) -or (Test-Path (Join-Path $DbDir 'bin\mariadbd.exe')))
}

if (-not $hasDbExe) {
  throw "No se encontró MariaDB/MySQL portable. Verifica tu conexión a internet o pasa -DbDir 'C:\ruta\a\mariadb'."
}

Write-Host "[2/4] Copiando MariaDB/MySQL portable desde: $DbDir" -ForegroundColor Green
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

# ---------------------------------------------------------------------------
# [3/4] Nginx portable (recomendado para concurrencia multihilo en LAN)
# ---------------------------------------------------------------------------
if (-not $NginxDir -and -not $ForceDownload -and -not $SkipNginx) {
  $laragonNginx = Get-ChildItem 'C:\laragon\bin\nginx' -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending | Select-Object -First 1
  if ($laragonNginx) {
    $NginxDir = $laragonNginx.FullName
  }
}

if ((-not $NginxDir -or -not (Test-Path (Join-Path $NginxDir 'nginx.exe'))) -and -not $NoDownload -and -not $SkipNginx) {
  Write-Host "[3/4] Nginx no encontrado localmente. Descargando Nginx portable oficial..." -ForegroundColor Cyan
  try {
    $NginxDir = Get-DownloadedNginxDir
  } catch {
    Write-Host "   [aviso] No se pudo descargar Nginx ($($_.Exception.Message)). Se usará el servidor embebido de PHP." -ForegroundColor Yellow
    $NginxDir = ''
  }
}

$destNginx = Join-Path $runtimeRoot 'nginx'
if (Test-Path $destNginx) { Remove-Item -Recurse -Force $destNginx }

if ($NginxDir -and (Test-Path (Join-Path $NginxDir 'nginx.exe'))) {
  Write-Host "[3/4] Copiando Nginx portable desde: $NginxDir" -ForegroundColor Green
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
  Write-Host "[3/4] Nginx omitido (opcional). El instalador usará el servidor embebido de PHP." -ForegroundColor Yellow
}

# ---------------------------------------------------------------------------
# [4/4] Verificar dependencias vendor/ de Laravel (clave en PC recién formateada)
# ---------------------------------------------------------------------------
if ($apiRoot) {
  $vendorAutoload = Join-Path $apiRoot 'vendor\autoload.php'
  if (Test-Path $vendorAutoload) {
    Write-Host "[4/4] Dependencias Laravel (api_restaurante/vendor) verificadas." -ForegroundColor Green
  } elseif (-not $NoDownload) {
    Write-Host "[4/4] No se encontró api_restaurante/vendor. Instalando dependencias de Laravel con Composer portable..." -ForegroundColor Cyan
    $composerPhar = Join-Path $cacheRoot 'composer.phar'
    if (-not (Test-Path $composerPhar)) {
      Invoke-WebGet -Url 'https://getcomposer.org/composer-stable.phar' -OutFile $composerPhar -Label 'composer.phar'
    }

    # Descargar cacert.pem para que PHP portable valide HTTPS al descargar paquetes de Composer
    $caCertPath = Join-Path $cacheRoot 'cacert.pem'
    if (-not (Test-Path $caCertPath)) {
      Invoke-WebGet -Url 'https://curl.se/ca/cacert.pem' -OutFile $caCertPath -Label 'certificados CA (cacert.pem)'
    }

    $phpExe = Join-Path $destPhp 'php.exe'
    Push-Location $apiRoot
    try {
      & $phpExe -c $phpIniPath -d "curl.cainfo=$caCertPath" -d "openssl.cafile=$caCertPath" $composerPhar install --no-dev --optimize-autoloader --no-interaction
      if ($LASTEXITCODE -ne 0) {
        throw "Composer falló al instalar dependencias en api_restaurante (código $LASTEXITCODE)."
      }
      Write-Host "[4/4] Dependencias Laravel instaladas correctamente." -ForegroundColor Green
    } finally {
      Pop-Location
    }
  } else {
    Write-Host "[4/4] [aviso] Falta api_restaurante/vendor. Ejecuta 'composer install' en api_restaurante antes de empaquetar." -ForegroundColor Yellow
  }
} else {
  Write-Host "[4/4] [aviso] No se encontró la carpeta hermana ..\api_restaurante." -ForegroundColor Yellow
}

$sizeMb = [math]::Round(((Get-ChildItem $runtimeRoot -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB), 1)
Write-Host "=== Listo: desktop-runtime preparado ($sizeMb MB) ===" -ForegroundColor Cyan
Write-Host "Ahora puedes ejecutar: npm run dist" -ForegroundColor White
