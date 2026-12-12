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
Stream: $Stream. Worktree: $wt.

## Task from the Manager
$Task
"@
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($promptFile, $prompt, $utf8)

$head0 = (git -C $wt rev-parse --short HEAD)
[IO.File]::WriteAllText($log, "[$stamp] $Agent $Stream start at $head0`r`n", $utf8)
Write-Output "[$stamp] $Agent $Stream start at $head0"

# Run through cmd.exe with file redirection: the prompt reaches the agent as raw UTF-8 bytes,
# and the agent's stderr (banners, progress) is logged instead of stopping this script.
$ErrorActionPreference = 'Continue'
$modelArg = if ($Model) { "-m $Model" } else { '' }
if ($Agent -eq 'codex') {
    $cmd = "codex exec --dangerously-bypass-approvals-and-sandbox -C `"$wt`" -o `"$last`" $modelArg - < `"$promptFile`" >> `"$log`" 2>&1"
} else {
    $cmd = "cd /d `"$wt`" && gemini --yolo --skip-trust -o text $modelArg -p `"Follow every instruction in the stdin block above. Answer in Vietnamese.`" < `"$promptFile`" > `"$last`" 2>> `"$log`""
}
cmd.exe /d /c $cmd
$code = $LASTEXITCODE
if ($Agent -eq 'gemini' -and (Test-Path $last)) { [IO.File]::AppendAllText($log, [IO.File]::ReadAllText($last, $utf8), $utf8) }

$head1 = (git -C $wt rev-parse --short HEAD)
$commits = git -C $wt log --oneline "$head0..$head1"
$dirty = git -C $wt status --short
$summary = @"

=== RESULT $Agent $Stream exit=$code
head: $head0 -> $head1
commits:
$($commits -join "`n")
uncommitted:
$($dirty -join "`n")
last message: $last
"@
[IO.File]::AppendAllText($log, $summary, $utf8)
Write-Output $summary
if (Test-Path $last) { Write-Output "--- last message ---"; Write-Output ([IO.File]::ReadAllText($last, $utf8)) }
exit $code
