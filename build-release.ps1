param(
    [string]$Repo = "itzcarlosandres/pelismaratonlauncher",
    [string]$Notes = "Nueva actualización de PelisMaratón Launcher."
)

$ErrorActionPreference = "Stop"

$keyPath = Join-Path $PSScriptRoot ".tauri\pelismaraton.key"
if (-not (Test-Path $keyPath)) {
    Write-Error "No se encontró la clave privada en $keyPath"
}

$env:TAURI_SIGNING_PRIVATE_KEY = (Get-Content -Raw $keyPath).Trim()
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""

Write-Host "Compilando PelisMaratón Launcher firmado..." -ForegroundColor Cyan
npm run tauri build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$conf = Get-Content -Raw (Join-Path $PSScriptRoot "src-tauri\tauri.conf.json") | ConvertFrom-Json
$version = $conf.version

$nsisDir = Join-Path $PSScriptRoot "src-tauri\target\release\bundle\nsis"
$exe = Get-ChildItem -Path $nsisDir -Filter "*-setup.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$sig = Get-ChildItem -Path $nsisDir -Filter "*-setup.exe.sig" | Sort-Object LastWriteTime -Descending | Select-Object -First 1

if (-not $exe -or -not $sig) {
    Write-Error "No se encontraron el instalador .exe o la firma .sig en $nsisDir"
}

$outDir = Join-Path $PSScriptRoot "release-artifacts"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$exeDest = Join-Path $outDir $exe.Name
$sigDest = Join-Path $outDir $sig.Name
Copy-Item $exe.FullName $exeDest -Force
Copy-Item $sig.FullName $sigDest -Force

$signatureContent = (Get-Content -Raw $sig.FullName).Trim()
$downloadUrl = "https://github.com/$Repo/releases/download/v$version/$($exe.Name)"

$latestJson = [ordered]@{
    version  = $version
    notes    = $Notes
    pub_date = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    platforms = [ordered]@{
        "windows-x86_64" = [ordered]@{
            signature = $signatureContent
            url       = $downloadUrl
        }
    }
} | ConvertTo-Json -Depth 4

Set-Content -Path (Join-Path $outDir "latest.json") -Value $latestJson -Encoding UTF8

Write-Host ""
Write-Host "Listo! Sube estos 3 archivos al Release v$version en GitHub:" -ForegroundColor Green
Write-Host " - $exeDest"
Write-Host " - $sigDest"
Write-Host " - $(Join-Path $outDir 'latest.json')"
