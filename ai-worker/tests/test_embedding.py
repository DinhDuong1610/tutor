"""CR-017 M4: synthetic encoder/session tests; never download a real model."""

import hashlib
import json
import logging
import threading
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import Mock
from uuid import uuid4

import numpy as np
import pytest
from tokenizers import Tokenizer
from tokenizers.models import WordLevel
from tokenizers.pre_tokenizers import Whitespace

from tutorbridge_worker.ai.openrouter import OpenRouterProvider
from tutorbridge_worker.client import InternalClient, Rejected, TaskGone, Unauthorized, Unavailable
from tutorbridge_worker.embedding import (
    KEYWORDS,
    EmbeddingHandler,
    EmbeddingInput,
    EmbeddingResult,
    OnnxEncoder,
    filter_text,
)
from tutorbridge_worker.model import ClaimedTask, ProtocolError, TaskKind, parse_claimed_task
from tutorbridge_worker.runner import TaskContext, Worker


def evidence(text: str = "query: Học phương trình.", **changes: Any) -> EmbeddingInput:
    body = {
        "subject": "NEED_VERSION",
        "subjectId": str(uuid4()),
        "text": text,
        "contentSha256": hashlib.sha256(text.encode()).hexdigest(),
        "configVersion": "e5s-v1",
        "model": "multilingual-e5-small",
        "dimensions": 384,
    }
    body.update(changes)
    return EmbeddingInput.parse(body)


def claimed() -> ClaimedTask:
    now = datetime.now(UTC)
    return parse_claimed_task(
        {
            "taskId": str(uuid4()),
            "kind": "EMBEDDING",
            "fencingToken": 7,
            "leaseUntil": (now + timedelta(seconds=30)).isoformat(),
            "deadlineAt": (now + timedelta(seconds=120)).isoformat(),
            "extraction": None,
            "planDraft": None,
        }
    )


@pytest.mark.parametrize(
    "sensitive",
    [
        "Liên hệ synthetic@example.test",
        "Gọi 0912 345 678",
        "Gọi +84 (912) 345-678",
        "Gọi 84912345678",
        "Xem https://example.test/private?a=1",
        "Xem www.example.test",
        "Em bị TỰ KỶ",
        "Có ADHD",
        "Em cần điều trị",
        "Có suc khoe yếu",
    ],
)
def test_M4_filter_discards_sensitive_sentences_without_logging_content(
    sensitive: str,
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.INFO)
    clean = filter_text(f"query: Đại số. {sensitive}; Ôn tập!", "NEED_VERSION")
    assert clean == "query: Đại số. Ôn tập!"
    assert "removed_sentences=1" in caplog.text
    assert sensitive not in caplog.text


def test_M4_keyword_copy_matches_spring_resource() -> None:
    spring = Path(__file__).resolve().parents[2] / "backend/src/main/resources/embedding-health-keywords.txt"
    assert KEYWORDS.read_text(encoding="utf-8") == spring.read_text(encoding="utf-8")


def test_M4_every_health_keyword_is_removed() -> None:
    for keyword in KEYWORDS.read_text(encoding="utf-8").splitlines():
        if keyword and not keyword.startswith("#"):
            assert filter_text(f"query: Đại số. Có {keyword}; Ôn tập.", "NEED_VERSION") == (
                "query: Đại số. Ôn tập."
            )
    assert filter_text("passage: Toán học", "TUTOR_PROFILE") == "passage: Toán học"
    assert filter_text("Đại số", "NEED_VERSION") == "query: Đại số"
    with pytest.raises(ValueError, match="empty"):
        filter_text("query: Liên hệ synthetic@example.test", "NEED_VERSION")


def tokenizer() -> Tokenizer:
    result = Tokenizer(WordLevel({"[UNK]": 0, "query": 1, ":": 2, "algebra": 3}, unk_token="[UNK]"))  # noqa: S106 - tokenizer sentinel
    result.pre_tokenizer = Whitespace()
    result.enable_truncation(max_length=512)
    return result


