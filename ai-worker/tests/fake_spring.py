"""A stand-in for Spring's /internal/v1, in memory, for the worker tests.

It keeps the rules the worker depends on (#327, ADR-0005): claim hands out the oldest QUEUED task or a
RUNNING one whose lease has run out, each time with a fencing token one higher; every later call with
an older token gets 409 STALE_FENCING; a closed task gets 409 TASK_CLOSED; the same result sent again
with the same token gets the same 200; EXTRACTOR_TIMEOUT and EXTRACTOR_ERROR queue the task again at most
twice (Dinh, #327, 09/12/2026). It is not the real implementation (#329) and checks no
permission.
"""

import hashlib
import json
import threading
import time
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlsplit

TOKEN = "test-token-" + "x" * 40
RETRIED = {"EXTRACTOR_TIMEOUT", "EXTRACTOR_ERROR"}
PDF = "application/pdf"


@dataclass
class Task:
    task_id: str
    content: bytes
    declared_size: int
    declared_sha: str
    state: str = "QUEUED"
    token: int = 0
    worker: str | None = None
    lease_until: float = 0.0
    deadline: float = 0.0
    result: dict[str, Any] | None = None
    result_token: int | None = None
    result_state: str | None = None
    attempts_left: int = 2
    # (fencing token, operation, failure code or None, state answered) of every accepted end.
    history: list[tuple[int, str, str | None, str]] = field(default_factory=list)


@dataclass
class Call:
    operation: str
    fencing_token: int | None
    status: int


@dataclass
class FakeSpring:
    lease_seconds: float = 1.0
    deadline_seconds: float = 30.0
    tasks: dict[str, Task] = field(default_factory=dict)
    calls: list[Call] = field(default_factory=list)
    # operation -> statuses to answer before handling the call normally, consumed in order.
    inject: dict[str, list[int]] = field(default_factory=dict)
    # operation -> how many answers to cut short: headers promise more bytes than are sent.
    truncate: dict[str, int] = field(default_factory=dict)
    lock: threading.Lock = field(default_factory=threading.Lock)
    url: str = ""

    def add_task(self, content: bytes = b"%PDF-1.7 fake", *, declared: bytes | None = None) -> str:
        declared = content if declared is None else declared
        task_id = str(uuid.uuid4())
        with self.lock:
            self.tasks[task_id] = Task(task_id, content, len(declared), hashlib.sha256(declared).hexdigest())
        return task_id

    def ops(self) -> list[str]:
        with self.lock:
            return [c.operation for c in self.calls]

    def handle(
        self, operation: str, task_id: str | None, body: Any, header_token: int | None
    ) -> tuple[int, Any]:
        with self.lock:
            pending = self.inject.get(operation)
            if pending:
                status = pending.pop(0)
                return status, {"code": f"INJECTED_{status}"}
            now = time.monotonic()
            if operation == "claimTask":
                return self._claim(body, now)
            task = self.tasks.get(task_id or "")
            if task is None:
                return 404, {"code": "TASK_NOT_FOUND"}
            token = header_token if operation == "readTaskFile" else body.get("fencingToken")
            if token != task.token:
                return 409, {"code": "STALE_FENCING"}
            if operation in ("submitExtraction", "failTask") and task.result_token == token:
                if task.result == body:
                    return 200, {"taskId": task.task_id, "state": task.result_state}
                return 409, {"code": "TASK_CLOSED"}
            if task.state != "RUNNING" or now >= task.deadline:
                return 409, {"code": "TASK_CLOSED"}
            if operation == "heartbeatTask":
                task.lease_until = now + self.lease_seconds
                return 200, self._lease(task)
            if operation == "readTaskFile":
                return 200, task.content
            code = body.get("code") if operation == "failTask" else None
            if operation == "submitExtraction":
                task.state = "COMPLETED"
            elif code in RETRIED and task.attempts_left > 0:
                task.attempts_left -= 1
                task.state = "QUEUED"
            else:
                task.state = "FAILED"
            task.result = body
            task.result_token = token
            task.result_state = task.state
            task.history.append((token, operation, code, task.state))
            return 200, {"taskId": task.task_id, "state": task.state}

    def _claim(self, body: Any, now: float) -> tuple[int, Any]:
        for task in self.tasks.values():
            expired = task.state == "RUNNING" and now >= task.lease_until
            if task.state == "QUEUED" or expired:
                task.state = "RUNNING"
                task.token += 1
                task.worker = body["workerId"]
                task.lease_until = now + self.lease_seconds
                if task.deadline == 0.0:
                    task.deadline = now + self.deadline_seconds
                return 200, {
                    "taskId": task.task_id,
                    "kind": "EXTRACTION",
                    "planDraft": None,
                    "fencingToken": task.token,
                    **self._lease(task),
                    "extraction": {
                        "materialVersionId": str(uuid.uuid4()),
                        "mediaType": PDF,
                        "sizeBytes": task.declared_size,
                        "sha256": task.declared_sha,
                        "limits": {"maxPdfPages": 100, "maxCharacters": 200000},
                    },
                }
        return 204, None

    def _lease(self, task: Task) -> dict[str, str]:
        def wall(at: float) -> str:
            return (datetime.now(UTC) + timedelta(seconds=at - time.monotonic())).isoformat()

        return {"leaseUntil": wall(task.lease_until), "deadlineAt": wall(task.deadline)}


