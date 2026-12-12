"""Configuration from the environment and strict parsing of Spring's answers."""

from typing import Any

import pytest

from tutorbridge_worker.client import InternalClient
from tutorbridge_worker.model import (
    Extraction,
    ProtocolError,
    Segment,
    TaskKind,
    extraction_body,
    parse_claimed_task,
    parse_outcome_state,
)
from tutorbridge_worker.settings import Settings, SettingsError, default_worker_id

GOOD = {
    "TB_INTERNAL_URL": "http://localhost:8080/internal/v1",
    "TB_INTERNAL_TOKEN": "t" * 44,
    "TB_WORKER_ID": "worker-1",
}


def test_reads_the_settings_and_hides_the_token() -> None:
    settings = Settings.from_env(GOOD)
    assert settings.worker_id == "worker-1"
    assert settings.poll_seconds == 5.0
    assert "t" * 44 not in repr(settings)
    assert "t" * 44 not in repr(InternalClient(settings.internal_url, settings.token))


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("TB_INTERNAL_URL", ""),
        ("TB_INTERNAL_URL", "file:///etc/passwd"),
        ("TB_INTERNAL_TOKEN", ""),
        ("TB_INTERNAL_TOKEN", "abc123"),
        ("TB_WORKER_ID", "có dấu"),
        ("TB_WORKER_POLL_SECONDS", "abc"),
        ("TB_WORKER_POLL_SECONDS", "0.01"),
    ],
)
def test_refuses_a_bad_setting_and_names_only_the_variable(name: str, value: str) -> None:
    with pytest.raises(SettingsError, match=name) as raised:
        Settings.from_env({**GOOD, name: value})
    if value:
        assert value not in str(raised.value)


def test_the_default_worker_id_matches_the_contract_pattern() -> None:
    settings = Settings.from_env({k: v for k, v in GOOD.items() if k != "TB_WORKER_ID"})
    assert settings.worker_id == default_worker_id()


def test_the_client_refuses_a_scheme_other_than_http() -> None:
    with pytest.raises(ValueError, match="http"):
        InternalClient("file:///tmp", "t" * 44)


def claimed(**changes: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "taskId": "6f1c2b1e-8a4d-4c1a-9f57-0b6d2f3c4e5a",
        "kind": "EXTRACTION",
        "fencingToken": 3,
        "leaseUntil": "2026-12-10T10:00:30+00:00",
        "deadlineAt": "2026-12-10T10:02:00Z",
        "extraction": {
            "materialVersionId": "0b6d2f3c-4e5a-4c1a-9f57-6f1c2b1e8a4d",
            "mediaType": "application/pdf",
            "sizeBytes": 10,
            "sha256": "0" * 64,
            "limits": {"maxPdfPages": 100, "maxCharacters": 200000},
        },
    }
    body.update(changes)
    return body


def test_parses_a_claimed_extraction() -> None:
    task = parse_claimed_task(claimed())
    assert task.kind is TaskKind.EXTRACTION
    assert task.fencing_token == 3
    assert task.extraction is not None
    assert task.extraction.limits.max_characters == 200000


@pytest.mark.parametrize(
    "changes",
    [
        {"fencingToken": True},
        {"fencingToken": 0},
        {"fencingToken": "3"},
        {"kind": "OTHER"},
        {"taskId": "not-a-uuid"},
        {"leaseUntil": "2026-12-10T10:00:30"},
        {"extraction": None},
        {"kind": "PLAN_DRAFT"},
    ],
)
def test_refuses_an_answer_off_the_contract(changes: dict[str, Any]) -> None:
    with pytest.raises(ProtocolError):
        parse_claimed_task(claimed(**changes))


def test_extracted_characters_count_code_points_not_utf16_units() -> None:
    result = Extraction("v", None, (Segment(1, "a", "\U0001d465 = 1"), Segment(2, "b", "Tiếng Việt")))
    assert extraction_body(1, result)["extractedCharacters"] == 5 + len("Tiếng Việt")


@pytest.mark.parametrize("state", ["COMPLETED", "FAILED", "QUEUED"])
def test_reads_every_task_outcome_state(state: str) -> None:
    assert parse_outcome_state({"taskId": "6f1c2b1e-8a4d-4c1a-9f57-0b6d2f3c4e5a", "state": state}) == state


def test_refuses_an_unknown_task_outcome_state() -> None:
    with pytest.raises(ProtocolError):
        parse_outcome_state({"taskId": "6f1c2b1e-8a4d-4c1a-9f57-0b6d2f3c4e5a", "state": "RUNNING"})
