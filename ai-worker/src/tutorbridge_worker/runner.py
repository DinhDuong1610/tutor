"""The claim loop of ADR-0005: claim, heartbeat while working, deliver once, stop safely.

Spring owns every decision (INV-40). The worker only follows three rules:
- A 404 or 409 on any call for a task (TaskGone) means the task is no longer ours: stop at once and
  send nothing more for it. Fencing in Spring rejects a late result anyway; the worker does not try.
- After deadlineAt Spring has already ended the task, so the worker sends nothing.
- A stop request (SIGTERM, Ctrl+C) lets the current task finish and claims nothing new. A task the
  worker abandons is claimed again by another worker when its lease runs out.

Logs carry the worker id, the task id, the kind and error codes only: no token and no file content
(INV-41, the contract's serviceAuth note).
"""

import logging
import signal
import threading
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from types import FrameType
from typing import IO, Protocol

from tutorbridge_worker.ai.drafting import Draft, TaskStopped
from tutorbridge_worker.ai.drafting import Failure as PlanFailure
from tutorbridge_worker.client import (
    ChecksumMismatch,
    InternalClient,
    Rejected,
    TaskGone,
    Unauthorized,
    Unavailable,
)
from tutorbridge_worker.embedding import EmbeddingResult
from tutorbridge_worker.model import ClaimedTask, Extraction, Failure, FailureCode, TaskKind

Outcome = Extraction | Failure | Draft | PlanFailure | EmbeddingResult

log = logging.getLogger(__name__)

Clock = Callable[[], datetime]


def utc_now() -> datetime:
    return datetime.now(UTC)


@dataclass
class TaskContext:
    """What a handler sees besides the task: whether to give up, and the hard end."""

    deadline_at: datetime
    clock: Clock = utc_now
    lost: threading.Event = field(default_factory=threading.Event)

    def should_stop(self) -> bool:
        """True once the task is no longer ours or its deadline has passed. Handlers check it often."""
        return self.lost.is_set() or self.clock() >= self.deadline_at


