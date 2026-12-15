"""INV-40, OP-07 and the Lat 2 scope, checked on the locked dependencies.

The worker reaches data only through Spring's /internal/v1, so no database driver may be locked
(INV-40). No AI provider SDK. ADR-0013 permits local ONNX CPU embeddings only.
Adding a dependency requires updating this list alongside the lock.

A list of forbidden names is never complete: a new direct dependency (a PDF or DOCX library in #331)
can pull in a driver, a vector store client or a model runtime under a name nobody listed. So every
locked package must also be in ALLOWED. A new package, direct or transitive, fails this test until
the same PR adds it to ALLOWED, where the reviewer sees it. FORBIDDEN stays as the reasons, and no
name may be in both.
"""

import re
import tomllib
from collections.abc import Iterable
from pathlib import Path

import pytest

LOCK_FILE = Path(__file__).resolve().parent.parent / "uv.lock"

FORBIDDEN = {
    # INV-40: database drivers and ORMs.
    "aiopg",
    "asyncpg",
    "databases",
    "peewee",
    "pg8000",
    "pgvector",
    "psycopg",
    "psycopg-binary",
    "psycopg-c",
    "psycopg-pool",
    "psycopg2",
    "psycopg2-binary",
    "sqlalchemy",
    "sqlmodel",
    # OP-07, INV-48: AI provider SDKs and gateways.
    "anthropic",
    "cohere",
    "google-cloud-aiplatform",
    "google-genai",
    "google-generativeai",
    "groq",
    "litellm",
    "mistralai",
    "ollama",
    "openai",
    "together",
    "vertexai",
    # ADR-0013: ONNX only.
    "sentence-transformers",
    "torch",
    "transformers",
}
FORBIDDEN_PREFIXES = ("langchain", "llama-index")

# Every package in uv.lock, by PEP 503 name. Add a package here only in the PR that locks it, and say
# in that PR why it is needed and what it pulls in.
ALLOWED = {
    # ADR-0013: CPU runtime, tokenizer and numerical pooling; transitive dependencies.
    "onnxruntime",
    "tokenizers",
    "numpy",
    "flatbuffers",
    "protobuf",
    "huggingface-hub",
    "filelock",
    "fsspec",
    "hf-xet",
    "pyyaml",
    "tqdm",
    "anyio",
    "click",
    "h11",
    "httpcore2",
    "httpx2",
    "httpx2-jsfetch",  # platform-conditional dependency of httpx2 (locked, not installed on Windows)
    "idna",
    "truststore",
    # ADR-0012: PDF structure validation and PDFium text extraction; no transitive packages.
    "pypdf",
    "pypdfium2",
    # The worker itself.
    "tutorbridge-worker",
    # dev group: mypy and its dependencies.
    "ast-serialize",
    "librt",
    "mypy",
    "mypy-extensions",
    "pathspec",
    "typing-extensions",
    # dev group: pytest and its dependencies (colorama on Windows only).
    "colorama",
    "iniconfig",
    "packaging",
    "pluggy",
    "pygments",
    "pytest",
    # dev group: ruff.
    "ruff",
}


def normalize(name: str) -> str:
    """PEP 503 name, so Psycopg_Binary and psycopg-binary are the same package."""
    return re.sub(r"[-_.]+", "-", name).lower()


def forbidden_in(names: Iterable[str]) -> list[str]:
    found = {normalize(n) for n in names}
    return sorted(n for n in found if n in FORBIDDEN or n.startswith(FORBIDDEN_PREFIXES))


def not_allowed_in(names: Iterable[str]) -> list[str]:
    return sorted({normalize(n) for n in names} - ALLOWED)


def locked_package_names() -> list[str]:
    with LOCK_FILE.open("rb") as lock:
        packages = tomllib.load(lock)["package"]
    return [str(p["name"]) for p in packages]


def test_INV_40_lock_has_no_database_driver_or_ai_sdk() -> None:
    names = locked_package_names()
    assert "tutorbridge-worker" in names
    assert forbidden_in(names) == []


def test_INV_40_every_locked_package_is_allowed() -> None:
    assert not_allowed_in(locked_package_names()) == []


def test_INV_40_allowed_list_has_no_forbidden_name() -> None:
    assert forbidden_in(ALLOWED) == []
    assert all(normalize(n) == n for n in ALLOWED)


@pytest.mark.parametrize(
    ("name", "reason"),
    [
        ("Psycopg_Binary", "INV-40, name not normalized"),
        ("SQLAlchemy", "INV-40"),
        ("openai", "OP-07"),
        ("langchain-openai", "OP-07, prefix"),
        ("llama_index.core", "OP-07, prefix with dots"),
        ("sentence-transformers", "ADR-0013: ONNX only"),
        ("torch", "ADR-0013: ONNX only"),
        ("transformers", "ADR-0013: ONNX only"),
    ],
)
def test_INV_40_checker_rejects(name: str, reason: str) -> None:
    assert forbidden_in(["pytest", name]) == [normalize(name)], reason


@pytest.mark.parametrize(
    "name",
    [
        "redis",  # a data store client nobody listed in FORBIDDEN (INV-40)
        "onnx",  # model building is unnecessary: encoder/session interfaces cover tests
        "Qdrant_Client",  # not normalized
    ],
)
def test_INV_40_checker_rejects_a_package_not_in_allowed(name: str) -> None:
    assert forbidden_in([name]) == []
    assert not_allowed_in(["pytest", name]) == [normalize(name)]


def test_INV_40_checker_allows_ordinary_packages() -> None:
    assert forbidden_in(["pytest", "ruff", "mypy", "httpx", "pypdfium2"]) == []
