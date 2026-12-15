"""Shapes of /internal/v1 (contracts/internal-openapi.yaml, #327) as the worker uses them.

Parsing is strict: a field the worker relies on that is missing or of the wrong type raises
ProtocolError instead of guessing, so a contract drift fails loudly in tests and in logs.
"""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID


class ProtocolError(Exception):
    """Spring answered with a body the worker does not understand."""


class TaskKind(StrEnum):
    EXTRACTION = "EXTRACTION"
    PLAN_DRAFT = "PLAN_DRAFT"
    EMBEDDING = "EMBEDDING"


class FailureCode(StrEnum):
    """TaskFailureCode. EXTRACTOR_TIMEOUT and EXTRACTOR_ERROR are retried by Spring up to twice
    (Dinh, #327, 09/12/2026); the others fail the material version at once."""

    MEDIA_MISMATCH = "MEDIA_MISMATCH"
    CORRUPT = "CORRUPT"
    ENCRYPTED = "ENCRYPTED"
    ACTIVE_CONTENT = "ACTIVE_CONTENT"
    NO_TEXT = "NO_TEXT"
    TOO_MANY_PAGES = "TOO_MANY_PAGES"
    TOO_MANY_CHARACTERS = "TOO_MANY_CHARACTERS"
    ARCHIVE_LIMIT = "ARCHIVE_LIMIT"
    CHECKSUM_MISMATCH = "CHECKSUM_MISMATCH"
    EXTRACTOR_TIMEOUT = "EXTRACTOR_TIMEOUT"
    EXTRACTOR_ERROR = "EXTRACTOR_ERROR"


@dataclass(frozen=True)
class ExtractionLimits:
    max_pdf_pages: int
    max_characters: int


@dataclass(frozen=True)
class ExtractionSubject:
    material_version_id: UUID
    media_type: str
    size_bytes: int
    sha256: str
    limits: ExtractionLimits


@dataclass(frozen=True)
class PlanDraftSubject:
    job_id: UUID
    provider: str
    model: str
    max_cost_vnd: int


@dataclass(frozen=True)
class ClaimedTask:
    task_id: UUID
    kind: TaskKind
    fencing_token: int
    lease_until: datetime
    deadline_at: datetime
    extraction: ExtractionSubject | None
    plan_draft: PlanDraftSubject | None


@dataclass(frozen=True)
class Lease:
    lease_until: datetime
    deadline_at: datetime


@dataclass(frozen=True)
class Segment:
    ordinal: int
    locator: str
    text: str


@dataclass(frozen=True)
class Extraction:
    """A successful result. extractedCharacters is derived from the segments, never set by hand."""

    extraction_version: str
    pdf_pages: int | None
    segments: tuple[Segment, ...]
    low_text_pages: tuple[int, ...] = ()

    @property
    def extracted_characters(self) -> int:
        # Python str length counts code points, as the contract requires (never UTF-16 units).
        return sum(len(s.text) for s in self.segments)


@dataclass(frozen=True)
class Failure:
    code: FailureCode
    extraction_version: str | None = None


Outcome = Extraction | Failure


def _field(body: dict[str, Any], name: str, kind: type) -> Any:
    value = body.get(name)
    # bool is an int in Python; a JSON true is never a valid integer here.
    if not isinstance(value, kind) or (kind is int and isinstance(value, bool)):
        raise ProtocolError(f"field {name} is missing or not {kind.__name__}")
    return value


def _time(body: dict[str, Any], name: str) -> datetime:
    try:
        value = datetime.fromisoformat(_field(body, name, str))
    except ValueError as e:
        raise ProtocolError(f"field {name} is not a date-time") from e
    if value.tzinfo is None:
        raise ProtocolError(f"field {name} has no offset")
    return value


def _uuid(body: dict[str, Any], name: str) -> UUID:
    try:
        return UUID(_field(body, name, str))
    except ValueError as e:
        raise ProtocolError(f"field {name} is not a UUID") from e


def parse_lease(body: Any) -> Lease:
    if not isinstance(body, dict):
        raise ProtocolError("lease is not an object")
    return Lease(lease_until=_time(body, "leaseUntil"), deadline_at=_time(body, "deadlineAt"))


def parse_claimed_task(body: Any) -> ClaimedTask:
    if not isinstance(body, dict):
        raise ProtocolError("claimed task is not an object")
    try:
        kind = TaskKind(_field(body, "kind", str))
    except ValueError as e:
        raise ProtocolError("unknown task kind") from e
    token = _field(body, "fencingToken", int)
    if token < 1:
        raise ProtocolError("fencingToken below 1")
    raw = body.get("extraction")
    subject = None
    if raw is not None:
        if not isinstance(raw, dict):
            raise ProtocolError("extraction is not an object")
        limits = _field(raw, "limits", dict)
        subject = ExtractionSubject(
            material_version_id=_uuid(raw, "materialVersionId"),
            media_type=_field(raw, "mediaType", str),
            size_bytes=_field(raw, "sizeBytes", int),
            sha256=_field(raw, "sha256", str),
            limits=ExtractionLimits(
                max_pdf_pages=_field(limits, "maxPdfPages", int),
                max_characters=_field(limits, "maxCharacters", int),
            ),
        )
    if (kind is TaskKind.EXTRACTION) != (subject is not None):
        raise ProtocolError("extraction must be present exactly when kind is EXTRACTION")
    if "planDraft" not in body or "extraction" not in body:
        raise ProtocolError("extraction and planDraft are required")
    draft_raw = body["planDraft"]
    draft = None
    if draft_raw is not None:
        if not isinstance(draft_raw, dict):
            raise ProtocolError("planDraft is not an object")
        draft = PlanDraftSubject(
            job_id=_uuid(draft_raw, "jobId"),
            provider=_field(draft_raw, "provider", str),
            model=_field(draft_raw, "model", str),
            max_cost_vnd=_field(draft_raw, "maxCostVnd", int),
        )
        if draft.max_cost_vnd < 1 or len(draft.provider) > 100 or len(draft.model) > 100:
            raise ProtocolError("planDraft exceeds contract limits")
    if (kind is TaskKind.PLAN_DRAFT) != (draft is not None):
        raise ProtocolError("planDraft must be present exactly when kind is PLAN_DRAFT")
    return ClaimedTask(
        task_id=_uuid(body, "taskId"),
        kind=kind,
        fencing_token=token,
        lease_until=_time(body, "leaseUntil"),
        deadline_at=_time(body, "deadlineAt"),
        extraction=subject,
        plan_draft=draft,
    )


def parse_outcome_state(body: Any) -> str:
    """TaskOutcome.state: COMPLETED, FAILED, or QUEUED when Spring retries a worker fault."""
    if not isinstance(body, dict):
        raise ProtocolError("task outcome is not an object")
    state = _field(body, "state", str)
    if state not in ("COMPLETED", "FAILED", "QUEUED"):
        raise ProtocolError("unknown task outcome state")
    return str(state)


def extraction_body(token: int, result: Extraction) -> dict[str, Any]:
    return {
        "fencingToken": token,
        "extractionVersion": result.extraction_version,
        "pdfPages": result.pdf_pages,
        "extractedCharacters": result.extracted_characters,
        "lowTextPages": list(result.low_text_pages),
        "segments": [{"ordinal": s.ordinal, "locator": s.locator, "text": s.text} for s in result.segments],
    }


def failure_body(token: int, failure: Failure) -> dict[str, Any]:
    return {
        "fencingToken": token,
        "code": failure.code.value,
        "extractionVersion": failure.extraction_version,
    }
