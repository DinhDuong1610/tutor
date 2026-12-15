"""AI worker routing and provider-free behavior. All generated content below is synthetic tests."""

from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import Mock
from uuid import uuid4

import pytest

from tutorbridge_worker.ai.drafting import Context, Draft, Failure, Reply, TaskStopped
from tutorbridge_worker.ai.handler import PlanHandler
from tutorbridge_worker.ai.openrouter import OpenRouterProvider
from tutorbridge_worker.client import InternalClient, Rejected, TaskGone, Unavailable
from tutorbridge_worker.model import ClaimedTask, PlanDraftSubject, TaskKind
from tutorbridge_worker.runner import TaskContext, Worker


def claimed() -> ClaimedTask:
    now = datetime.now(UTC)
    task_id = uuid4()
    return ClaimedTask(
        task_id,
        TaskKind.PLAN_DRAFT,
        1,
        now + timedelta(seconds=30),
        now + timedelta(seconds=120),
        None,
        PlanDraftSubject(task_id, "synthetic", "test-model", 3000),
    )


def evidence() -> Context:
    return Context.parse(
        {
            "sessionTopic": "Synthetic algebra",
            "gradeLevel": 8,
            "subject": "MATH",
            "durationMinutes": 90,
            "classGoal": "Synthetic goal",
            "confirmedLogSummaries": [],
            "sources": [
                {
                    "materialVersionId": str(uuid4()),
                    "segmentId": str(uuid4()),
                    "locator": "Page 1",
                    "text": "Synthetic algebra evidence",
                }
            ],
        }
    )


def provider() -> Mock:
    p = Mock()
    p.generate.return_value = Reply(
        {
            "title": "Synthetic lesson",
            "goal": "Synthetic goal",
            "activities": [
                {
                    "kind": "PRACTICE",
                    "content": "Synthetic activity",
                    "minutes": 90,
                    "citedSegmentIds": ["source-1"],
                }
            ],
        },
        "synthetic-request",
        750,
    )
    return p


def test_missing_provider_reports_known_zero_cost_and_never_reads_source() -> None:
    client = Mock(spec=InternalClient)
    task = claimed()
    result = PlanHandler(client)(task, None, TaskContext(task.deadline_at))
    assert result == Failure("PROVIDER_ERROR", cost_vnd=0)
    client.plan_context.assert_not_called()


def test_fk18_main_registers_only_configured_openrouter(monkeypatch: pytest.MonkeyPatch) -> None:
    from tutorbridge_worker import __main__

    monkeypatch.setenv("TB_INTERNAL_URL", "http://localhost:8080/internal/v1")
    monkeypatch.setenv("TB_INTERNAL_TOKEN", "synthetic-internal-token-for-tests-only")
    monkeypatch.setenv("TB_AI_PROVIDER", "stale-provider")
    monkeypatch.setenv("TB_AI_MODEL", "stale-model")
    monkeypatch.setattr(__main__, "install_signal_handlers", Mock())
    worker = Mock()
    monkeypatch.setattr(__main__, "Worker", worker)
    for configured in [False, True]:
        if configured:
            monkeypatch.setenv("OPENROUTER_API_KEY", "synthetic-key")
            monkeypatch.setenv("TB_AI_USD_VND_RATE", "25000")
            monkeypatch.setenv("OPENROUTER_MODEL", "configured-model")
            monkeypatch.setenv("OPENROUTER_BASE_URL", "https://example.test/v1")
        else:
            monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
        __main__.main()
        handler = worker.call_args.args[2][TaskKind.PLAN_DRAFT]
        assert isinstance(handler, PlanHandler)
        client = Mock(spec=InternalClient)
        client.plan_context.return_value = evidence()
        task = claimed()
        task = ClaimedTask(
            task.task_id,
            task.kind,
            task.fencing_token,
            task.lease_until,
            task.deadline_at,
            None,
            PlanDraftSubject(task.task_id, "openrouter", "configured-model", 3000),
        )
        if configured:
            fake = provider()
            monkeypatch.setattr(OpenRouterProvider, "generate", fake.generate)
            handler._client = client
            result = handler(task, None, TaskContext(task.deadline_at))
            assert isinstance(result, Draft)
            fake.generate.assert_called_once()
        else:
            assert handler(task, None, TaskContext(task.deadline_at)) == Failure("PROVIDER_ERROR", cost_vnd=0)
        worker.return_value.run.assert_called()