def session() -> Mock:
    result = Mock()
    result.get_inputs.return_value = [
        SimpleNamespace(name="input_ids"),
        SimpleNamespace(name="attention_mask"),
    ]

    def run(names: list[str], feed: dict[str, Any]) -> list[Any]:
        assert names == ["last_hidden_state"]
        ids = feed["input_ids"]
        assert ids.dtype == np.int64
        hidden = np.broadcast_to(ids[..., None] + np.arange(384), (*ids.shape, 384)).astype(np.float32)
        return [hidden]

    result.run.side_effect = run
    return result


def test_M4_encoder_is_deterministic_unit_normalized_and_truncated_to_512() -> None:
    runtime = session()
    encoder = OnnxEncoder(tokenizer(), runtime)
    first = encoder.encode("query: " + "algebra " * 600, 384)
    second = encoder.encode("query: " + "algebra " * 600, 384)
    assert first == second
    assert len(first) == 384
    assert np.linalg.norm(first) == pytest.approx(1.0)
    assert runtime.run.call_args.args[1]["input_ids"].shape == (1, 512)
    with pytest.raises(ValueError, match="dimensions"):
        encoder.encode("query: algebra", 128)


def test_M4_pooling_excludes_masked_padding() -> None:
    tokens = Mock()
    tokens.encode.return_value = SimpleNamespace(ids=[1, 2, 0], attention_mask=[1, 1, 0], type_ids=[0, 0, 0])
    runtime = session()
    hidden = np.zeros((1, 3, 64), dtype=np.float32)
    hidden[0, 0, 0] = 2
    hidden[0, 1, 1] = 4
    hidden[0, 2, :] = 10000
    runtime.run.side_effect = None
    runtime.run.return_value = [hidden]
    vector = OnnxEncoder(tokens, runtime).encode("synthetic", 64)
    np.testing.assert_allclose(vector[:2], np.asarray([1, 2]) / np.sqrt(5))
    assert vector[2:] == (0.0,) * 62


@pytest.mark.parametrize("invalid", [0.0, float("nan"), float("inf")])
def test_M4_encoder_refuses_invalid_output(invalid: float) -> None:
    runtime = session()
    runtime.run.side_effect = None
    runtime.run.return_value = [np.full((1, 3, 384), invalid)]
    with pytest.raises(ValueError, match="invalid embedding"):
        OnnxEncoder(tokenizer(), runtime).encode("query: algebra", 384)


def model_env(tmp_path: Path) -> dict[str, str]:
    model = b"synthetic-model-bytes"
    local_tokenizer = tokenizer()
    local_tokenizer.no_truncation()
    raw = local_tokenizer.to_str().encode()
    (tmp_path / "model.onnx").write_bytes(model)
    (tmp_path / "tokenizer.json").write_bytes(raw)
    return {
        "TB_EMBEDDING_MODEL_DIR": str(tmp_path),
        "TB_EMBEDDING_MODEL_SHA256": hashlib.sha256(model).hexdigest(),
        "TB_EMBEDDING_TOKENIZER_SHA256": hashlib.sha256(raw).hexdigest(),
    }


@pytest.mark.parametrize("variable", ["TB_EMBEDDING_MODEL_SHA256", "TB_EMBEDDING_TOKENIZER_SHA256"])
def test_M4_bad_or_missing_sha_never_loads_model(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    variable: str,
) -> None:
    import onnxruntime

    load = Mock()
    monkeypatch.setattr(onnxruntime, "InferenceSession", load)
    env = model_env(tmp_path)
    assert OnnxEncoder.from_env({**env, variable: "0" * 64}) is None
    env.pop(variable)
    assert OnnxEncoder.from_env(env) is None
    load.assert_not_called()


