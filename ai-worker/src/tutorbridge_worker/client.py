"""Client of /internal/v1 (contracts/internal-openapi.yaml), standard library only.

Every error becomes one of four exceptions, so the loop decides on kinds, never on status codes:
TaskGone (404, 409: stop and send nothing more for the task), Unauthorized (401: the token is wrong,
stop the worker), Rejected (400, 413: the worker sent something the contract refuses, a bug) and
Unavailable (5xx, network, timeouts: try again later).

The service token goes only into the Authorization header. It is never logged, never part of an
exception message and never in repr() of the client.
"""

import hashlib
import http.client
import json
import tempfile
import urllib.error
import urllib.request
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import IO, Any
from uuid import UUID

from tutorbridge_worker.ai.drafting import Context, Draft
from tutorbridge_worker.ai.drafting import Failure as PlanFailure
from tutorbridge_worker.embedding import EmbeddingInput, EmbeddingResult
from tutorbridge_worker.model import (
    ClaimedTask,
    Extraction,
    Failure,
    Lease,
    ProtocolError,
    TaskKind,
    extraction_body,
    failure_body,
    parse_claimed_task,
    parse_lease,
    parse_outcome_state,
)

CHUNK = 64 * 1024
# Above this size a downloaded file goes to a temporary file on disk instead of memory.
SPOOL_LIMIT = 1024 * 1024


class ClientError(Exception):
    """Base of the errors below. The message holds the operation, the status and the problem code."""

    def __init__(self, operation: str, status: int | None, code: str | None) -> None:
        super().__init__(f"{operation}: status {status}, code {code}")
        self.operation = operation
        self.status = status
        self.code = code


class TaskGone(ClientError):
    """404 or 409 (STALE_FENCING, TASK_CLOSED): another claim owns the task or it has ended."""


class Unauthorized(ClientError):
    """401: Spring does not accept the service token."""


class Rejected(ClientError):
    """400 or 413: the request breaks the contract."""


class Unavailable(ClientError):
    """5xx, a network error, a timeout or an answer that does not parse."""


class ChecksumMismatch(Exception):
    """The file Spring streamed differs in size or SHA-256 from what the claim declared."""


