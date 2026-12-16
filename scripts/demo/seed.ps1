# Synthetic acceptance data only. Run after up.ps1; secrets are supplied by the caller.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not $env:TB_DEMO_PASSWORD -or -not $env:TB_DEMO_MFA_BASE32) {
    throw 'Set TB_DEMO_PASSWORD (15-128 characters) and TB_DEMO_MFA_BASE32 (32 uppercase base32 characters) in the environment.'
}
$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) { throw '.env is missing; use the same environment as up.ps1.' }
foreach ($line in [IO.File]::ReadAllLines($envFile)) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim().Trim('"'), 'Process')
    }
}
$env:TEMP='C:\gtmp'; $env:TMP='C:\gtmp'
if (-not $env:JAVA_HOME) {
    $jdk=Get-ChildItem (Join-Path $env:USERPROFILE '.gradle\jdks') -Directory -Filter '*25*' | Select-Object -First 1
    $env:JAVA_HOME=$jdk.FullName
}
$env:SPRING_PROFILES_ACTIVE='local'
& (Join-Path $root 'backend\gradlew.bat') -p (Join-Path $root 'backend') bootRun --offline --no-daemon --max-workers=1 '-Dorg.gradle.jvmargs=-Xmx512m -XX:MaxMetaspaceSize=256m' --console=plain '--args=--server.port=0 --tutorbridge.worker.enabled=false --tutorbridge.demo-seed.enabled=true --tutorbridge.demo-seed.exit=true'
if ($LASTEXITCODE -ne 0) { throw 'Demo seed failed; see the error above.' }
Write-Host 'Synthetic demo data ready, including authored tutor sources (GS-1/L1, GS-2/L2) with explicit OWNER/USE_AI and CLASS_MEMBERS/READ_DERIVATIVE grants. Existing credentials, sources and revoked grants were preserved.'
Write-Host 'R0 uploads are tutor-only; there are no cross-class grants. Privacy seed is deferred. No AI results or evaluation measurements were seeded.'
Write-Host 'CR-017 synthetic fixtures: GS-1 ONLINE; GS-5 IN_PERSON inside ward 00001; GS-6 IN_PERSON outside the area (province 79); GS-7 BOTH without criminal-record verification. New calendars are confirmed through CalendarService and criminal-record fixtures through VerificationDecisions.'
Write-Host 'PH-B has IN_PERSON (B1) and BOTH (B2) needs. Production embedding tasks are queued; run the real embedding worker to compute vectors. Distance smoke requires ward 00001 coordinates in the catalog supplied by S0.'
