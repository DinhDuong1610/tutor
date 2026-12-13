"""Opt-in Spring/PostgreSQL integration helper; synthetic provider exists only in tests."""

import json
import os
import sys
import threading

from tutorbridge_worker.ai.drafting import Draft, Failure, Reply, Request
from tutorbridge_worker.ai.handler import PlanHandler
from tutorbridge_worker.client import InternalClient
from tutorbridge_worker.model import TaskKind
from tutorbridge_worker.runner import Timing, Worker


class SyntheticProvider:
    def generate(self, request: Request, *, timeout_seconds: float) -> Reply:
        data = json.loads(request.data)
        assert "materialVersionId" not in request.data
        assert "tutorId" not in request.data
        return Reply(
            {
                "title": "Synthetic integration draft",
                "goal": "Synthetic algebra goal",
                "activities": [
                    {
                        "kind": "PRACTICE",
                        "content": "Synthetic algebra activity",
                        "minutes": data["durationMinutes"],
                        "citedSegmentIds": [data["sources"][0]["id"]],
                    }
                ],
            },
            "synthetic-smoke-request",
            750,
        )


class Client(InternalClient):
    worker: Worker
    delivered = False

    def submit_plan(self, task_id, token: int, draft: Draft) -> bool:  # type: ignore[no-untyped-def]
        result = super().submit_plan(task_id, token, draft)
        self.delivered = True
        self.worker.request_stop()
        return result

    def fail_plan(self, task_id, token: int, failure: Failure) -> bool:  # type: ignore[no-untyped-def]
        result = super().fail_plan(task_id, token, failure)
        self.delivered = True
        self.worker.request_stop()
        return result


if __name__ == "__main__":
    client = Client(os.environ["TB_INTERNAL_URL"], os.environ["TB_INTERNAL_TOKEN"])
    synthetic = len(sys.argv) > 1 and sys.argv[1] == "synthetic"
    os.environ["TB_AI_PROVIDER"] = "synthetic-test"
    os.environ["TB_AI_MODEL"] = "test-model"
    worker = Worker(
        client,
        "synthetic-ai-smoke",
        {
            TaskKind.PLAN_DRAFT: PlanHandler(client, SyntheticProvider() if synthetic else None),
        },
        timing=Timing(poll=0.05),
    )
    client.worker = worker
    timer = threading.Timer(20, worker.request_stop)
    timer.start()
    try:
        worker.run()
    finally:
        timer.cancel()
    if not client.delivered:
        raise SystemExit("No AI result delivered")
    print("delivered=1")
