"""D04 orchestration with fake API/processes only; never load .env or start the demo."""

import shutil
import subprocess
from pathlib import Path

import pytest

SHELL = shutil.which("powershell") or shutil.which("pwsh")
ROOT = Path(__file__).resolve().parents[2]
pytestmark = pytest.mark.skipif(SHELL is None, reason="PowerShell is required for demo script tests")


def run_ps(code: str) -> str:
    assert SHELL is not None
    result = subprocess.run(  # noqa: S603
        [SHELL, "-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop'; " + code],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    return result.stdout


def functions(script: str, names: list[str]) -> str:
    # Parse the entire script, but execute only functions. Top-level .env/HTTP/process I/O never runs.
    quoted = ",".join(f"'{name}'" for name in names)
    return f"""
    $errors=$null; $tokens=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile(
        (Join-Path $PWD 'scripts/demo/{script}.ps1'),[ref]$tokens,[ref]$errors)
    if ($errors.Count) {{ throw 'Script syntax failed' }}
    $names=@({quoted})
    $ast.FindAll({{param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and
        $n.Name -in $names}},$true) | ForEach-Object {{ Invoke-Expression $_.Extent.Text }}
    """


API = r"""
$script:enabled=$false; $script:puts=0; $script:polls=0; $script:cancelled=$false
$script:calls=New-Object Collections.Generic.List[string]
function Read-Class($Id) { return @{Data=@{effectiveGoalVersionId='goal'}} }
function Invoke-Api($Role,$Method,$Path,$Body=$null,$Headers=@{},$Expected=@(200)) {
    $script:calls.Add("$Role $Method $Path")
    if ($Path -eq '/admin/ai-policy') {
        if ($Method -eq 'PUT') {
            Assert-Smoke ($Role -eq 'QT-AI' -and $Headers['If-Match'] -eq '"1"') 'Policy precondition'
            Assert-Smoke ($Body.provider -eq 'openrouter' -and $Body.model -eq 'configured-model' -and
                $Body.moneyCapVnd -eq 3000) 'Policy configuration'
            $script:enabled=$Body.enabled; $script:puts++
            if ($script:scenario -eq 'enable-lost' -and $script:puts -eq 1) { throw 'Lost response' }
        }
        $spent=if($script:polls -gt 0){17}else{0}
        if ($script:scenario -eq 'missing-cost' -and $script:polls -gt 0) { $spent=$null }
        return @{ETag='"1"';Data=@{enabled=$script:enabled;version='new-policy';moneyCapVnd=3000;
            spentVnd=$spent;queuedJobs=0;runningJobs=0}}
    }
    if ($Path -like '*/ai-availability') { return @{Data=@{enabled=$true;policyVersion='new-policy'}} }
    if ($Path -eq '/classes/L1/sessions?limit=50') {
        return @{Data=@{items=@(@{id='session';state='PLANNED';during=@{start='2099-01-01T00:00:00Z'}})}}
    }
    if ($Path -like '*/publication') {
        if ($script:scenario -eq 'auto-publication' -and $script:polls -gt 0) {
            return @{Status=200;Data=@{planVersionId='draft'}}
        }
        return @{Status=404;Data=$null}
    }
    if ($Path -eq '/material-versions/source') {
        return @{Data=@{id='source';classId='L1';state='READY';accessEpoch=2}}
    }
    if ($Path -like '*/preparation-contexts') {
        Assert-Smoke ($Body.sources[0].materialVersionId -eq 'source' -and
            $Body.configVersion -eq 'new-policy') 'Context snapshot'
        return @{Data=@{id='context'}}
    }
    if ($Path -eq '/classes/L1/ai-jobs') {
        Assert-Smoke ($Method -eq 'POST' -and $Body.contextId -eq 'context') 'AI job request'
        return @{Data=@{id='job';state='QUEUED'}}
    }
    if ($Path -eq '/ai-jobs/job/cancel') { $script:cancelled=$true; return @{} }
    if ($Path -eq '/ai-jobs/job') {
        $script:polls++
        $state=if($script:scenario -eq 'failed-job'){'FAILED'}else{'COMPLETED'}
        return @{Data=@{id='job';state=$state;resultPlanVersionId='draft'}}
    }
    if ($Path -eq '/plan-versions/draft') {
        if ($Role -eq 'PH-A') {
            Assert-Smoke (404 -in $Expected) 'Parent draft denial not checked'
            $script:parentDenied=$true; return @{Status=404}
        }
        $state=if($script:scenario -eq 'approved'){'APPROVED'}else{'DRAFT'}
        $source=if($script:scenario -eq 'foreign-citation'){'foreign'}else{'source'}
        $citations=if($script:scenario -eq 'no-citations'){@()}else{
            @(@{materialVersionId=$source;segmentId='segment'})
        }
        return @{Data=@{state=$state;origin='AI';classId='L1';contextId='context';
            citations=$citations;title='private-sentinel'}}
    }
    if ($Path -eq '/source-segments/segment') {
        $source=if($script:scenario -eq 'foreign-segment'){'foreign'}else{'source'}
        return @{Data=@{id='segment';materialVersionId=$source}}
    }
    throw "Unexpected fake API request: $Method $Path"
}
"""


@pytest.mark.parametrize(
    "scenario",
    [
        "success",
        "failed-job",
        "timeout",
        "approved",
        "foreign-citation",
        "foreign-segment",
        "no-citations",
        "auto-publication",
        "missing-cost",
        "enable-lost",
    ],
)
def test_d04_ai_smoke_checks_real_api_states_and_always_disables(scenario: str) -> None:
    output = run_ps(
        functions("smoke", ["Assert-Smoke", "Invoke-AiSmoke"])
        + API
        + f"$script:scenario='{scenario}';"
        + r"""
        $failed=$false; $reason=''
        try {
            $timeout=if($script:scenario -eq 'timeout'){0}else{2}
            Invoke-AiSmoke L1 source configured-model -TimeoutSeconds $timeout -PollSeconds 0
        } catch { $failed=$true; $reason=$_.Exception.Message }
        Assert-Smoke (-not $script:enabled -and $script:puts -eq 2) 'Policy was not disabled'
        Assert-Smoke ($failed -eq ($script:scenario -ne 'success')) 'Wrong smoke result'
        $expectedReason=@{
            'failed-job'='AI khong COMPLETED'; 'timeout'='AI khong COMPLETED';
            'approved'='Ket qua AI khong phai nhap'; 'foreign-citation'='Trich dan AI ngoai';
            'foreign-segment'='Trich dan AI khong co'; 'no-citations'='Nhap AI khong co';
            'auto-publication'='AI da tu thay doi'; 'missing-cost'='Thieu chi phi VND';
            'enable-lost'='Lost response'
        }
        if ($failed) { Assert-Smoke ($reason.Contains($expectedReason[$script:scenario])) 'Failure cause' }
        Assert-Smoke ($script:cancelled -eq ($script:scenario -eq 'timeout')) 'Queued job cancellation failed'
        if ($script:scenario -eq 'success') { Assert-Smoke $script:parentDenied 'Parent isolation' }
        """
    )
    assert "private-sentinel" not in output


def test_demo_worker_start_inherits_settings_and_can_be_disabled() -> None:
    run_ps(
        functions("up", ["Start-DemoWorker"])
        + r"""
        $root=$PWD; $script:calls=0
        function Start-Logged($Name,$File,$Arguments,$Dir) {
            if ($Name -ne 'ai-worker' -or $File -ne 'python' -or
                $Arguments -ne '-m uv run --locked python -m tutorbridge_worker' -or
                $Dir -ne (Join-Path $root 'ai-worker')) { throw 'Wrong worker launch' }
            $script:calls++
        }
        $env:TB_INTERNAL_TOKEN=''; Start-DemoWorker -Disabled
        if ($script:calls) { throw 'NoWorker launched worker' }
        $failed=$false
        try { Start-DemoWorker } catch { $failed=$true }
        if (-not $failed -or $script:calls) { throw 'Missing token accepted' }
        $env:TB_INTERNAL_TOKEN='synthetic-token-for-settings-tests-only'
        $env:TB_INTERNAL_URL='http://127.0.0.1:9999/internal/v1'
        Start-DemoWorker
        if ($script:calls -ne 1 -or $env:TB_INTERNAL_URL -ne 'http://127.0.0.1:9999/internal/v1') {
            throw 'Worker settings were overwritten'
        }
        $env:TB_INTERNAL_URL=''; Start-DemoWorker
        if ($script:calls -ne 2 -or $env:TB_INTERNAL_URL -ne 'http://localhost:8080/internal/v1') {
            throw 'Local worker URL default failed'
        }
        """
    )


def test_demo_down_kills_only_recorded_process_with_matching_creation_time() -> None:
    run_ps(
        functions("down", ["Stop-DemoProcess"])
        + r"""
        $script:kills=0
        function Get-Process($Id) { return @{StartTime=[DateTime]::new(123456789,[DateTimeKind]::Utc)} }
        function taskkill { $script:kills++ }
        Stop-DemoProcess 'ai-worker 123 123456789'
        if ($script:kills -ne 1) { throw 'Owned process not stopped' }
        Stop-DemoProcess 'ai-worker 123 999'
        Stop-DemoProcess 'ai-worker 123'
        Stop-DemoProcess 'unknown 123 123456789'
        Stop-DemoProcess 'ai-worker 0 /T /F'
        if ($script:kills -ne 1) { throw 'Unowned process stopped' }
        """
    )


def test_demo_start_records_creation_time_and_hidden_logs() -> None:
    run_ps(
        functions("up", ["Start-Logged"])
        + r"""
        $logs=Join-Path $PWD 'unused-test-logs'
        function Start-Process($FilePath,$ArgumentList,$WorkingDirectory,$WindowStyle,
                $RedirectStandardOutput,$RedirectStandardError,[switch]$PassThru) {
            if ($WindowStyle -ne 'Hidden' -or -not $PassThru -or
                $RedirectStandardOutput -ne (Join-Path $logs 'demo-ai-worker.log') -or
                $RedirectStandardError -ne (Join-Path $logs 'demo-ai-worker.err.log')) { throw 'Flags' }
            return @{Id=123;StartTime=[DateTime]::new(123456789,[DateTimeKind]::Utc)}
        }
        function Add-Content($Path,$Value) {
            if ($Path -ne (Join-Path $logs 'demo.pids') -or $Value -ne 'ai-worker 123 123456789') {
                throw 'Process identity missing'
            }
            $script:recorded=$true
        }
        Start-Logged ai-worker python 'synthetic arguments' $PWD
        if (-not $script:recorded) { throw 'No pid file record' }
        """
    )
