<#
.SYNOPSIS
  Manager (Claude) gives one task to Codex or Gemini, run headless in the stream's worktree.
.EXAMPLE
  ./scripts/ai/dispatch.ps1 -Agent codex -Stream S3 -Task "Implement TX17 ..."
#>
param(
    [Parameter(Mandatory)][ValidateSet('codex', 'gemini')][string]$Agent,
    [Parameter(Mandatory)][ValidatePattern('^S\d+$')][string]$Stream,
    [Parameter(Mandatory)][string]$Task,
    [string]$Model = '',
    [string]$WorktreeRoot = 'D:\IT\JOB\app\tutor-wt',
    [string]$RunsRoot = 'D:\IT\JOB\app\tutor-runs'
)
$ErrorActionPreference = 'Stop'
$wt = Join-Path $WorktreeRoot $Stream
if (-not (Test-Path $wt)) { throw "Worktree not found: $wt" }
New-Item -ItemType Directory -Force $RunsRoot | Out-Null

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$base = Join-Path $RunsRoot "$Stream-$Agent-$stamp"
$log = "$base.log"
$last = "$base.last.md"
$promptFile = "$base.prompt.md"

$preamble = Get-Content (Join-Path $wt 'docs\ai\agent-preamble.md') -Raw -Encoding utf8
$prompt = @"
$preamble

---
Luồng của bạn: $Stream. Worktree: $wt.

## Việc được giao
$Task
"@
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($promptFile, $prompt, $utf8)

$head0 = (git -C $wt rev-parse --short HEAD)
"[$stamp] $Agent $Stream start at $head0" | Tee-Object -FilePath $log

Push-Location $wt
try {
    if ($Agent -eq 'codex') {
        $cliArgs = @('exec', '--dangerously-bypass-approvals-and-sandbox', '-C', $wt, '-o', $last)
        if ($Model) { $cliArgs += @('-m', $Model) }
        $cliArgs += '-'
        Get-Content $promptFile -Raw -Encoding utf8 | & codex @cliArgs *>> $log
    } else {
        $cliArgs = @('--yolo', '--skip-trust', '-o', 'text')
        if ($Model) { $cliArgs += @('-m', $Model) }
        $cliArgs += @('-p', 'Follow every instruction in the stdin block above. Answer in Vietnamese.')
        Get-Content $promptFile -Raw -Encoding utf8 | & gemini @cliArgs 2>&1 | Tee-Object -FilePath $last | Out-File -Append -FilePath $log -Encoding utf8
    }
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}

$head1 = (git -C $wt rev-parse --short HEAD)
$commits = git -C $wt log --oneline "$head0..$head1"
$dirty = git -C $wt status --short
@"

=== RESULT $Agent $Stream exit=$code
head: $head0 -> $head1
commits:
$($commits -join "`n")
uncommitted:
$($dirty -join "`n")
last message: $last
"@ | Tee-Object -FilePath $log -Append
exit $code
