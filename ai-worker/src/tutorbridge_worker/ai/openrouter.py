"""Single-call OpenRouter adapter. No prompts, credentials or response bodies are logged."""

import json
import os
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping
from decimal import ROUND_CEILING, Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlsplit

from tutorbridge_worker.ai.drafting import ProviderFailure, Reply, Request
from tutorbridge_worker.settings import SettingsError

DEFAULT_MODEL = "anthropic/claude-sonnet-5.5"
DEFAULT_BASE = "https://openrouter.ai/api/v1"
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
Transport = Callable[[urllib.request.Request, float], bytes]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        # Never forward credentials or replay a paid request through a redirect.
        return None


def send(request: urllib.request.Request, timeout: float) -> bytes:
    opener = urllib.request.build_opener(NoRedirect())
    with opener.open(request, timeout=timeout) as response:
        body: bytes = response.read(MAX_RESPONSE_BYTES + 1)
        return body


class OpenRouterProvider:
    def __init__(
        self,
        api_key: str,
        *,
        model: str = DEFAULT_MODEL,
        base_url: str = DEFAULT_BASE,
        transport: Transport = send,
        cost_to_vnd: Callable[[Decimal], int] | None = None,
    ) -> None:
        parsed = urlsplit(base_url)
        if (
            parsed.scheme != "https"
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
        ):
            raise SettingsError("OPENROUTER_BASE_URL must be an HTTPS URL without credentials or query")
        if not api_key.strip() or "\n" in api_key or "\r" in api_key:
            raise SettingsError("OPENROUTER_API_KEY is missing or invalid")
        if not model or len(model) > 100:
            raise SettingsError("OPENROUTER_MODEL is missing or invalid")
        self.model = model
        self._key = api_key
        self._url = base_url.rstrip("/") + "/chat/completions"
        self._transport = transport
        # No implicit exchange rate; from_env requires an explicit positive rate.
        self._cost_to_vnd = cost_to_vnd

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> OpenRouterProvider | None:
        env = os.environ if env is None else env
        key = env.get("OPENROUTER_API_KEY", "").strip()
        if not key:
            return None
        try:
            rate = Decimal(env.get("TB_AI_USD_VND_RATE", ""))
        except InvalidOperation:
            return None
        if not rate.is_finite() or rate <= 0:
            return None
        return cls(
            key,
            model=env.get("OPENROUTER_MODEL", DEFAULT_MODEL),
            base_url=env.get("OPENROUTER_BASE_URL", DEFAULT_BASE),
            cost_to_vnd=lambda usd: int((usd * rate).to_integral_value(rounding=ROUND_CEILING)),
        )

    def generate(self, request: Request, *, timeout_seconds: float) -> Reply:
        if request.model != self.model:
            raise ProviderFailure("PROVIDER_ERROR", cost_vnd=0)
        body = {
            "model": request.model,
            "stream": False,
            "usage": {"include": True},
            "messages": [
                {"role": "system", "content": request.system},
                {"role": "user", "content": request.data},
            ],
            "response_format": {"type": "json_object"},
        }
        http_request = urllib.request.Request(  # noqa: S310 -- constructor validates HTTPS above
            self._url,
            data=json.dumps(body).encode(),
            method="POST",
            headers={"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"},
        )
        try:
            raw = self._transport(http_request, timeout_seconds)
        except TimeoutError:
            raise TimeoutError("OpenRouter request timed out") from None
        except urllib.error.HTTPError as error:
            error.close()
            raise ProviderFailure("PROVIDER_ERROR") from None
        except urllib.error.URLError as error:
            if isinstance(error.reason, TimeoutError):
                raise TimeoutError("OpenRouter request timed out") from None
            raise ProviderFailure("PROVIDER_ERROR") from None
        except OSError:
            raise ProviderFailure("PROVIDER_ERROR") from None
        request_id: str | None = None
        cost: int | None = None
        try:
            if len(raw) > MAX_RESPONSE_BYTES:
                raise ValueError
            data = json.loads(raw, parse_float=Decimal)
            if not isinstance(data, dict):
                raise ValueError
            identifier = data.get("id")
            if isinstance(identifier, str) and 1 <= len(identifier) <= 200 and "\0" not in identifier:
                request_id = identifier
            cost = self._cost(data.get("usage"))
            if request_id is None:
                raise ValueError
            choices = data["choices"]
            if not isinstance(choices, list) or len(choices) != 1:
                raise ValueError
            choice = choices[0]
            if choice.get("finish_reason", "stop") != "stop":
                raise ValueError
            message = choice["message"]
            if message.get("tool_calls") or message.get("refusal"):
                raise ValueError
            content = message["content"]
            if not isinstance(content, str):
                raise ValueError
            output = json.loads(content)
            # Only successful responses settle unknown billing at the reserved maximum.
            return Reply(output, request_id, request.max_cost_vnd if cost is None else cost)
        except ValueError, KeyError, TypeError, AttributeError, UnicodeError:
            raise ProviderFailure("INVALID_OUTPUT", request_id, cost) from None

    def _cost(self, usage: Any) -> int | None:
        if not isinstance(usage, dict):
            return None
        value = usage.get("cost")
        if isinstance(value, bool) or not isinstance(value, (int, Decimal)):
            return None
        usd = Decimal(value)
        if not usd.is_finite() or usd < 0:
            return None
        if usd == 0:
            return 0
        if self._cost_to_vnd is None:
            return None
        cost = self._cost_to_vnd(usd)
        return cost if type(cost) is int and cost >= 0 else None
