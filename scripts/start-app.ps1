param(
  [ValidateRange(1024, 65535)]
  [int]$Port = 3456
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$AppIdentity = "cierre-personal-finances"
$AppUrl = "http://127.0.0.1:$Port"
$HealthUrl = "$AppUrl/api/health"
$ServerEntry = Join-Path $RepoRoot "dist\server\entry.js"
$WebIndex = Join-Path $RepoRoot "dist\web\index.html"
$LogsDir = Join-Path $RepoRoot "data\logs"
$StdOutLog = Join-Path $LogsDir "server.log"
$StdErrLog = Join-Path $LogsDir "server.err.log"

function Get-ServerHealthState {
  param([string]$Url)
  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    if ($response.StatusCode -ne 200) {
      return "occupied"
    }
    $parsed = $response.Content | ConvertFrom-Json
    if ($parsed.status -eq "ok" -and $parsed.app -eq $AppIdentity) {
      return "cierre"
    }
    return "occupied"
  } catch [System.Net.WebException] {
    if ($null -ne $_.Exception.Response) {
      return "occupied"
    }
    return "free"
  } catch {
    return "free"
  }
}

function New-BootstrapNonce {
  $bytes = New-Object byte[] 32
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $rng.GetBytes($bytes)
  } finally {
    $rng.Dispose()
  }
  return ([System.BitConverter]::ToString($bytes) -replace "-", "").ToLowerInvariant()
}

function Resolve-NodeExecutable {
  $nodeCmd = Get-Command "node.exe" -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($null -eq $nodeCmd) {
    $nodeCmd = Get-Command "node" -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  }
  if ($null -eq $nodeCmd -or -not (Test-Path $nodeCmd.Source)) {
    Write-Error "[cierre] No se encontró el ejecutable de Node.js en el PATH."
    exit 1
  }
  return $nodeCmd.Source
}

function Open-AppWindow {
  param([string]$Url)

  $browserCandidates = @(
    (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
    (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe"),
    (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Google\Chrome\Application\chrome.exe"),
    (Join-Path $env:LOCALAPPDATA "Google\Chrome\Application\chrome.exe")
  ) | Where-Object { $_ -and (Test-Path $_) }

  $browserPath = $browserCandidates | Select-Object -First 1

  if ($browserPath) {
    Start-Process -FilePath $browserPath -ArgumentList "--app=$Url" | Out-Null
  } else {
    Start-Process $Url | Out-Null
  }
}

$initialState = Get-ServerHealthState -Url $HealthUrl
if ($initialState -eq "cierre") {
  Write-Host "[cierre] El servidor local ya está activo en $AppUrl. Abriendo ventana..."
  Open-AppWindow -Url $AppUrl
  exit 0
}
if ($initialState -eq "occupied") {
  Write-Error "[cierre] El puerto $Port ya está ocupado por otro proceso que no es Cierre. Detén ese servicio o lanza start-app.ps1 con otro -Port."
  exit 1
}

if (-not (Test-Path $ServerEntry) -or -not (Test-Path $WebIndex)) {
  Write-Host "[cierre] Build de producción incompleto. Ejecutando 'pnpm build'..."
  Push-Location $RepoRoot
  try {
    & pnpm build
    if ($LASTEXITCODE -ne 0) {
      Write-Error "[cierre] Falló 'pnpm build' (código $LASTEXITCODE). No se puede iniciar la aplicación."
      exit 1
    }
  } finally {
    Pop-Location
  }
}

$nodeExecutable = Resolve-NodeExecutable
if (-not (Test-Path $LogsDir)) {
  New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null
}

$bootstrapNonce = New-BootstrapNonce
Write-Host "[cierre] Iniciando servidor local en $AppUrl..."

$savedEnv = @{
  SERVE_STATIC             = $env:SERVE_STATIC
  PORT                     = $env:PORT
  NODE_ENV                 = $env:NODE_ENV
  CIERRE_BOOTSTRAP_NONCE   = $env:CIERRE_BOOTSTRAP_NONCE
  CIERRE_FAKE_MARKET_DATA  = $env:CIERRE_FAKE_MARKET_DATA
  CIERRE_ALLOW_FAKE_IN_PROD = $env:CIERRE_ALLOW_FAKE_IN_PROD
  NODE_OPTIONS             = $env:NODE_OPTIONS
}

$serverProc = $null
try {
  $env:SERVE_STATIC = "true"
  $env:PORT = "$Port"
  $env:NODE_ENV = "production"
  $env:CIERRE_BOOTSTRAP_NONCE = $bootstrapNonce
  Remove-Item Env:CIERRE_FAKE_MARKET_DATA -ErrorAction SilentlyContinue
  Remove-Item Env:CIERRE_ALLOW_FAKE_IN_PROD -ErrorAction SilentlyContinue
  Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue

  $serverProc = Start-Process -FilePath $nodeExecutable `
    -ArgumentList "dist/server/entry.js" `
    -WorkingDirectory $RepoRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $StdOutLog `
    -RedirectStandardError $StdErrLog `
    -PassThru
} finally {
  foreach ($entry in $savedEnv.GetEnumerator()) {
    if ($null -eq $entry.Value) {
      Remove-Item "Env:$($entry.Key)" -ErrorAction SilentlyContinue
    } else {
      Set-Item "Env:$($entry.Key)" $entry.Value
    }
  }
}

$maxAttempts = 50
$ready = $false

for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
  if ($null -ne $serverProc -and $serverProc.HasExited) {
    Write-Error "[cierre] El servidor local terminó prematuramente (código $($serverProc.ExitCode)). Revisa $StdErrLog."
    exit 1
  }
  if ((Get-ServerHealthState -Url $HealthUrl) -eq "cierre") {
    $ready = $true
    break
  }
  Start-Sleep -Milliseconds 300
}

if (-not $ready) {
  Write-Error "[cierre] El servidor local no respondió en $HealthUrl tras 15 segundos. Revisa $StdErrLog."
  exit 1
}

Write-Host "[cierre] Servidor listo. Abriendo aplicación..."
Open-AppWindow -Url "$AppUrl/#bootstrap=$bootstrapNonce"
exit 0
