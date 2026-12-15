# Starts the whole local demo the same way for the PM, the Manager and Đính (PLAN-R0 W0-6).
# Windows PowerShell 5.1. Run from the repository root:  powershell -File scripts\demo\up.ps1
#
#   DB + Mailpit (Docker)      -> http://localhost:8025 (mail)
#   Backend, profile local     -> http://localhost:8080
#   Admin web (Next.js)        -> http://localhost:3000
#   Mobile as Expo web         -> http://localhost:8081   (-NoExpo to skip; Expo Go on a phone: npm run start --workspace @tutorbridge/mobile)
#
# Logs go to ..\tutor-runs\demo-*.log. Stop everything with scripts\demo\down.ps1.
# Secrets come from .env (gitignored) and are never printed.
param(
    [switch]$NoExpo,
    [switch]$NoWeb,
    [switch]$NoWorker,
    # Low-RAM machines can take over 10 minutes to start the backend.
    [int]$BackendStartMinutes = 15
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logs = Join-Path (Split-Path $root -Parent) 'tutor-runs'
New-Item -ItemType Directory -Force $logs | Out-Null
$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) { throw '.env is missing: copy .env.example to .env and fill it in.' }

# Load .env into this process only. Values are not echoed.
foreach ($line in [IO.File]::ReadAllLines($envFile)) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim().Trim('"'), 'Process')
    }
}

# Gradle and JDK 25 need a short TEMP on this machine (DECISIONS.md, S0 13/12/2026).
New-Item -ItemType Directory -Force 'C:\gtmp' | Out-Null
$env:TEMP = 'C:\gtmp'; $env:TMP = 'C:\gtmp'
if (-not $env:JAVA_HOME) {
    $jdk = Get-ChildItem (Join-Path $env:USERPROFILE '.gradle\jdks') -Directory -Filter '*25*' -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
}
$env:SPRING_PROFILES_ACTIVE = 'local'

Write-Host 'Database and Mailpit...'
& docker compose --env-file $envFile -f (Join-Path $root 'infra\compose.yaml') up -d --wait
if ($LASTEXITCODE -ne 0) { throw 'docker compose failed: is Docker Desktop running?' }

function Start-Logged([string]$name, [string]$file, [string]$arguments, [string]$dir) {
    $out = Join-Path $logs "demo-$name.log"
    $err = Join-Path $logs "demo-$name.err.log"
    $p = Start-Process -FilePath $file -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden `
        -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
    Add-Content -Path (Join-Path $logs 'demo.pids') -Value "$name $($p.Id) $($p.StartTime.ToUniversalTime().Ticks)"
    Write-Host "$name started (pid $($p.Id)), log $out"
}

function Start-DemoWorker([switch]$Disabled) {
    if ($Disabled) { Write-Host 'ai-worker skipped (-NoWorker).'; return }
    if (-not $env:TB_INTERNAL_URL) { $env:TB_INTERNAL_URL = 'http://localhost:8080/internal/v1' }
    if (-not $env:TB_INTERNAL_TOKEN -or $env:TB_INTERNAL_TOKEN.Length -lt 32) {
        throw 'TB_INTERNAL_TOKEN is missing or too short for ai-worker (see settings.py).'
    }
    Start-Logged 'ai-worker' 'python' '-m uv run --locked python -m tutorbridge_worker' (Join-Path $root 'ai-worker')
}

# Do not overwrite the only record of an earlier demo process tree.
$pidFile = Join-Path $logs 'demo.pids'
if (Test-Path $pidFile) { throw 'demo.pids already exists: run scripts/demo/down.ps1 before starting again.' }
$backend = Join-Path $root 'backend'
# --no-daemon: a reused Gradle daemon keeps the environment it started with, so new .env values (e.g. TB_INTERNAL_TOKEN_HASHES) would not reach bootRun.
Start-Logged 'backend' (Join-Path $backend 'gradlew.bat') "-p `"$backend`" bootRun --no-daemon --console=plain" $backend

Write-Host 'Waiting for the backend on :8080 ...'
$deadline = (Get-Date).AddMinutes($BackendStartMinutes)
do {
    Start-Sleep -Seconds 3
    $up = Test-NetConnection -ComputerName 127.0.0.1 -Port 8080 -InformationLevel Quiet -WarningAction SilentlyContinue
} until ($up -or (Get-Date) -gt $deadline)
if (-not $up) { throw "Backend did not start in $BackendStartMinutes minutes: see $logs\demo-backend.log" }

Start-DemoWorker -Disabled:$NoWorker

if (-not $NoWeb) {
    Start-Logged 'web' 'cmd.exe' '/d /c npm run dev --workspace @tutorbridge/web' $root
}
if (-not $NoExpo) {
    $env:EXPO_PUBLIC_API_URL = 'http://localhost:8080/api/v1'
    Start-Logged 'expo-web' 'cmd.exe' '/d /c npx expo start --web --port 8081' (Join-Path $root 'mobile')
}
Write-Host 'Ready: backend :8080, admin web :3000, Expo web :8081, Mailpit :8025.'
