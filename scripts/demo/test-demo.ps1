# Isolated regression checks: no real Docker, Gradle, processes or demo data are touched.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-config.ps1')
function Assert-Check([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw $Message }
}
function Assert-Rejected([scriptblock]$Action) {
    $rejected = $false
    try { & $Action | Out-Null } catch { $rejected = $true }
    Assert-Check $rejected 'Expected unsafe configuration to be rejected.'
}
$sandbox = Join-Path ([IO.Path]::GetTempPath()) ('tb-demo-check-' + [Guid]::NewGuid())
$project = Join-Path $sandbox 'project'
$names = @('TUTORBRIDGE_MATERIALS_STORAGE_DIR', 'TUTORBRIDGE_PRIVACY_ERASURE_LEDGER_DIR',
    'TUTORBRIDGE_PRIVACY_ERASURELEDGERDIR', 'TUTORBRIDGE_IDENTITY_EVIDENCE_DIR', 'TB_EVIDENCE_DIR',
    'TB_DEMO_TEST_CALLER', 'TB_DEMO_TEST_FILE', 'TB_DEMO_PASSWORD', 'TB_DEMO_MFA_BASE32', 'JAVA_HOME',
    'TEMP', 'TMP', 'SPRING_PROFILES_ACTIVE')
$saved = @{}
foreach ($name in $names) {
    $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
    [Environment]::SetEnvironmentVariable($name, $null, 'Process')
}
$global:DemoTestDockerCalls = @()
$global:DemoTestDockerExit = 0
function docker {
    $global:DemoTestDockerCalls += ,$args
    $global:LASTEXITCODE = $global:DemoTestDockerExit
}
try {
    $resources = Join-Path $project 'backend/src/main/resources'
    New-Item -ItemType Directory -Force $resources | Out-Null
    $repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
    Copy-Item -LiteralPath (Join-Path $repoRoot 'backend/src/main/resources/application.yaml') -Destination $resources
    Copy-Item -LiteralPath (Join-Path $repoRoot 'backend/src/main/resources/application-local.yaml') -Destination $resources
    $scripts = Join-Path $project 'scripts/demo'
    New-Item -ItemType Directory -Force $scripts | Out-Null
    foreach ($file in @('down.ps1', 'seed.ps1', 'local-config.ps1')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $scripts
    }
    $envFile = Join-Path $project '.env'
    @('TB_DEMO_TEST_CALLER=file-value', 'TB_DEMO_TEST_FILE="file-only=value"', '# ignored') |
        Set-Content -LiteralPath $envFile
    $env:TB_DEMO_TEST_CALLER = 'caller-value'
    Import-DemoEnvironment $envFile
    Assert-Check ($env:TB_DEMO_TEST_CALLER -eq 'caller-value') 'Caller environment was overwritten.'
    Assert-Check ($env:TB_DEMO_TEST_FILE -eq 'file-only=value') 'Missing .env value was not loaded intact.'

    $paths = @(Get-DemoStoragePaths $project)
    $expected = @('backend/var/materials', 'tutor-runs/erasure-ledger', 'backend/build/local-evidence')
    Assert-Check ($paths.Count -eq 3) 'Expected all three stores.'
    for ($i = 0; $i -lt 3; $i++) {
        Assert-Check ($paths[$i] -eq [IO.Path]::GetFullPath((Join-Path $project $expected[$i]))) 'Wrong default storage path.'
        New-Item -ItemType Directory -Force $paths[$i] | Out-Null
        Set-Content -LiteralPath (Join-Path $paths[$i] 'tombstone') -Value 'isolated fixture'
    }
    $keep = Join-Path $project 'backend/keep.txt'
    Set-Content -LiteralPath $keep -Value 'keep'
    & (Join-Path $scripts 'down.ps1') | Out-Null
    Assert-Check (@($paths | Where-Object { Test-Path -LiteralPath $_ }).Count -eq 3) 'Plain down removed storage.'
    Assert-Check (-not ($global:DemoTestDockerCalls[-1] -contains '-v')) 'Plain down dropped volumes.'
    & (Join-Path $scripts 'down.ps1') -Wipe | Out-Null
    Assert-Check (@($paths | Where-Object { Test-Path -LiteralPath $_ }).Count -eq 0) 'Wipe left storage behind.'
    Assert-Check ($global:DemoTestDockerCalls[-1] -contains '-v') 'Wipe did not drop volumes.'
    Assert-Check (Test-Path -LiteralPath $keep) 'Wipe removed unrelated files.'

    # Local YAML override, environment precedence, and backend-relative/absolute paths.
    @('  materials:', '    storage:', '      dir: var/from-yaml') |
        Add-Content -LiteralPath (Join-Path $resources 'application-local.yaml')
    Assert-Check ((Get-DemoStoragePaths $project)[0] -eq (Join-Path $project 'backend/var/from-yaml')) 'Local YAML ignored.'
    $env:TUTORBRIDGE_MATERIALS_STORAGE_DIR = 'var/custom-materials'
    $env:TUTORBRIDGE_PRIVACY_ERASURE_LEDGER_DIR = '../tutor-runs/custom-ledger'
    $env:TB_EVIDENCE_DIR = Join-Path $project 'backend/build/custom-evidence'
    # Restore actual local profile for its evidence placeholder.
    Copy-Item -LiteralPath (Join-Path $repoRoot 'backend/src/main/resources/application-local.yaml') -Destination $resources -Force
    $paths = @(Get-DemoStoragePaths $project)
    Assert-Check ($paths[0] -eq (Join-Path $project 'backend/var/custom-materials')) 'Material environment ignored.'
    Assert-Check ($paths[1] -eq (Join-Path $project 'tutor-runs/custom-ledger')) 'Ledger environment ignored.'
    Assert-Check ($paths[2] -eq $env:TB_EVIDENCE_DIR) 'Evidence environment ignored.'
    foreach ($path in $paths) { New-Item -ItemType Directory -Force $path | Out-Null }
    $global:DemoTestDockerExit = 1
    Assert-Rejected { & (Join-Path $scripts 'down.ps1') -Wipe }
    Assert-Check (@($paths | Where-Object { Test-Path -LiteralPath $_ }).Count -eq 3) 'Failed Docker removed storage.'
    $global:DemoTestDockerExit = 0
    & (Join-Path $scripts 'down.ps1') -Wipe | Out-Null
    & (Join-Path $scripts 'down.ps1') -Wipe | Out-Null
    Assert-Check (@($paths | Where-Object { Test-Path -LiteralPath $_ }).Count -eq 0) 'Configured wipe or repeated wipe failed.'

    $outside = Join-Path $sandbox 'outside'
    New-Item -ItemType Directory -Force $outside | Out-Null
    foreach ($unsafe in @($project, (Join-Path $sandbox 'project-other'), (Join-Path $project 'backend/../../outside'))) {
        Assert-Rejected { Assert-DemoStoragePath $project $unsafe }
    }
    Assert-Rejected { Assert-DemoStoragePath $project $keep }
    New-Item -ItemType Directory -Force $paths[0] | Out-Null
    Assert-Rejected { Remove-DemoStorage $project @($paths[0], $outside) }
    Assert-Check (Test-Path -LiteralPath $paths[0]) 'Invalid path set partially deleted storage.'
    $env:TUTORBRIDGE_MATERIALS_STORAGE_DIR = $outside
    $callsBefore = $global:DemoTestDockerCalls.Count
    Assert-Rejected { & (Join-Path $scripts 'down.ps1') -Wipe }
    Assert-Check ($global:DemoTestDockerCalls.Count -eq $callsBefore) 'Unsafe path reached Docker before preflight.'
    $link = Join-Path $project 'backend/var/link'
    New-Item -ItemType Junction -Path $link -Target $outside | Out-Null
    try {
        Assert-Rejected { Assert-DemoStoragePath $project (Join-Path $link 'nested') }
        Assert-Rejected { Assert-DemoStoragePath $project (Join-Path $project 'backend/var') }
    } finally {
        # Delete only the junction itself, never its target.
        [IO.Directory]::Delete($link)
    }
    Assert-Check (Test-Path -LiteralPath $outside) 'External junction target was removed.'

    # Run the real seed script against a stub Gradle executable in the isolated project.
    '@exit /b 0' | Set-Content -LiteralPath (Join-Path $project 'backend/gradlew.bat') -Encoding ascii
    $env:TB_DEMO_PASSWORD = 'isolated-caller-password'
    $env:TB_DEMO_MFA_BASE32 = 'isolated-caller-mfa'
    $env:JAVA_HOME = Join-Path $project 'fake-jdk'
    Add-Content -LiteralPath $envFile -Value @('TB_DEMO_PASSWORD=file-password', 'TB_DEMO_MFA_BASE32=file-mfa')
    $seedOutput = (& (Join-Path $scripts 'seed.ps1') 6>&1) -join "`n"
    Assert-Check ($env:TB_DEMO_MFA_BASE32 -eq 'isolated-caller-mfa') 'Seed overwrote caller MFA.'
    Assert-Check ($env:TB_DEMO_PASSWORD -eq 'isolated-caller-password') 'Seed overwrote caller password.'
    Assert-Check ($seedOutput -match 'ward 00004' -and $seedOutput -notmatch '00001') 'Seed printed an obsolete ward.'
    Write-Host 'PASS: environment precedence, default/configured wipe, Docker failure, repeat wipe, path/link safety, seed output.'
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    # Sandbox name is generated here; verify the absolute target before recursive cleanup.
    $sandbox = [IO.Path]::GetFullPath($sandbox)
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    if ($sandbox.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path $sandbox -Leaf) -like 'tb-demo-check-*') {
        Remove-Item -LiteralPath $sandbox -Recurse -Force
    }
    Remove-Item Function:docker
    Remove-Variable DemoTestDockerCalls, DemoTestDockerExit -Scope Global
}