class InternalClient:
    def __init__(self, base_url: str, token: str, *, timeout: float = 30.0) -> None:
        if not token:
            raise ValueError("the service token is empty")
        if not base_url.startswith(("http://", "https://")):
            raise ValueError("the base URL must be http or https")
        self._base = base_url.rstrip("/")
        self._token = token
        self._timeout = timeout

    def __repr__(self) -> str:
        return f"InternalClient({self._base!r})"

    def claim(self, worker_id: str, kinds: list[TaskKind]) -> ClaimedTask | None:
        body = {"workerId": worker_id, "kinds": [k.value for k in kinds]}
        status, data = self._json("claimTask", "POST", "/tasks/claim", body)
        if status == 204:
            return None
        return _parsed("claimTask", parse_claimed_task, data)

    def heartbeat(self, task_id: UUID, token: int) -> Lease:
        _, data = self._json("heartbeatTask", "POST", f"/tasks/{task_id}/heartbeat", {"fencingToken": token})
        return _parsed("heartbeatTask", parse_lease, data)

    def submit_extraction(self, task_id: UUID, token: int, result: Extraction) -> str:
        """Returns the task state Spring reports, COMPLETED."""
        body = extraction_body(token, result)
        _, data = self._json("submitExtraction", "PUT", f"/tasks/{task_id}/extraction", body)
        return _parsed("submitExtraction", parse_outcome_state, data)

    def fail(self, task_id: UUID, token: int, failure: Failure) -> str:
        """Returns the task state Spring reports: FAILED, or QUEUED when it retries a worker fault."""
        _, data = self._json("failTask", "PUT", f"/tasks/{task_id}/failure", failure_body(token, failure))
        return _parsed("failTask", parse_outcome_state, data)

    def plan_context(self, task_id: UUID, token: int) -> Context:
        _, data = self._json(
            "getPlanDraftContext", "GET", f"/tasks/{task_id}/plan-draft-context?fencingToken={token}", None
        )
        return _parsed("getPlanDraftContext", Context.parse, data)

    def embedding_input(self, task_id: UUID, token: int) -> EmbeddingInput:
        _, data = self._json(
            "getEmbeddingInput", "GET", f"/tasks/{task_id}/embedding-input?fencingToken={token}", None
        )
        return _parsed("getEmbeddingInput", EmbeddingInput.parse, data)

    def submit_embedding(self, task_id: UUID, token: int, result: EmbeddingResult) -> bool:
        status, _ = self._json("submitEmbedding", "POST", f"/tasks/{task_id}/embedding", result.body(token))
        if status != 204:
            raise Unavailable("submitEmbedding", status, "UNEXPECTED_STATUS")
        return True

    def submit_plan(self, task_id: UUID, token: int, draft: Draft) -> bool:
        status, _ = self._json("submitPlanDraft", "POST", f"/tasks/{task_id}/plan-draft", draft.body(token))
        if status != 204:
            raise Unavailable("submitPlanDraft", status, "UNEXPECTED_STATUS")
        return True

    def fail_plan(self, task_id: UUID, token: int, failure: PlanFailure) -> bool:
        status, _ = self._json(
            "failPlanDraft", "PUT", f"/tasks/{task_id}/plan-draft-failure", failure.body(token)
        )
        if status != 204:
            raise Unavailable("failPlanDraft", status, "UNEXPECTED_STATUS")
        return True

    def read_file(self, task_id: UUID, token: int, size: int, sha256: str) -> IO[bytes]:
        """Downloads the file of an EXTRACTION task and checks it against the claim before returning.

        Reads at most size + 1 bytes, so a larger answer is refused without being stored whole.
        The caller closes the returned file.
        """
        request = self._request("GET", f"/tasks/{task_id}/file?fencingToken={token}", None)
        out = tempfile.SpooledTemporaryFile(max_size=SPOOL_LIMIT)  # noqa: SIM115 - returned open
        try:
            digest = hashlib.sha256()
            received = 0
            with _network("readTaskFile"), self._open("readTaskFile", request) as response:
                while received <= size:
                    chunk = response.read(min(CHUNK, size + 1 - received))
                    if not chunk:
                        # read(n) returns short instead of raising when the connection drops: bytes
                        # still owed by Content-Length mean a cut transfer, not a file that differs.
                        if getattr(response, "length", None):
                            raise Unavailable("readTaskFile", 200, "TRUNCATED")
                        break
                    received += len(chunk)
                    digest.update(chunk)
                    out.write(chunk)
            if received != size or digest.hexdigest() != sha256:
                raise ChecksumMismatch(
                    f"readTaskFile: {received} bytes against {size} declared, or hash differs"
                )
            out.seek(0)
            return out
        except BaseException:
            out.close()
            raise

    def _request(self, method: str, path: str, body: dict[str, Any] | None) -> urllib.request.Request:
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
        # S310: the scheme is checked to be http or https in __init__.
        request = urllib.request.Request(self._base + path, data=data, method=method)  # noqa: S310
        request.add_header("Authorization", f"Bearer {self._token}")
        request.add_header("Accept", "application/json, application/problem+json")
        if data is not None:
            request.add_header("Content-Type", "application/json")
        return request

    def _json(self, operation: str, method: str, path: str, body: dict[str, Any] | None) -> tuple[int, Any]:
        with _network(operation), self._open(operation, self._request(method, path, body)) as response:
            status: int = response.status
            raw = response.read()
        if status == 204 or not raw:
            return status, None
        try:
            return status, json.loads(raw)
        except ValueError as e:
            raise Unavailable(operation, status, "UNPARSABLE_BODY") from e

    def _open(self, operation: str, request: urllib.request.Request) -> Any:
        try:
            return urllib.request.urlopen(request, timeout=self._timeout)  # noqa: S310 - see _request
        except urllib.error.HTTPError as e:
            with e:
                code = _problem_code(e)
            raise _error_for(operation, e.code, code) from None


@contextmanager
def _network(operation: str) -> Iterator[None]:
    """Connecting and reading the body alike: refused or reset connections, DNS, timeouts and a body
    cut short (http.client.IncompleteRead, not an OSError) become Unavailable. Messages hold no secret."""
    try:
        yield
    except (OSError, http.client.HTTPException) as e:
        raise Unavailable(operation, None, type(e).__name__) from None


def _parsed[T](operation: str, parse: Callable[[Any], T], data: Any) -> T:
    try:
        return parse(data)
    except ProtocolError as e:
        raise Unavailable(operation, 200, "UNEXPECTED_BODY") from e


def _problem_code(error: urllib.error.HTTPError) -> str | None:
    try:
        body = json.loads(error.read(64 * 1024))
    except ValueError, OSError:
        return None
    code = body.get("code") if isinstance(body, dict) else None
    return code if isinstance(code, str) else None


def _error_for(operation: str, status: int, code: str | None) -> ClientError:
    if status in (404, 409):
        return TaskGone(operation, status, code)
    if status == 401:
        return Unauthorized(operation, status, code)
    if status in (400, 413, 422):
        return Rejected(operation, status, code)
    return Unavailable(operation, status, code)
