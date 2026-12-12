"""Worker configuration, read from the environment only. No value has a production default."""

import os
import re
import socket
from collections.abc import Mapping
from dataclasses import dataclass, field

WORKER_ID = re.compile(r"[A-Za-z0-9._-]{1,100}")


class SettingsError(Exception):
    """A setting is missing or invalid. The message names the variable, never its value."""


@dataclass(frozen=True)
class Settings:
    internal_url: str
    # Excluded from repr so a logged Settings never shows the token.
    token: str = field(repr=False)
    worker_id: str
    poll_seconds: float = 5.0

    @staticmethod
    def from_env(env: Mapping[str, str] | None = None) -> Settings:
        env = os.environ if env is None else env
        url = env.get("TB_INTERNAL_URL", "").strip()
        if not url.startswith(("http://", "https://")):
            raise SettingsError("TB_INTERNAL_URL must be an http or https URL ending in /internal/v1")
        token = env.get("TB_INTERNAL_TOKEN", "")
        if len(token) < 32:
            # 256 random bits in base64 are 44 characters; anything this short is not such a token.
            raise SettingsError("TB_INTERNAL_TOKEN is missing or too short")
        worker_id = env.get("TB_WORKER_ID") or default_worker_id()
        if not WORKER_ID.fullmatch(worker_id):
            raise SettingsError("TB_WORKER_ID must match ^[A-Za-z0-9._-]{1,100}$")
        try:
            poll = float(env.get("TB_WORKER_POLL_SECONDS", "5"))
        except ValueError:
            raise SettingsError("TB_WORKER_POLL_SECONDS must be a number") from None
        if not 0.1 <= poll <= 300:
            raise SettingsError("TB_WORKER_POLL_SECONDS must be between 0.1 and 300")
        return Settings(internal_url=url, token=token, worker_id=worker_id, poll_seconds=poll)


def default_worker_id() -> str:
    """Host name and process id, cleaned to the WorkerId pattern."""
    host = re.sub(r"[^A-Za-z0-9._-]", "-", socket.gethostname())[:80] or "worker"
    return f"{host}-{os.getpid()}"
