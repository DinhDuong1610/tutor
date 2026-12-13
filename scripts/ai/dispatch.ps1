<#
.SYNOPSIS
  Manager (Claude) gives one task to Codex or Gemini, run headless in the stream's worktree.
  -Agent antigravity sends the task to Gemini inside the running Antigravity app (agentapi of its
  language server) and waits for the report file the agent writes as its last step.
.EXAMPLE
  ./scripts/ai/dispatch.ps1 -Agent codex -Stream S3 -Task "Implement TX17 ..."
  ./scripts/ai/dispatch.ps1 -Agent antigravity -Stream S7 -Task "Build AD06 ..." -Model pro
#>
param(
    [Parameter(Mandatory)][ValidateSet('codex', 'gemini', 'antigravity')][string]$Agent,
    [Parameter(Mandatory)][ValidatePattern('^S\d+b?$')][string]$Stream,
    [Parameter(Mandatory)][string]$Task,
    [string]$Model = '',
    [int]$TimeoutMinutes = 360,
    [int]$StallMinutes = 45,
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
# JDK 25 cannot open its loopback pipe under the 8.3 short TEMP path of this machine
# ("Unable to establish loopback connection" in Gradle): give agents a short temp folder.
New-Item -ItemType Directory -Force 'C:\gtmp' | Out-Null
$env:TEMP = 'C:\gtmp'
$env:TMP = 'C:\gtmp'
$jdk25 = Get-ChildItem (Join-Path $env:USERPROFILE '.gradle\jdks') -Directory -Filter '*25*' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($jdk25) { $env:JAVA_HOME = $jdk25.FullName }
# uv >= 0.13.9 installed as a uv tool (the winget copy is 0.11 and locked); certificates from the system store.
$env:PATH = (Join-Path $env:USERPROFILE '.local\bin') + ';' + $env:PATH
$env:UV_SYSTEM_CERTS = '1'
if ($Agent -eq 'antigravity') {
    # The hub file of the running Antigravity app gives the local address and CSRF token.
    $hub = Get-ChildItem (Join-Path $env:USERPROFILE '.gemini\antigravity\daemon') -Filter 'hub_*.json' |
        Sort-Object LastWriteTime | Select-Object -Last 1
    if (-not $hub) { throw 'Antigravity is not running (no hub file).' }
    $hubInfo = Get-Content $hub.FullName -Raw | ConvertFrom-Json
    $env:ANTIGRAVITY_LS_ADDRESS = "127.0.0.1:$($hubInfo.httpPort)"
    $env:ANTIGRAVITY_CSRF_TOKEN = $hubInfo.csrfToken
    $ls = Join-Path $env:LOCALAPPDATA 'Programs\antigravity\resources\bin\language_server.exe'
    $done = "$base.done.md"
    $agyModel = if ($Model) { $Model } else { 'pro' }
    $message = "You are the frontend agent of the TutorBridge project, working for the Manager (Claude). " +
        "Your working folder is $wt (a git worktree on its own branch). Run every shell command from that folder and edit files only inside it. " +
        "First read the task file $promptFile (UTF-8) and follow every instruction in it. " +
        "When the task is finished, or you are blocked, write your final report in Vietnamese to $done (UTF-8): what is done, commits, test commands and real results, questions for the Manager. Writing that file must be your last action."
    $raw = cmd.exe /d /c "`"$ls`" agentapi new-conversation --model=$agyModel --title=`"TB $Stream $stamp`" `"$message`" 2>&1"
    [IO.File]::AppendAllText($log, (($raw -join "`n") + "`n"), $utf8)
    $conv = (($raw -join "`n") | ConvertFrom-Json).response.newConversation.conversationId
    if (-not $conv) { throw "agentapi did not start a conversation: $raw" }
    Write-Output "antigravity conversation $conv"
    $convDb = Join-Path $env:USERPROFILE ".gemini\antigravity\conversations\$conv.db"
    $t0 = Get-Date
    $code = 1
    while ($true) {
        Start-Sleep -Seconds 20
        if (Test-Path $done) { Start-Sleep -Seconds 5; Copy-Item $done $last -Force; $code = 0; break }
        $elapsed = ((Get-Date) - $t0).TotalMinutes
        if ($elapsed -gt $TimeoutMinutes) { [IO.File]::AppendAllText($log, "TIMEOUT after $TimeoutMinutes min`n", $utf8); $code = 124; break }
        if ((Test-Path $convDb) -and $elapsed -gt $StallMinutes -and
            ((Get-Date) - (Get-Item $convDb).LastWriteTime).TotalMinutes -gt $StallMinutes) {
            [IO.File]::AppendAllText($log, "STALLED: no activity for $StallMinutes min, conversation $conv`n", $utf8); $code = 125; break
        }
    }
} else {
    if ($Agent -eq 'codex') {
        $cmd = "codex exec --dangerously-bypass-approvals-and-sandbox -C `"$wt`" -o `"$last`" $modelArg - < `"$promptFile`" >> `"$log`" 2>&1"
    } else {
        $cmd = "cd /d `"$wt`" && gemini --yolo --skip-trust -o text $modelArg -p `"Follow every instruction in the stdin block above. Answer in Vietnamese.`" < `"$promptFile`" > `"$last`" 2>> `"$log`""
    }
    # codex exec can stay alive after writing its last message; watch it instead of blocking.
    $proc = Start-Process cmd.exe -ArgumentList '/d', '/c', $cmd -NoNewWindow -PassThru
    $null = $proc.Handle; $doneAt = $null; $code = $null
    while (-not $proc.WaitForExit(30000)) {
        if ($Agent -eq 'codex' -and (Test-Path $last) -and (Get-Item $last).Length -gt 0) {
            if (-not $doneAt) { $doneAt = Get-Date }
            elseif (((Get-Date) - $doneAt).TotalMinutes -ge 2) {
                [IO.File]::AppendAllText($log, "FINISHED-HUNG: last message written, process did not exit; stopped`n", $utf8)
                & taskkill.exe /PID $proc.Id /T /F | Out-Null; break
            }
        }
        if ((Test-Path $log) -and ((Get-Date) - (Get-Item $log).LastWriteTime).TotalMinutes -gt $StallMinutes) {
            [IO.File]::AppendAllText($log, "STALLED: no output for $StallMinutes min; stopped`n", $utf8)
            & taskkill.exe /PID $proc.Id /T /F | Out-Null; $code = 125; break
        }
    }
    if ($null -eq $code) { $code = if ($doneAt) { 0 } else { $proc.ExitCode } }
}
if ($Agent -ne 'codex' -and (Test-Path $last)) { [IO.File]::AppendAllText($log, [IO.File]::ReadAllText($last, $utf8), $utf8) }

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