def test_M4_verified_bytes_cpu_single_thread_and_local_tokenizer(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import onnxruntime

    load = Mock(return_value=session())
    monkeypatch.setattr(onnxruntime, "InferenceSession", load)
    encoder = OnnxEncoder.from_env(model_env(tmp_path))
    assert encoder is not None
    assert len(encoder.encode("query: " + "algebra " * 600, 384)) == 384
    assert load.return_value.run.call_args.args[1]["input_ids"].shape == (1, 512)
    assert load.call_args.args[0] == b"synthetic-model-bytes"
    assert load.call_args.kwargs["providers"] == ["CPUExecutionProvider"]
    options = load.call_args.kwargs["sess_options"]
    assert options.intra_op_num_threads == options.inter_op_num_threads == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"subject": "OTHER"},
        {"subjectId": "invalid"},
        {"dimensions": True},
        {"dimensions": 63},
        {"dimensions": 4097},
        {"text": "a" * 8001},
        {"configVersion": ""},
        {"model": ""},
        {"contentSha256": "0" * 64},
    ],
)
def test_M4_refuses_invalid_input(changes: dict[str, Any]) -> None:
    with pytest.raises(ProtocolError):
        evidence(**changes)


def test_M4_handler_filters_before_encoding_and_preserves_original_hash() -> None:
    client = Mock(spec=InternalClient)
    original = evidence("query: Đại số. Gọi 0912345678; Có bệnh. Ôn tập.")
    client.embedding_input.return_value = original
    encoder = Mock()
    encoder.encode.return_value = (1.0,) + (0.0,) * 383
    task = claimed()
    worker = Worker(client, "synthetic", {TaskKind.EMBEDDING: EmbeddingHandler(client, encoder)})
    worker._run(task)
    encoder.encode.assert_called_once_with("query: Đại số. Ôn tập.", 384)
    client.embedding_input.assert_called_once_with(task.task_id, 7)
    result = client.submit_embedding.call_args.args[2]
    assert result.body(7) == {
        "fencingToken": 7,
        "contentSha256": original.content_sha256,
        "configVersion": "e5s-v1",
        "vector": list(encoder.encode.return_value),
    }
    client.fail.assert_not_called()
    client.fail_plan.assert_not_called()


@pytest.mark.parametrize("failure", [ValueError("private message"), TaskGone("get", 409, "STALE_FENCING")])
def test_M4_handler_errors_abandon_lease_without_submit_or_fail(failure: Exception) -> None:
    client = Mock(spec=InternalClient)
    client.embedding_input.side_effect = failure
    worker = Worker(client, "synthetic", {TaskKind.EMBEDDING: EmbeddingHandler(client, Mock())})
    worker._run(claimed())
    client.submit_embedding.assert_not_called()
    client.fail.assert_not_called()
    client.fail_plan.assert_not_called()


def test_M4_late_encoding_and_lost_tasks_send_nothing() -> None:
    client = Mock(spec=InternalClient)
    client.embedding_input.return_value = evidence()
    task = claimed()
    context = TaskContext(task.deadline_at)
    encoder = Mock()

    def late(text: str, dimensions: int) -> tuple[float, ...]:
        context.lost.set()
        return (1.0,) + (0.0,) * 383

    encoder.encode.side_effect = late
    worker = Worker(client, "synthetic", {TaskKind.EMBEDDING: EmbeddingHandler(client, encoder)})
    assert worker._produce(task, context) is None
    client.submit_embedding.assert_not_called()
    expired = replace(task, deadline_at=datetime.now(UTC) - timedelta(seconds=1))
    client.reset_mock()
    worker._run(expired)
    client.embedding_input.assert_not_called()


