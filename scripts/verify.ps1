# One verification run (Đính: fold lint, typecheck, test into one run) for agents and the Manager: prints only a summary, full logs in ..\tutor-runs.
#   powershell -File scripts\verify.ps1            # frontend (lint, typecheck, test) + ai-worker
#   powershell -File scripts\verify.ps1 -Backend   # also the full backend suite (Docker needed)
param([switch]$Backend, [switch]$NoWorker, [switch]$NoFrontend)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$logs = Join-Path (Split-Path $root -Parent) 'tutor-runs'
New-Item -ItemType Directory -Force $logs | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$failed = $false
function Show-Lines($file, $pattern) { Select-String -Path $file -Pattern $pattern | ForEach-Object { '  ' + $_.Line.Trim() } }

if (-not $NoFrontend) {
    # A stale generated typed-routes file breaks tsc after new routes are merged; Expo regenerates it.
    Remove-Item (Join-Path $root 'mobile\.expo\types\router.d.ts') -ErrorAction SilentlyContinue
    $log = Join-Path $logs "verify-frontend-$stamp.log"
    Push-Location $root
    # Redirect inside cmd so the log stays UTF-8 (PowerShell 5.1 *> writes UTF-16).
    cmd /d /c "(npm run lint && npm run typecheck && npm test) > `"$log`" 2>&1"
    $code = $LASTEXITCODE; Pop-Location
    "frontend exit=$code ($log)"
    Show-Lines $log '^Tests:|Tests\s+\d+ (passed|failed)|error TS|  error  '
    if ($code -ne 0) { $failed = $true }
}
if (-not $NoWorker) {
    $log = Join-Path $logs "verify-worker-$stamp.log"
    $uv = Join-Path $env:USERPROFILE '.local\bin\uv.exe'; if (-not (Test-Path $uv)) { $uv = 'uv' }
    $env:UV_SYSTEM_CERTS = '1'
    Push-Location (Join-Path $root 'ai-worker')
    & { & $uv sync --locked -q; if ($LASTEXITCODE) { exit 1 }
        & $uv run ruff check .; if ($LASTEXITCODE) { exit 1 }
        & $uv run ruff format --check .; if ($LASTEXITCODE) { exit 1 }
        & $uv run mypy; if ($LASTEXITCODE) { exit 1 }
        & $uv run pytest -q } *> $log
    $code = $LASTEXITCODE; Pop-Location
    "worker exit=$code ($log)"
    Show-Lines $log '\d+ (passed|failed)|error:|Found \d+ error'
    if ($code -ne 0) { $failed = $true }
}
if ($Backend) {
    $log = Join-Path $logs "verify-backend-$stamp.log"
    New-Item -ItemType Directory -Force 'C:\gtmp' | Out-Null
    $env:TEMP = 'C:\gtmp'; $env:TMP = 'C:\gtmp'
    # PostgreSQL rejects some Windows-derived JVM zone ids (e.g. Asia/Saigon) at connect time.
    if (-not $env:JAVA_TOOL_OPTIONS) { $env:JAVA_TOOL_OPTIONS = '-Duser.timezone=UTC' }
    if (-not $env:JAVA_HOME) {
        $jdk = Get-ChildItem (Join-Path $env:USERPROFILE '.gradle\jdks') -Directory -Filter '*25*' -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
    }
    $b = Join-Path $root 'backend'
    cmd /d /c "call `"$(Join-Path $b 'gradlew.bat')`" -p `"$b`" test --console=plain > `"$log`" 2>&1"
    $code = $LASTEXITCODE
    $t = 0; $f = 0; $bad = @()
    foreach ($x in Get-ChildItem (Join-Path $b 'build\test-results\test') -Filter 'TEST-*.xml' -ErrorAction SilentlyContinue) {
        [xml]$d = Get-Content $x.FullName
        $t += [int]$d.testsuite.tests; $n = [int]$d.testsuite.failures + [int]$d.testsuite.errors; $f += $n
        if ($n) { $bad += $d.testsuite.name }
    }
    "backend exit=$code tests=$t failed=$f ($log)"
    $bad | ForEach-Object { "  FAILED $_" }
    if ($code -ne 0) { $failed = $true }
}
if ($failed) { 'VERIFY FAILED'; exit 1 } else { 'VERIFY OK' }
