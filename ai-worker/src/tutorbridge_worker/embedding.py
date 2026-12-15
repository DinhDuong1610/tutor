"""ADR-0013: local CPU embeddings; no model downloads or external requests."""

import hashlib
import logging
import os
import re
import unicodedata
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import IO, TYPE_CHECKING, Any, Protocol

import numpy as np
from numpy.typing import NDArray

from tutorbridge_worker.ai.drafting import TaskStopped
from tutorbridge_worker.model import ClaimedTask, ProtocolError, _field, _uuid

if TYPE_CHECKING:
    from tutorbridge_worker.client import InternalClient
    from tutorbridge_worker.runner import TaskContext

log = logging.getLogger(__name__)
MODEL = "multilingual-e5-small"
CONFIG = "e5s-v1"
DEFAULT_DIR = Path(__file__).resolve().parents[2] / "models" / CONFIG
SHA = re.compile(r"[0-9a-f]{64}")
CONTACT = re.compile(
    r"[\w.%+\-]+@[\w.\-]+\.[^\W\d_]{2,}"
    r"|https?://[^\s<>;]+|www\.[^\s<>;]+"
    r"|(?<!\d)(?:\+?84|0)(?:[\s().\-]*\d){9,10}(?!\d)",
    re.IGNORECASE,
)
KEYWORDS = Path(__file__).with_name("embedding-health-keywords.txt")
HEALTH = tuple(
    re.compile(r"(?<![^\W\d_])" + re.escape(word) + r"(?![^\W\d_])", re.IGNORECASE)
    for line in KEYWORDS.read_text(encoding="utf-8").splitlines()
    if (word := line.strip()) and not word.startswith("#")
)


@dataclass(frozen=True)
class EmbeddingInput:
    subject: str
    text: str
    content_sha256: str
    config_version: str
    model: str
    dimensions: int

    @staticmethod
    def parse(body: Any) -> EmbeddingInput:
        if not isinstance(body, dict):
            raise ProtocolError("embedding input is not an object")
        subject = _field(body, "subject", str)
        _uuid(body, "subjectId")
        text = _field(body, "text", str)
        sha = _field(body, "contentSha256", str)
        config = _field(body, "configVersion", str)
        model = _field(body, "model", str)
        dimensions = _field(body, "dimensions", int)
        if (
            subject not in ("NEED_VERSION", "TUTOR_PROFILE")
            or len(text) > 8000
            or SHA.fullmatch(sha) is None
            or hashlib.sha256(text.encode()).hexdigest() != sha
            or not 1 <= len(config) <= 100
            or not 1 <= len(model) <= 100
            or not 64 <= dimensions <= 4096
        ):
            raise ProtocolError("embedding input violates contract limits or checksum")
        return EmbeddingInput(subject, text, sha, config, model, dimensions)


@dataclass(frozen=True)
class EmbeddingResult:
    content_sha256: str
    config_version: str
    vector: tuple[float, ...]

    def body(self, token: int) -> dict[str, Any]:
        return {
            "fencingToken": token,
            "contentSha256": self.content_sha256,
            "configVersion": self.config_version,
            "vector": list(self.vector),
        }


def filter_text(text: str, subject: str) -> str:
    prefix = "query: " if subject == "NEED_VERSION" else "passage: "
    text = unicodedata.normalize("NFC", text)
    if text.startswith(prefix):
        text = text[len(prefix) :]
    # Mask first: dots in email/URL must not split the sensitive span into safe fragments.
    text = CONTACT.sub(lambda match: "\x00." if match.group().endswith(".") else "\x00", text)
    safe = []
    removed = 0
    for sentence in re.findall(r"[^.!?;\r\n]+[.!?;\r\n]*", text):
        if "\x00" in sentence or any(pattern.search(sentence) for pattern in HEALTH):
            removed += 1
        else:
            safe.append(sentence.strip())
    if removed:
        log.info("embedding filter removed_sentences=%d", removed)
    clean = " ".join(" ".join(safe).split())
    if not clean:
        raise ValueError("embedding text empty after filtering")
    return prefix + clean


class Encoder(Protocol):
    def encode(self, text: str, dimensions: int) -> tuple[float, ...]: ...


class TokenizerLike(Protocol):
    def encode(self, text: str) -> Any: ...


