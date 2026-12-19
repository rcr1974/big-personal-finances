param(
  [int]$Port = 3456
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$AppUrl = "http://127.0.0.1:$Port"
$HealthUrl = "$AppUrl/api/health"
$ServerEntry = Join-Path $RepoRoot "dist\server\entry.js"
$WebIndex = Join-Path $RepoRoot "dist\web\index.html"

function Test-ServerHealth {
  param([string]$Url)
  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    return ($response.StatusCode -eq 200)
  } catch {
    return $false
  }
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

if (Test-ServerHealth -Url $HealthUrl) {
  Write-Host "[cierre] El servidor local ya está activo en $AppUrl. Abriendo ventana..."
  Open-AppWindow -Url $AppUrl
  exit 0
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

Write-Host "[cierre] Iniciando servidor local en $AppUrl..."
$previousServeStatic = $env:SERVE_STATIC
$previousPort = $env:PORT

try {
  $env:SERVE_STATIC = "true"
  $env:PORT = "$Port"
  Start-Process -FilePath "node" `
    -ArgumentList "dist/server/entry.js" `
    -WorkingDirectory $RepoRoot `
    -WindowStyle Hidden | Out-Null
} finally {
  if ($null -eq $previousServeStatic) {
    Remove-Item Env:SERVE_STATIC -ErrorAction SilentlyContinue
  } else {
    $env:SERVE_STATIC = $previousServeStatic
  }

  if ($null -eq $previousPort) {
    Remove-Item Env:PORT -ErrorAction SilentlyContinue
  } else {
    $env:PORT = $previousPort
  }
}

$maxAttempts = 50
$ready = $false

for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
  if (Test-ServerHealth -Url $HealthUrl) {
    $ready = $true
    break
  }
  Start-Sleep -Milliseconds 300
}

if (-not $ready) {
  Write-Error "[cierre] El servidor local no respondió en $HealthUrl tras 15 segundos."
  exit 1
}

Write-Host "[cierre] Servidor listo. Abriendo aplicación..."
Open-AppWindow -Url $AppUrl
exit 0
