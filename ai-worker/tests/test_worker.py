"""The claim loop against a fake Spring: lease, heartbeat, fencing, retries and safe stop (#328)."""

import logging
import signal
import threading
import time
import uuid
from collections.abc import Callable, Iterator
from typing import IO

import pytest
from fake_spring import TOKEN, FakeSpring, running

from tutorbridge_worker.client import InternalClient
from tutorbridge_worker.model import ClaimedTask, Extraction, Failure, FailureCode, Outcome, Segment, TaskKind
from tutorbridge_worker.runner import Fatal, Handler, TaskContext, Timing, Worker, install_signal_handlers

FAST = Timing(poll=0.02, backoff_first=0.01, backoff_max=0.05, beat_min=0.05, beat_max=0.1)
# Heartbeats far apart: the worker looks frozen to Spring, as after a crash or a long pause.
FROZEN = Timing(poll=0.02, backoff_first=0.01, backoff_max=0.05, beat_min=60, beat_max=60)
MATH_X = "\U0001d465"  # one code point, two UTF-16 units


def result(text: str = "Bài 1. Giải phương trình 2x + 3 = 7") -> Extraction:
    return Extraction("test-extractor 0.0", 1, (Segment(1, "trang 1", text),))


def returning(outcome: Outcome) -> Handler:
    def handle(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        return outcome

    return handle


def wait_until(condition: Callable[[], bool], seconds: float = 5.0) -> None:
    end = time.monotonic() + seconds
    while not condition():
        if time.monotonic() > end:
            raise AssertionError("condition not reached in time")
        time.sleep(0.01)


@pytest.fixture
def spring() -> Iterator[FakeSpring]:
    with running(FakeSpring()) as fake:
        yield fake


class Running:
    """A worker on its own thread; stop() asks it to stop and returns what run() raised, if anything."""

    def __init__(
        self, spring: FakeSpring, handler: Handler, timing: Timing = FAST, token: str = TOKEN
    ) -> None:
        self.worker = Worker(
            InternalClient(spring.url, token, timeout=5),
            "worker-test",
            {TaskKind.EXTRACTION: handler},
            timing=timing,
        )
        self.error: BaseException | None = None
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def _run(self) -> None:
        try:
            self.worker.run()
        except BaseException as e:
            self.error = e

    def stop(self) -> BaseException | None:
        self.worker.request_stop()
        self.thread.join(10)
        assert not self.thread.is_alive()
        return self.error


def test_delivers_one_result_and_counts_code_points(
    spring: FakeSpring, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    task_id = spring.add_task(b"%PDF-1.7 bytes")
    seen: list[bytes] = []

    def handle(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        assert file is not None
        seen.append(file.read())
        return result(f"Cho {MATH_X} = 2")

    worker = Running(spring, handle)
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None

    assert seen == [b"%PDF-1.7 bytes"]
    stored = spring.tasks[task_id].result
    assert stored is not None
    assert stored["fencingToken"] == 1
    assert stored["extractedCharacters"] == len("Cho x = 2")
    ops = [op for op in spring.ops() if op != "claimTask"]
    assert ops[:2] == ["readTaskFile", "submitExtraction"]
    assert f"task {task_id}: result delivered" in caplog.text


def test_waits_and_claims_again_when_nothing_is_queued(spring: FakeSpring) -> None:
    worker = Running(spring, returning(result()))
    wait_until(lambda: spring.ops().count("claimTask") >= 3)
    started = time.monotonic()
    assert worker.stop() is None
    assert time.monotonic() - started < 1
    task_id = spring.add_task()
    time.sleep(0.1)
    assert spring.tasks[task_id].state == "QUEUED", "a stopped worker claims nothing"


def test_heartbeats_keep_a_long_task_from_being_claimed_again(spring: FakeSpring) -> None:
    spring.lease_seconds = 0.3
    task_id = spring.add_task()

    def slow(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        time.sleep(1.0)
        return result()

    first = Running(spring, slow)
    wait_until(lambda: spring.tasks[task_id].state == "RUNNING")
    second = Running(spring, returning(result("không được dùng")))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert first.stop() is None
    assert second.stop() is None

    assert spring.tasks[task_id].token == 1, "the lease never ran out, so nobody claimed it again"
    assert spring.ops().count("heartbeatTask") >= 3


def test_a_frozen_worker_loses_the_task_and_its_late_result_is_refused(spring: FakeSpring) -> None:
    """ADR-0005: the worker dies or freezes, the lease runs out, another worker gets the task with a
    new token, and the late result of the first one is stopped by fencing."""
    spring.lease_seconds = 0.2
    task_id = spring.add_task()
    release = threading.Event()

    def frozen(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        release.wait(10)
        return result("kết quả muộn")

    late = Running(spring, frozen, timing=FROZEN)
    wait_until(lambda: spring.tasks[task_id].token == 1)
    late.worker.request_stop()  # finishes its current task, claims nothing more
    fresh = Running(spring, returning(result("kết quả mới")))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert fresh.stop() is None

    release.set()
    assert late.stop() is None

    task = spring.tasks[task_id]
    assert task.token == 2
    assert task.result is not None
    assert task.result["segments"][0]["text"] == "kết quả mới"
    refused = [c for c in spring.calls if c.fencing_token == 1 and c.operation == "submitExtraction"]
    assert [c.status for c in refused] == [409], "sent once, refused, never retried"
    assert not [c for c in spring.calls if c.fencing_token == 1 and c.operation == "failTask"]


def test_a_conflict_on_heartbeat_stops_the_handler_and_sends_nothing(spring: FakeSpring) -> None:
    task_id = spring.add_task()
    spring.inject["heartbeatTask"] = [409]
    stopped = threading.Event()

    def until_stopped(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        while not context.should_stop():
            time.sleep(0.01)
        stopped.set()
        return result()

    worker = Running(spring, until_stopped)
    wait_until(stopped.is_set)
    assert worker.stop() is None
    assert "submitExtraction" not in spring.ops()
    assert "failTask" not in spring.ops()
    assert spring.tasks[task_id].result is None


def test_a_file_that_differs_from_the_claim_fails_with_checksum_mismatch(spring: FakeSpring) -> None:
    task_id = spring.add_task(b"other bytes", declared=b"declared bytes")
    called = threading.Event()

    def handle(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        called.set()
        return result()

    worker = Running(spring, handle)
    wait_until(lambda: spring.tasks[task_id].state == "FAILED")
    assert worker.stop() is None
    assert not called.is_set(), "the handler never sees a file that does not match"
    assert spring.tasks[task_id].result == {
        "fencingToken": 1,
        "code": "CHECKSUM_MISMATCH",
        "extractionVersion": None,
    }


def test_a_handler_error_fails_the_task_without_logging_its_message(
    spring: FakeSpring, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    task_id = spring.add_task()

    def broken(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        raise ValueError("nội dung tệp: Bài 1 bí mật")

    worker = Running(spring, broken)
    wait_until(lambda: spring.tasks[task_id].state == "FAILED")
    assert worker.stop() is None
    # Spring queues a worker fault again twice, then fails the version (#327).
    assert spring.tasks[task_id].history == [
        (1, "failTask", "EXTRACTOR_ERROR", "QUEUED"),
        (2, "failTask", "EXTRACTOR_ERROR", "QUEUED"),
        (3, "failTask", "EXTRACTOR_ERROR", "FAILED"),
    ]
    assert "task now QUEUED" in caplog.text
    assert "bí mật" not in caplog.text
    assert "ValueError" in caplog.text


def test_a_typed_failure_from_the_handler_is_sent_as_is(spring: FakeSpring) -> None:
    task_id = spring.add_task()
    worker = Running(spring, returning(Failure(FailureCode.ENCRYPTED, "test-extractor 0.0")))
    wait_until(lambda: spring.tasks[task_id].state == "FAILED")
    assert worker.stop() is None
    assert spring.tasks[task_id].result == {
        "fencingToken": 1,
        "code": "ENCRYPTED",
        "extractionVersion": "test-extractor 0.0",
    }


def test_retries_a_submit_after_server_errors_with_the_same_token(spring: FakeSpring) -> None:
    task_id = spring.add_task()
    spring.inject["submitExtraction"] = [503, 500]
    worker = Running(spring, returning(result()))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None
    submits = [c for c in spring.calls if c.operation == "submitExtraction"]
    assert [c.status for c in submits] == [503, 500, 200]
    assert {c.fencing_token for c in submits} == {1}


def test_a_lost_answer_is_safe_to_send_again(spring: FakeSpring) -> None:
    """The contract answers the same 200 to the same body and token, so a retry never doubles."""
    task_id = spring.add_task()
    worker = Running(spring, returning(result()))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None
    client = InternalClient(spring.url, TOKEN)
    client.submit_extraction(uuid.UUID(task_id), 1, result())
    assert [c.status for c in spring.calls if c.operation == "submitExtraction"] == [200, 200]


def test_delivers_low_text_pages_over_http(spring: FakeSpring) -> None:
    task_id = spring.add_task()
    outcome = Extraction("test-extractor 0.0", 4, (Segment(1, "page 2", "x" * 50),), (1, 3, 4))
    worker = Running(spring, returning(outcome))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None
    assert spring.tasks[task_id].result == {
        "fencingToken": 1,
        "extractionVersion": "test-extractor 0.0",
        "pdfPages": 4,
        "lowTextPages": [1, 3, 4],
        "extractedCharacters": 50,
        "segments": [{"ordinal": 1, "locator": "page 2", "text": "x" * 50}],
    }


def test_a_result_the_contract_refuses_becomes_extractor_error(spring: FakeSpring) -> None:
    task_id = spring.add_task()
    spring.inject["submitExtraction"] = [400]
    worker = Running(spring, returning(result()))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None
    assert spring.tasks[task_id].history == [
        (1, "failTask", "EXTRACTOR_ERROR", "QUEUED"),
        (2, "submitExtraction", None, "COMPLETED"),
    ]


def test_nothing_is_sent_after_the_deadline(spring: FakeSpring) -> None:
    spring.deadline_seconds = 0.2
    task_id = spring.add_task()

    def slow(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        time.sleep(0.4)
        return result()

    # No heartbeat in between: only the worker's own deadline check keeps the result back.
    worker = Running(spring, slow, timing=FROZEN)
    wait_until(lambda: "readTaskFile" in spring.ops())
    time.sleep(0.6)
    assert worker.stop() is None
    assert "submitExtraction" not in spring.ops()
    assert spring.tasks[task_id].result is None


def test_a_stop_request_finishes_the_current_task_first(spring: FakeSpring) -> None:
    task_id = spring.add_task()
    second = spring.add_task()
    entered = threading.Event()

    def slow(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        entered.set()
        time.sleep(0.3)
        return result()

    worker = Running(spring, slow)
    wait_until(entered.is_set)
    assert worker.stop() is None
    assert spring.tasks[task_id].state == "COMPLETED"
    assert spring.tasks[second].state == "QUEUED"


def test_a_wrong_token_stops_the_worker_and_is_never_logged(
    spring: FakeSpring, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    wrong = "wrong-token-" + "y" * 40
    worker = Running(spring, returning(result()), token=wrong)
    worker.thread.join(5)
    assert isinstance(worker.error, Fatal)
    assert wrong not in caplog.text
    assert wrong not in str(worker.error)
    assert TOKEN not in caplog.text


def test_answers_cut_short_are_retried_and_never_stop_the_worker(spring: FakeSpring) -> None:
    """A connection that drops in the middle of a body raises IncompleteRead, not an OSError."""
    spring.truncate = {"claimTask": 2, "readTaskFile": 1, "submitExtraction": 1}
    task_id = spring.add_task()
    worker = Running(spring, returning(result()))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None
    assert spring.tasks[task_id].token == 1
    assert spring.truncate == {"claimTask": 0, "readTaskFile": 0, "submitExtraction": 0}


def test_a_refused_file_request_fails_the_attempt_and_the_worker_goes_on(spring: FakeSpring) -> None:
    task_id = spring.add_task()
    spring.inject["readTaskFile"] = [400]
    worker = Running(spring, returning(result()))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None
    assert spring.tasks[task_id].history == [
        (1, "failTask", "EXTRACTOR_ERROR", "QUEUED"),
        (2, "submitExtraction", None, "COMPLETED"),
    ]


@pytest.mark.parametrize("handler_end", ["result", "failure", "exception"])
def test_a_refused_token_on_heartbeat_stops_the_task_and_the_worker(
    spring: FakeSpring, handler_end: str
) -> None:
    """Review of #357: a token revoked while a handler runs must stop the worker like any 401."""
    task_id = spring.add_task()
    next_task_id = spring.add_task()
    stopped = threading.Event()

    def until_stopped(task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        # Inject only once the handler is running: a slow file request must not consume the 401 first.
        with spring.lock:
            spring.inject["heartbeatTask"] = [401]
        while not context.should_stop():
            time.sleep(0.01)
        stopped.set()
        if handler_end == "exception":
            raise RuntimeError("handler stopped after authentication was refused")
        if handler_end == "failure":
            return Failure(FailureCode.EXTRACTOR_ERROR)
        return result()

    worker = Running(spring, until_stopped)
    worker.thread.join(5)
    assert not worker.thread.is_alive()
    assert isinstance(worker.error, Fatal)
    assert stopped.is_set()
    ops = spring.ops()
    refused = next(i for i, call in enumerate(spring.calls) if call.status == 401)
    assert ops[refused:] == ["heartbeatTask"], "nothing sent after the 401"
    assert ops.count("claimTask") == 1
    assert spring.tasks[task_id].result is None
    assert spring.tasks[next_task_id].state == "QUEUED"


def test_server_errors_on_claim_back_off_and_recover(spring: FakeSpring) -> None:
    spring.inject["claimTask"] = [503, 503, 502]
    task_id = spring.add_task()
    worker = Running(spring, returning(result()))
    wait_until(lambda: spring.tasks[task_id].state == "COMPLETED")
    assert worker.stop() is None


def test_signals_ask_the_worker_to_stop(spring: FakeSpring) -> None:
    worker = Worker(
        InternalClient(spring.url, TOKEN), "worker-test", {TaskKind.EXTRACTION: returning(result())}
    )
    previous = signal.getsignal(signal.SIGTERM), signal.getsignal(signal.SIGINT)
    try:
        install_signal_handlers(worker)
        signal.raise_signal(signal.SIGTERM)
        worker.run()  # returns at once: the stop was requested before the first claim
    finally:
        signal.signal(signal.SIGTERM, previous[0])
        signal.signal(signal.SIGINT, previous[1])
    assert spring.ops() == []