@pytest.mark.parametrize("error", [Rejected("submit", 422, "INVALID"), TaskGone("submit", 409, "STALE")])
def test_M4_submit_rejection_never_fails_extraction(error: Exception) -> None:
    client = Mock(spec=InternalClient)
    client.submit_embedding.side_effect = error
    task = claimed()
    worker = Worker(client, "synthetic", {TaskKind.EMBEDDING: Mock()})
    worker._deliver(task, EmbeddingResult("0" * 64, "e5s-v1", (1.0,)), TaskContext(task.deadline_at))
    client.submit_embedding.assert_called_once()
    client.fail.assert_not_called()


def test_M4_main_does_not_claim_embedding_until_encoder_ready(monkeypatch: pytest.MonkeyPatch) -> None:
    from tutorbridge_worker import __main__

    monkeypatch.setenv("TB_INTERNAL_URL", "http://localhost:8080/internal/v1")
    monkeypatch.setenv("TB_INTERNAL_TOKEN", "synthetic-internal-token-for-tests-only")
    worker = Mock()
    monkeypatch.setattr(__main__, "Worker", worker)
    monkeypatch.setattr(__main__, "install_signal_handlers", Mock())
    monkeypatch.setattr(OpenRouterProvider, "from_env", Mock(return_value=None))
    for ready in (False, True):
        monkeypatch.setattr(OnnxEncoder, "from_env", Mock(return_value=Mock() if ready else None))
        __main__.main()
        assert (TaskKind.EMBEDDING in worker.call_args.args[2]) is ready


def test_M4_real_model_when_explicitly_configured() -> None:
    import os

    directory = Path(os.environ.get("TB_EMBEDDING_MODEL_DIR", "models/e5s-v1"))
    if not (directory / "model.onnx").is_file() or not (directory / "tokenizer.json").is_file():
        pytest.skip("M4: real model not provisioned; downloads forbidden")
    encoder = OnnxEncoder.from_env()
    assert encoder is not None, "Real files present but checksum/runtime invalid"
    first = encoder.encode("query: Ôn tập phương trình bậc nhất", 384)
    assert len(first) == 384
    assert first == encoder.encode("query: Ôn tập phương trình bậc nhất", 384)
    assert np.linalg.norm(first) == pytest.approx(1.0)


def test_M4_claim_input_submit_over_internal_http_only() -> None:
    task = claimed()
    text = "passage: Đại số. Liên hệ synthetic@example.test; Hướng dẫn bài tập."
    original_sha = hashlib.sha256(text.encode()).hexdigest()
    calls: list[tuple[str, str, Any, str | None]] = []

    class Spring(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            pass

        def do_GET(self) -> None:
            self.respond()

        def do_POST(self) -> None:
            self.respond()

        def respond(self) -> None:
            size = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(size)) if size else None
            calls.append((self.command, self.path, body, self.headers.get("Authorization")))
            if self.path.endswith("/claim"):
                payload = {
                    "taskId": str(task.task_id),
                    "kind": "EMBEDDING",
                    "fencingToken": 7,
                    "leaseUntil": task.lease_until.isoformat(),
                    "deadlineAt": task.deadline_at.isoformat(),
                    "extraction": None,
                    "planDraft": None,
                }
            elif "/embedding-input?" in self.path:
                payload = {
                    "subject": "TUTOR_PROFILE",
                    "subjectId": str(uuid4()),
                    "text": text,
                    "contentSha256": original_sha,
                    "configVersion": "e5s-v1",
                    "model": "multilingual-e5-small",
                    "dimensions": 384,
                }
            else:
                self.send_response(204)
                self.end_headers()
                return
            data = json.dumps(payload).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Spring)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        client = InternalClient(f"http://127.0.0.1:{server.server_port}/internal/v1", "synthetic-token")
        actual = client.claim("test-worker", [TaskKind.EMBEDDING])
        assert actual == task
        encoder = Mock()
        encoder.encode.return_value = (1.0,) + (0.0,) * 383
        worker = Worker(client, "test-worker", {TaskKind.EMBEDDING: EmbeddingHandler(client, encoder)})
        worker._run(actual)
        encoder.encode.assert_called_once_with("passage: Đại số. Hướng dẫn bài tập.", 384)
        assert [(method, path) for method, path, _, _ in calls] == [
            ("POST", "/internal/v1/tasks/claim"),
            ("GET", f"/internal/v1/tasks/{task.task_id}/embedding-input?fencingToken=7"),
            ("POST", f"/internal/v1/tasks/{task.task_id}/embedding"),
        ]
        assert calls[0][2] == {"workerId": "test-worker", "kinds": ["EMBEDDING"]}
        submitted = calls[-1][2]
        assert submitted == {
            "fencingToken": 7,
            "contentSha256": original_sha,
            "configVersion": "e5s-v1",
            "vector": list(encoder.encode.return_value),
        }
        assert all(auth == "Bearer synthetic-token" for _, _, _, auth in calls)
        assert "synthetic@example.test" not in json.dumps(submitted)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


