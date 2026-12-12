# Stops what scripts\demo\up.ps1 started: its own processes (by pid, with their children) and the
# Docker services. Data stays; add -Wipe to also drop the database volume (docker compose down -v).
param([switch]$Wipe)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$pids = Join-Path (Split-Path $root -Parent) 'tutor-runs\demo.pids'
if (Test-Path $pids) {
    foreach ($line in Get-Content $pids) {
        $name, $id = $line -split ' '
        & taskkill /PID $id /T /F *> $null
        Write-Host "$name stopped (pid $id)"
    }
    Remove-Item $pids
}
$composeArgs = @('compose', '--env-file', (Join-Path $root '.env'), '-f', (Join-Path $root 'infra\compose.yaml'), 'down')
if ($Wipe) { $composeArgs += '-v' }
& docker @composeArgs
