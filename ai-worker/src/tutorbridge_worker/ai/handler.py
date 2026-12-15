"""PLAN_DRAFT handler. Provider and model must match the freshly claimed Spring policy."""

import os
from typing import IO, TYPE_CHECKING

from tutorbridge_worker.ai.drafting import Draft, Failure, Provider, TaskStopped, generate
from tutorbridge_worker.client import InternalClient
from tutorbridge_worker.model import ClaimedTask

if TYPE_CHECKING:
    from tutorbridge_worker.runner import TaskContext


class PlanHandler:
    def __init__(
        self,
        client: InternalClient,
        provider: Provider | None = None,
        *,
        provider_name: str | None = None,
        model: str | None = None,
    ) -> None:
        self._client = client
        self._provider = provider
        self._provider_name = provider_name
        self._model = model

    def __call__(self, task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Draft | Failure:
        subject = task.plan_draft
        if subject is None or context.should_stop():
            raise TaskStopped
        configured_provider = (
            self._provider_name if self._provider_name is not None else os.environ.get("TB_AI_PROVIDER", "")
        )
        configured_model = self._model if self._model is not None else os.environ.get("TB_AI_MODEL", "")
        if (
            self._provider is None
            or configured_provider != subject.provider
            or configured_model != subject.model
        ):
            # No external request was sent, so cost is known to be zero.
            return Failure("PROVIDER_ERROR", cost_vnd=0)
        evidence = self._client.plan_context(task.task_id, task.fencing_token)
        return generate(
            self._provider,
            evidence,
            subject.model,
            subject.max_cost_vnd,
            seconds_left=lambda: (context.deadline_at - context.clock()).total_seconds(),
            should_stop=context.should_stop,
        )