def _handler(spring: FakeSpring) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            pass

        def _route(self) -> tuple[str, str | None]:
            path = urlsplit(self.path).path.removeprefix("/internal/v1")
            if path == "/tasks/claim" and self.command == "POST":
                return "claimTask", None
            parts = path.split("/")
            if len(parts) == 4 and parts[1] == "tasks":
                op = {
                    ("POST", "heartbeat"): "heartbeatTask",
                    ("GET", "file"): "readTaskFile",
                    ("PUT", "extraction"): "submitExtraction",
                    ("PUT", "failure"): "failTask",
                }.get((self.command, parts[3]))
                if op:
                    return op, parts[2]
            return "unknown", None

        def _serve(self) -> None:
            operation, task_id = self._route()
            with spring.lock:
                cut = spring.truncate.get(operation, 0) > 0
                if cut:
                    spring.truncate[operation] -= 1
                    spring.calls.append(Call(operation, None, 200))
            if cut:
                length = int(self.headers.get("Content-Length") or 0)
                self.rfile.read(length)
                self.send_response(200)
                self.send_header("Content-Length", "1000")
                self.end_headers()
                self.wfile.write(b'{"taskId"')
                self.close_connection = True
                return
            token = None
            if self.headers.get("Authorization") != f"Bearer {TOKEN}":
                status, payload = 401, {"code": "UNAUTHORIZED"}
            elif operation == "unknown":
                status, payload = 404, {"code": "NO_ROUTE"}
            else:
                length = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(length)) if length else None
                raw = parse_qs(urlsplit(self.path).query).get("fencingToken", [None])[0]
                token = int(raw) if raw else (body or {}).get("fencingToken")
                status, payload = spring.handle(operation, task_id, body, int(raw) if raw else None)
            with spring.lock:
                spring.calls.append(Call(operation, token, status))
            self.send_response(status)
            if isinstance(payload, bytes):
                self.send_header("Content-Type", PDF)
                data = payload
            elif payload is None:
                data = b""
            else:
                self.send_header(
                    "Content-Type", "application/json" if status < 400 else "application/problem+json"
                )
                data = json.dumps(payload).encode()
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        do_GET = do_POST = do_PUT = _serve

    return Handler


@contextmanager
def running(spring: FakeSpring) -> Iterator[FakeSpring]:
    server = ThreadingHTTPServer(("127.0.0.1", 0), _handler(spring))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    spring.url = f"http://127.0.0.1:{server.server_address[1]}/internal/v1"
    try:
        yield spring
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
