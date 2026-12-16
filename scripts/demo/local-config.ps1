# Shared by seed and down. Never echo values loaded from the caller or .env.
function Import-DemoEnvironment([string]$EnvFile) {
    foreach ($line in [IO.File]::ReadAllLines($EnvFile)) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
            $name = $Matches[1]
            $value = $Matches[2].Trim().Trim('"').Trim("'")
            if ($null -eq [Environment]::GetEnvironmentVariable($name, 'Process')) {
                [Environment]::SetEnvironmentVariable($name, $value, 'Process')
            }
        }
    }
}

# The local YAML uses scalar paths and ${ENV:default} placeholders. Refuse unsupported
# path expressions rather than risk deleting a directory different from Spring's store.
function Get-DemoLocalProperty([string]$Root, [string]$Property, [string]$Fallback) {
    $value = $Fallback
    foreach ($file in @('application.yaml', 'application-local.yaml')) {
        $parents = @()
        foreach ($line in [IO.File]::ReadAllLines((Join-Path $Root "backend/src/main/resources/$file"))) {
            if ($line -notmatch '^( *)([A-Za-z0-9-]+):\s*(.*?)\s*$') { continue }
            $indent = $Matches[1].Length
            $key = $Matches[2]; $scalar = $Matches[3]
            $parents = @($parents | Where-Object { $_.Indent -lt $indent })
            $path = (@($parents | ForEach-Object { $_.Key }) + $key) -join '.'
            if ($path -eq $Property) { $value = $scalar.Trim('"').Trim("'") }
            if (-not $scalar) { $parents += @{ Indent = $indent; Key = $key } }
        }
    }
    $envName = $Property.Replace('.', '_').Replace('-', '_').ToUpperInvariant()
    $override = [Environment]::GetEnvironmentVariable($envName, 'Process')
    if ($null -eq $override) {
        $override = [Environment]::GetEnvironmentVariable($envName.Replace('ERASURE_LEDGER', 'ERASURELEDGER'), 'Process')
    }
    if ($null -ne $override) { $value = $override }
    if ($value -match '^\$\{([A-Za-z_][A-Za-z0-9_]*):(.*)\}$') {
        $configured = [Environment]::GetEnvironmentVariable($Matches[1], 'Process')
        if ($null -eq $configured) { $value = $Matches[2] } else { $value = $configured }
    }
    if (-not $value -or $value -match '[\$\{\}\r\n]' -or $value -match '\s+#') {
        throw 'Unsupported or empty local storage configuration; wipe was not started.'
    }
    return $value
}

function Assert-DemoStoragePath([string]$Root, [string]$Path) {
    $project = [IO.Path]::GetFullPath($Root).TrimEnd('\', '/')
    $target = [IO.Path]::GetFullPath($Path).TrimEnd('\', '/')
    if (-not $target.StartsWith($project + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -or
        $target -eq (Join-Path $project 'backend')) {
        throw 'Refusing to wipe storage outside the project or at a project root.'
    }
    # Reject junctions/symlinks on ancestors and inside the tree before recursive deletion.
    $current = $target
    while ($current) {
        if (Test-Path -LiteralPath $current) {
            $item = Get-Item -LiteralPath $current -Force
            if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw 'Refusing to wipe a file or a linked storage directory.'
            }
        }
        $current = Split-Path $current -Parent
    }
    if (Test-Path -LiteralPath $target) {
        $links = Get-ChildItem -LiteralPath $target -Recurse -Force |
            Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint } | Select-Object -First 1
        if ($links) { throw 'Refusing to wipe storage containing a link.' }
    }
    return $target
}

function Get-DemoStoragePaths([string]$Root) {
    $properties = @(
        @('tutorbridge.materials.storage.dir', './var/materials'),
        @('tutorbridge.privacy.erasure-ledger-dir', '../tutor-runs/erasure-ledger'),
        @('tutorbridge.identity.evidence.dir', 'build/local-evidence')
    )
    foreach ($entry in $properties) {
        $value = Get-DemoLocalProperty $Root $entry[0] $entry[1]
        if (-not [IO.Path]::IsPathRooted($value)) { $value = Join-Path (Join-Path $Root 'backend') $value }
        Assert-DemoStoragePath $Root $value
    }
}

function Remove-DemoStorage([string]$Root, [string[]]$Paths) {
    # Validate the entire set before deleting anything, and again immediately before each removal.
    $validated = @($Paths | ForEach-Object { Assert-DemoStoragePath $Root $_ })
    foreach ($path in $validated) {
        $path = Assert-DemoStoragePath $Root $path
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Recurse -Force }
    }
}