class SessionLike(Protocol):
    def get_inputs(self) -> Any: ...
    def run(self, output_names: list[str], input_feed: dict[str, NDArray[np.int64]]) -> Any: ...


class OnnxEncoder:
    def __init__(self, tokenizer: TokenizerLike, session: SessionLike) -> None:
        self._tokenizer = tokenizer
        self._session = session

    @staticmethod
    def from_env(env: Mapping[str, str] | None = None) -> OnnxEncoder | None:
        env = os.environ if env is None else env
        directory = Path(env.get("TB_EMBEDDING_MODEL_DIR", str(DEFAULT_DIR)))
        try:
            # Read once and load the verified bytes, avoiding a check/load replacement race.
            data = []
            for filename, variable in (
                ("model.onnx", "TB_EMBEDDING_MODEL_SHA256"),
                ("tokenizer.json", "TB_EMBEDDING_TOKENIZER_SHA256"),
            ):
                expected = env.get(variable, "")
                if SHA.fullmatch(expected) is None:
                    raise ValueError("missing checksum")
                raw = (directory / filename).read_bytes()
                if hashlib.sha256(raw).hexdigest() != expected:
                    raise ValueError("checksum mismatch")
                data.append(raw)
            import onnxruntime as ort
            from tokenizers import Tokenizer

            tokenizer = Tokenizer.from_str(data[1].decode("utf-8"))
            tokenizer.enable_truncation(max_length=512)
            options = ort.SessionOptions()
            options.intra_op_num_threads = 1
            options.inter_op_num_threads = 1
            options.log_severity_level = 4
            session = ort.InferenceSession(data[0], sess_options=options, providers=["CPUExecutionProvider"])
            return OnnxEncoder(tokenizer, session)
        except Exception:
            # Runtime errors can contain paths or input data. Never log their messages.
            log.warning("EMBEDDING disabled: model files, checksums or runtime unavailable")
            return None

    def encode(self, text: str, dimensions: int) -> tuple[float, ...]:
        tokens = self._tokenizer.encode(text)
        ids = np.asarray([tokens.ids], dtype=np.int64)
        mask = np.asarray([tokens.attention_mask], dtype=np.int64)
        types = np.asarray([tokens.type_ids], dtype=np.int64)
        if not 1 <= ids.shape[1] <= 512 or mask.shape != ids.shape or not mask.any():
            raise ValueError("invalid tokenizer output")
        available = {"input_ids": ids, "attention_mask": mask, "token_type_ids": types}
        feed = {item.name: available[item.name] for item in self._session.get_inputs()}
        hidden = np.asarray(self._session.run(["last_hidden_state"], feed)[0], dtype=np.float32)
        if hidden.shape != (1, ids.shape[1], dimensions) or not np.isfinite(hidden).all():
            raise ValueError("invalid embedding dimensions or values")
        pooled = np.where(mask[..., None].astype(bool), hidden, 0).sum(axis=1) / mask.sum(axis=1)[:, None]
        norm = float(np.linalg.norm(pooled))
        if not np.isfinite(norm) or norm <= 0:
            raise ValueError("invalid embedding norm")
        return tuple(float(value) for value in (pooled / norm)[0])


class EmbeddingHandler:
    def __init__(self, client: InternalClient, encoder: Encoder) -> None:
        self._client = client
        self._encoder = encoder

    def __call__(self, task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> EmbeddingResult:
        if context.should_stop():
            raise TaskStopped
        evidence = self._client.embedding_input(task.task_id, task.fencing_token)
        if evidence.model not in (MODEL, "intfloat/" + MODEL) or evidence.config_version != CONFIG:
            raise ValueError("unsupported embedding model or config")
        text = filter_text(evidence.text, evidence.subject)
        if context.should_stop():
            raise TaskStopped
        vector = self._encoder.encode(text, evidence.dimensions)
        if (
            len(vector) != evidence.dimensions
            or not np.isfinite(vector).all()
            or not np.isclose(np.linalg.norm(vector), 1.0, atol=1e-5)
        ):
            raise ValueError("invalid embedding vector")
        if context.should_stop():
            raise TaskStopped
        return EmbeddingResult(evidence.content_sha256, evidence.config_version, vector)