def test_calls_authorized_context_before_one_provider_request(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TB_AI_PROVIDER", "synthetic")
    monkeypatch.setenv("TB_AI_MODEL", "test-model")
    client = Mock(spec=InternalClient)
    client.plan_context.return_value = evidence()
    p = provider()
    task = claimed()
    result = PlanHandler(client, p)(task, None, TaskContext(task.deadline_at))
    assert isinstance(result, Draft)
    assert result.cost_vnd == 750
    client.plan_context.assert_called_once_with(task.task_id, 1)
    p.generate.assert_called_once()


def test_revoked_context_prevents_provider_request(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TB_AI_PROVIDER", "synthetic")
    monkeypatch.setenv("TB_AI_MODEL", "test-model")
    client = Mock(spec=InternalClient)
    client.plan_context.side_effect = TaskGone("getPlanDraftContext", 409, "SOURCE_REVOKED")
    p = provider()
    task = claimed()
    with pytest.raises(TaskGone):
        PlanHandler(client, p)(task, None, TaskContext(task.deadline_at))
    p.generate.assert_not_called()


def test_stopped_task_sends_nothing() -> None:
    client = Mock(spec=InternalClient)
    task = claimed()
    context = TaskContext(task.deadline_at)
    context.lost.set()
    with pytest.raises(TaskStopped):
        PlanHandler(client)(task, None, context)
    client.assert_not_called()


@pytest.mark.parametrize(
    "outcome", [Failure("PROVIDER_ERROR", cost_vnd=0), Draft("Synthetic", "Goal", (), "id", 700)]
)
def test_runner_routes_ai_outcomes_to_ai_endpoints_only(outcome: Draft | Failure) -> None:
    client = Mock(spec=InternalClient)
    task = claimed()
    worker = Worker(client, "synthetic-worker", {TaskKind.PLAN_DRAFT: PlanHandler(client)})
    worker._deliver(task, outcome, TaskContext(task.deadline_at))
    if isinstance(outcome, Draft):
        client.submit_plan.assert_called_once_with(task.task_id, 1, outcome)
        client.fail_plan.assert_not_called()
    else:
        client.fail_plan.assert_called_once_with(task.task_id, 1, outcome)
        client.submit_plan.assert_not_called()
    client.fail.assert_not_called()
    client.submit_extraction.assert_not_called()


def test_runner_retries_delivery_without_recalling_provider() -> None:
    client = Mock(spec=InternalClient)
    task = claimed()
    client.submit_plan.side_effect = [Unavailable("submitPlanDraft", 503, None), True]
    draft = Draft("Synthetic", "Goal", (), "request", 700)
    worker = Worker(client, "synthetic-worker", {TaskKind.PLAN_DRAFT: PlanHandler(client)})
    worker._deliver(task, draft, TaskContext(task.deadline_at))
    assert client.submit_plan.call_count == 2
    assert client.submit_plan.call_args_list[0] == client.submit_plan.call_args_list[1]


def test_rejected_draft_reports_actual_cost_without_extraction_failure() -> None:
    client = Mock(spec=InternalClient)
    client.submit_plan.side_effect = Rejected("submitPlanDraft", 422, "INVALID_OUTPUT")
    task = claimed()
    draft = Draft("Synthetic", "Goal", (), "request", 700)
    worker = Worker(client, "synthetic-worker", {TaskKind.PLAN_DRAFT: PlanHandler(client)})
    worker._deliver(task, draft, TaskContext(task.deadline_at))
    client.fail_plan.assert_called_once_with(task.task_id, 1, Failure("INVALID_OUTPUT", "request", 700))
    client.fail.assert_not_called()


def test_client_uses_contract_paths_and_204() -> None:
    client = InternalClient("http://localhost/internal/v1", "synthetic-token")
    client._json = Mock(return_value=(204, None))  # type: ignore[method-assign]
    task = claimed()
    draft = Draft("Synthetic", "Goal", (), "request", 700)
    assert client.submit_plan(task.task_id, 1, draft)
    client._json.assert_called_with(
        "submitPlanDraft", "POST", f"/tasks/{task.task_id}/plan-draft", draft.body(1)
    )
    assert client.fail_plan(task.task_id, 1, Failure("PROVIDER_ERROR", cost_vnd=0))


def test_client_parses_authorized_context_and_rejects_unexpected_status() -> None:
    client = InternalClient("http://localhost/internal/v1", "synthetic-token")
    task = claimed()
    raw: dict[str, Any] = {
        "sessionTopic": "Synthetic",
        "gradeLevel": 8,
        "subject": "MATH",
        "durationMinutes": 90,
        "classGoal": "Goal",
        "confirmedLogSummaries": [],
        "sources": [
            {
                "materialVersionId": str(uuid4()),
                "segmentId": str(uuid4()),
                "locator": "Page",
                "text": "Text",
            }
        ],
    }
    client._json = Mock(return_value=(200, raw))  # type: ignore[method-assign]
    assert client.plan_context(task.task_id, 1).duration_minutes == 90
    with pytest.raises(Unavailable):
        client.fail_plan(task.task_id, 1, Failure("PROVIDER_ERROR"))
