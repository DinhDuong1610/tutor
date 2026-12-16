# Stops what scripts\demo\up.ps1 started: its own processes (by pid, with their children) and the
# Docker services. -Wipe drops the database volume AND project-local stores/erasure ledger.
param([switch]$Wipe)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
. (Join-Path $PSScriptRoot 'local-config.ps1')
if ($Wipe) {
    Import-DemoEnvironment (Join-Path $root '.env')
    # Preflight before stopping processes or dropping the DB; all paths are backend-relative.
    $storagePaths = @(Get-DemoStoragePaths $root)
}
$pids = Join-Path (Split-Path $root -Parent) 'tutor-runs\demo.pids'
function Stop-DemoProcess([string]$Record) {
    # A recycled PID is not our process. Legacy records without a creation time are skipped.
    if ($Record -notmatch '^(backend|web|expo-web|ai-worker) ([0-9]+) ([0-9]+)$') {
        Write-Host 'Skipped unverified demo pid record.'; return
    }
    $name = $Matches[1]; $processId = [int]$Matches[2]; $ticks = [long]$Matches[3]
    $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
    if ($process -and $process.StartTime.ToUniversalTime().Ticks -eq $ticks) {
        & taskkill /PID $processId /T /F *> $null
        Write-Host "$name stopped (pid $processId)"
    }
}
if (Test-Path $pids) {
    foreach ($line in Get-Content $pids) {
        Stop-DemoProcess $line
    }
    Remove-Item $pids
}
$composeArgs = @('compose', '--env-file', (Join-Path $root '.env'), '-f', (Join-Path $root 'infra\compose.yaml'), 'down')
if ($Wipe) { $composeArgs += '-v' }
& docker @composeArgs
if ($LASTEXITCODE -ne 0) { throw 'docker compose down failed; local stores were preserved.' }
if ($Wipe) {
    Remove-DemoStorage $root $storagePaths
    Write-Host 'Local demo database, materials, erasure ledger and evidence cleared.'
}