class Handler(Protocol):
    def __call__(self, task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome: ...


@dataclass(frozen=True)
class Timing:
    """Waits of the loop, in seconds. Tests shrink them; production keeps the defaults."""

    poll: float = 5.0
    backoff_first: float = 1.0
    backoff_max: float = 30.0
    beat_min: float = 1.0
    beat_max: float = 30.0


class Backoff:
    def __init__(self, first: float, cap: float) -> None:
        self._first = first
        self._cap = cap
        self._next = first

    def next(self) -> float:
        wait = self._next
        self._next = min(self._cap, self._next * 2)
        return wait

    def reset(self) -> None:
        self._next = self._first


class Fatal(Exception):
    """The worker cannot go on: Spring refuses its token or its claim. Fix the configuration."""


class Worker:
    def __init__(
        self,
        client: InternalClient,
        worker_id: str,
        handlers: Mapping[TaskKind, Handler],
        *,
        timing: Timing | None = None,
        clock: Clock = utc_now,
    ) -> None:
        if not handlers:
            raise ValueError("a worker needs at least one handler")
        self._client = client
        self._worker_id = worker_id
        self._handlers = dict(handlers)
        self._timing = timing or Timing()
        self._clock = clock
        self._stop = threading.Event()
        self._refused: str | None = None

    def request_stop(self) -> None:
        """Finish the current task, then return from run(). Safe from a signal handler."""
        self._stop.set()

    def run(self) -> None:
        """Claims and runs tasks until request_stop(). Raises Fatal when Spring refuses the worker."""
        backoff = Backoff(self._timing.backoff_first, self._timing.backoff_max)
        kinds = list(self._handlers)
        log.info("worker %s started for %s", self._worker_id, ",".join(kinds))
        while not self._stop.is_set():
            try:
                task = self._client.claim(self._worker_id, kinds)
            except (Unauthorized, Rejected) as e:
                log.error("worker %s: claim refused (%s)", self._worker_id, e)
                raise Fatal(str(e)) from None
            except Unavailable as e:
                wait = backoff.next()
                log.warning("worker %s: claim failed (%s), retry in %.1fs", self._worker_id, e, wait)
                self._stop.wait(wait)
                continue
            backoff.reset()
            if task is None:
                self._stop.wait(self._timing.poll)
                continue
            self._run(task)
        if self._refused is not None:
            raise Fatal(self._refused)
        log.info("worker %s stopped", self._worker_id)

    def _run(self, task: ClaimedTask) -> None:
        log.info("task %s (%s) claimed with token %d", task.task_id, task.kind, task.fencing_token)
        context = TaskContext(deadline_at=task.deadline_at, clock=self._clock)
        done = threading.Event()
        beat = threading.Thread(target=self._beat, args=(task, context, done), daemon=True)
        beat.start()
        try:
            outcome = self._produce(task, context)
            if outcome is not None:
                self._deliver(task, outcome, context)
        finally:
            done.set()
            beat.join()

    def _beat(self, task: ClaimedTask, context: TaskContext, done: threading.Event) -> None:
        lease_until = task.lease_until
        while True:
            # A third of what is left, so two beats may fail before the lease ends.
            left = (lease_until - self._clock()).total_seconds()
            wait = min(self._timing.beat_max, max(self._timing.beat_min, left / 3))
            if done.wait(wait):
                return
            try:
                lease_until = self._client.heartbeat(task.task_id, task.fencing_token).lease_until
            except TaskGone as e:
                log.warning("task %s lost (%s); stopping it", task.task_id, e)
                context.lost.set()
                return
            except Unauthorized as e:
                # Same as a 401 anywhere else: stop the task, send nothing more, end the worker.
                log.error("task %s: heartbeat refused (%s); stopping the worker", task.task_id, e)
                self._refused = str(e)
                self.request_stop()
                context.lost.set()
                return
            except (Rejected, Unavailable) as e:
                # Keep working: if another worker claims the task meanwhile, fencing rejects us later.
                log.warning("task %s: heartbeat failed (%s)", task.task_id, e)

    def _produce(self, task: ClaimedTask, context: TaskContext) -> Outcome | None:
        handler = self._handlers.get(task.kind)
        if handler is None:
            log.error("task %s: no handler for %s", task.task_id, task.kind)
            return None if task.kind is TaskKind.EMBEDDING else Failure(FailureCode.EXTRACTOR_ERROR)
        file: IO[bytes] | None = None
        try:
            if task.extraction is not None:
                file = self._read_file(task, context)
                if file is None:
                    return None
            try:
                outcome = handler(task, file, context)
            except TaskStopped:
                context.lost.set()
                return None
            except TaskGone:
                context.lost.set()
                return None
            except Unauthorized as e:
                self._refused = str(e)
                self.request_stop()
                context.lost.set()
                return None
            except Exception as e:
                # Only the type: the message of a parser error may quote file content (INV-41).
                log.error("task %s: handler raised %s", task.task_id, type(e).__name__)
                if task.kind is TaskKind.EMBEDDING:
                    return None
                return (
                    PlanFailure("PROVIDER_ERROR")
                    if task.kind is TaskKind.PLAN_DRAFT
                    else Failure(FailureCode.EXTRACTOR_ERROR)
                )
            return outcome
        except ChecksumMismatch:
            log.warning("task %s: file does not match the claim", task.task_id)
            return Failure(FailureCode.CHECKSUM_MISMATCH)
        except Rejected as e:
            # Reading the file broke the contract: a worker bug, retried by Spring as such.
            log.error("task %s: file request refused (%s)", task.task_id, e)
            return Failure(FailureCode.EXTRACTOR_ERROR)
        finally:
            if file is not None:
                file.close()

    def _read_file(self, task: ClaimedTask, context: TaskContext) -> IO[bytes] | None:
        assert task.extraction is not None  # noqa: S101 - checked by the caller
        subject = task.extraction
        return self._retry(
            task,
            context,
            "read file",
            lambda: self._client.read_file(
                task.task_id, task.fencing_token, subject.size_bytes, subject.sha256
            ),
        )

    def _deliver(self, task: ClaimedTask, outcome: Outcome, context: TaskContext) -> None:
        if isinstance(outcome, EmbeddingResult):
            embedding = outcome
            try:
                self._retry(
                    task,
                    context,
                    "submit embedding",
                    lambda: self._client.submit_embedding(task.task_id, task.fencing_token, embedding),
                )
            except Rejected:
                log.warning("task %s: embedding result refused; letting lease expire", task.task_id)
            return
        if isinstance(outcome, (Draft, PlanFailure)):
            try:
                if isinstance(outcome, Draft):
                    draft = outcome
                    self._retry(
                        task,
                        context,
                        "submit plan",
                        lambda: self._client.submit_plan(task.task_id, task.fencing_token, draft),
                    )
                else:
                    plan_failure = outcome
                    self._retry(
                        task,
                        context,
                        "fail plan",
                        lambda: self._client.fail_plan(task.task_id, task.fencing_token, plan_failure),
                    )
            except Rejected:
                # Preserve actual provider cost even when Spring refuses an invalid draft.
                if isinstance(outcome, Draft):
                    invalid_plan = PlanFailure(
                        "INVALID_OUTPUT", outcome.provider_request_id, outcome.cost_vnd
                    )
                    self._retry(
                        task,
                        context,
                        "fail plan",
                        lambda: self._client.fail_plan(task.task_id, task.fencing_token, invalid_plan),
                    )
            return
        if isinstance(outcome, Extraction):
            extraction = outcome
            try:
                sent = self._retry(
                    task,
                    context,
                    "submit",
                    lambda: self._client.submit_extraction(task.task_id, task.fencing_token, extraction),
                )
            except Rejected as e:
                # The result breaks the contract: a bug in the extractor, retried by Spring as such.
                log.error("task %s: result refused (%s)", task.task_id, e)
                outcome = Failure(FailureCode.EXTRACTOR_ERROR)
            else:
                if sent is not None:
                    log.info("task %s: result delivered", task.task_id)
                return
        failure = outcome
        try:
            sent = self._retry(
                task,
                context,
                "fail",
                lambda: self._client.fail(task.task_id, task.fencing_token, failure),
            )
        except Rejected as e:
            log.error("task %s: failure refused (%s)", task.task_id, e)
            return
        if sent is not None:
            # QUEUED: Spring retries EXTRACTOR_TIMEOUT and EXTRACTOR_ERROR with a new claim (#327).
            log.info("task %s: failed with %s, task now %s", task.task_id, failure.code, sent)

    def _retry[T](
        self, task: ClaimedTask, context: TaskContext, what: str, call: Callable[[], T]
    ) -> T | None:
        """Runs call until it succeeds. None when the task is lost, past its deadline or the token
        is refused; Rejected goes to the caller. Retrying a submit is safe: the same body with the
        same token gets the same 200 (contract)."""
        backoff = Backoff(self._timing.backoff_first, self._timing.backoff_max)
        while True:
            if context.should_stop():
                log.warning("task %s: %s skipped, task lost or past its deadline", task.task_id, what)
                return None
            try:
                return call()
            except TaskGone as e:
                log.warning("task %s: %s refused (%s); sending nothing more", task.task_id, what, e)
                context.lost.set()
                return None
            except Unauthorized as e:
                log.error("task %s: %s refused (%s)", task.task_id, what, e)
                self._refused = str(e)
                self.request_stop()
                return None
            except Unavailable as e:
                wait = backoff.next()
                log.warning("task %s: %s failed (%s), retry in %.1fs", task.task_id, what, e, wait)
                # A stop request does not cut this short: the current task is finished first.
                context.lost.wait(wait)


def install_signal_handlers(worker: Worker) -> None:
    """SIGTERM and SIGINT ask the worker to stop after the current task. Call from the main thread."""

    def stop(signum: int, _frame: FrameType | None) -> None:
        log.info("signal %d: stopping after the current task", signum)
        worker.request_stop()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
