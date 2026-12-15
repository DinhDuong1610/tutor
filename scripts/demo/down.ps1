# Stops what scripts\demo\up.ps1 started: its own processes (by pid, with their children) and the
# Docker services. Data stays; add -Wipe to also drop the database volume (docker compose down -v).
param([switch]$Wipe)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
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