@pytest.mark.parametrize("changes", [{"model": "other-model"}, {"config_version": "other-config"}])
def test_M4_model_config_mismatch_never_encodes(changes: dict[str, Any]) -> None:
    client = Mock(spec=InternalClient)
    client.embedding_input.return_value = replace(evidence(), **changes)
    encoder = Mock()
    worker = Worker(client, "test", {TaskKind.EMBEDDING: EmbeddingHandler(client, encoder)})
    worker._run(claimed())
    encoder.encode.assert_not_called()
    client.submit_embedding.assert_not_called()
    client.fail.assert_not_called()


@pytest.mark.parametrize("vector", [(0.0,) * 384, (float("nan"),) * 384, (1.0,) * 64])
def test_M4_bad_encoder_result_never_submits(vector: tuple[float, ...]) -> None:
    client = Mock(spec=InternalClient)
    client.embedding_input.return_value = evidence()
    encoder = Mock()
    encoder.encode.return_value = vector
    worker = Worker(client, "test", {TaskKind.EMBEDDING: EmbeddingHandler(client, encoder)})
    worker._run(claimed())
    client.submit_embedding.assert_not_called()
    client.fail.assert_not_called()


def test_M4_submit_transport_retry_reuses_same_body_without_reencoding() -> None:
    client = Mock(spec=InternalClient)
    client.embedding_input.return_value = evidence()
    client.submit_embedding.side_effect = [Unavailable("submit", 503, "OFFLINE"), True]
    encoder = Mock()
    encoder.encode.return_value = (1.0,) + (0.0,) * 383
    from tutorbridge_worker.runner import Timing

    worker = Worker(
        client,
        "test",
        {TaskKind.EMBEDDING: EmbeddingHandler(client, encoder)},
        timing=Timing(backoff_first=0.001),
    )
    worker._run(claimed())
    assert client.submit_embedding.call_count == 2
    assert client.submit_embedding.call_args_list[0] == client.submit_embedding.call_args_list[1]
    encoder.encode.assert_called_once()


def test_M4_unauthorized_input_stops_worker_without_fail() -> None:
    client = Mock(spec=InternalClient)
    client.embedding_input.side_effect = Unauthorized("input", 401, "REFUSED")
    worker = Worker(client, "test", {TaskKind.EMBEDDING: EmbeddingHandler(client, Mock())})
    worker._run(claimed())
    assert worker._stop.is_set()
    client.submit_embedding.assert_not_called()
    client.fail.assert_not_called()


def test_M4_missing_or_invalid_files_never_load_and_logs_are_generic(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    import onnxruntime

    load = Mock(side_effect=ValueError("synthetic-private-parser-message"))
    monkeypatch.setattr(onnxruntime, "InferenceSession", load)
    env = model_env(tmp_path)
    assert OnnxEncoder.from_env(env) is None
    assert "synthetic-private-parser-message" not in caplog.text
    (tmp_path / "model.onnx").unlink()
    load.reset_mock()
    assert OnnxEncoder.from_env(env) is None
    load.assert_not_called()
