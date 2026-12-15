"""OpenRouter contract tests use synthetic data and never network by default."""

import json
import os
from decimal import Decimal
from email.message import Message
from typing import Any
from urllib.error import HTTPError, URLError

import pytest
from test_ai_drafting import context_body, output

from tutorbridge_worker.ai.drafting import Context, Draft, Failure, Request, generate
from tutorbridge_worker.ai.openrouter import OpenRouterProvider
from tutorbridge_worker.settings import SettingsError


class Transport:
    def __init__(self, value: Any = None, error: Exception | None = None) -> None:
        self.value = value
        self.error = error
        self.calls: list[tuple[Any, float]] = []

    def __call__(self, request: Any, timeout: float) -> bytes:
        self.calls.append((request, timeout))
        if self.error:
            raise self.error
        return self.value if isinstance(self.value, bytes) else json.dumps(self.value).encode()


def response() -> dict[str, Any]:
    return {"id": "gen-synthetic", "choices": [{"message": {"content": json.dumps(output())}}]}


def run(transport: Transport) -> Any:
    return generate(
        OpenRouterProvider("synthetic-key", transport=transport),
        Context.parse(context_body()),
        "anthropic/claude-sonnet-5.5",
        3000,
        seconds_left=lambda: 10.0,
        should_stop=lambda: False,
    )


def test_ac_uc11_openrouter_success_reserves_max_cost_when_unknown() -> None:
    transport = Transport(response())
    provider = OpenRouterProvider("synthetic-key", transport=transport)
    reply = provider.generate(Request(provider.model, "v1", "system", "data", 3000), timeout_seconds=2.5)
    assert reply.output == output()
    assert reply.provider_request_id == "gen-synthetic"
    assert reply.cost_vnd == 3000
    assert len(transport.calls) == 1
    request, timeout = transport.calls[0]
    assert timeout == 2.5
    assert request.full_url == "https://openrouter.ai/api/v1/chat/completions"
    assert request.get_method() == "POST"
    assert request.get_header("Authorization") == "Bearer synthetic-key"
    body = json.loads(request.data)
    assert body["model"] == provider.model
    assert body["messages"] == [{"role": "system", "content": "system"}, {"role": "user", "content": "data"}]
    assert body["stream"] is False
    assert body["usage"] == {"include": True}
    assert "tools" not in body
    assert "synthetic-key" not in repr(provider)
    assert isinstance(run(Transport(response())), Draft)


@pytest.mark.parametrize("status", [400, 401, 429, 500, 503])
def test_ac_uc11_http_failure_is_sanitized_and_never_retried(status: int) -> None:
    transport = Transport(error=HTTPError("https://example.test", status, "secret", Message(), None))
    assert run(transport) == Failure("PROVIDER_ERROR")
    assert len(transport.calls) == 1


@pytest.mark.parametrize("error", [TimeoutError("secret"), URLError(TimeoutError("secret"))])
def test_ac_uc11_timeout(error: Exception) -> None:
    transport = Transport(error=error)
    assert run(transport) == Failure("PROVIDER_TIMEOUT")
    assert len(transport.calls) == 1


def test_ac_uc11_network_failure() -> None:
    transport = Transport(error=URLError("secret"))
    assert run(transport) == Failure("PROVIDER_ERROR")
    assert len(transport.calls) == 1


@pytest.mark.parametrize(
    "value",
    [
        b"broken secret",
        [],
        {},
        {"id": "x", "choices": []},
        {"id": "x", "choices": [{"message": {"content": "broken secret"}}]},
    ],
)
def test_ac_uc11_invalid_json_or_envelope(value: Any) -> None:
    result = run(Transport(value))
    assert isinstance(result, Failure)
    assert result.code == "INVALID_OUTPUT"
    assert "secret" not in str(result)


@pytest.mark.parametrize("env", [{}, {"OPENROUTER_API_KEY": ""}, {"OPENROUTER_API_KEY": "  "}])
def test_fk18_missing_key_does_not_register(env: dict[str, str]) -> None:
    assert OpenRouterProvider.from_env(env) is None


def test_fk18_configuration_defaults_and_overrides() -> None:
    provider = OpenRouterProvider.from_env(
        {"OPENROUTER_API_KEY": "synthetic-key", "TB_AI_USD_VND_RATE": "25000"}
    )
    assert provider is not None
    assert provider.model == "anthropic/claude-sonnet-5.5"
    provider = OpenRouterProvider.from_env(
        {
            "OPENROUTER_API_KEY": "synthetic-key",
            "OPENROUTER_MODEL": "custom",
            "TB_AI_USD_VND_RATE": "25000",
            "OPENROUTER_BASE_URL": "https://example.test/v1/",
        }
    )
    assert provider is not None
    assert provider.model == "custom"
    assert "synthetic-key" not in repr(provider)


@pytest.mark.parametrize(
    "usage",
    [
        None,
        {},
        {"cost": True},
        {"cost": -1},
        {"cost": "0.1"},
        {"cost": 0.1},
        {"prompt_tokens": 100, "completion_tokens": 50},
    ],
)
def test_tx11_unknown_cost_settles_at_reservation(usage: Any) -> None:
    data = response()
    data["usage"] = usage
    result = run(Transport(data))
    assert isinstance(result, Draft)
    assert result.cost_vnd == 3000


def test_ac_uc11_zero_reported_usage_cost_can_produce_a_valid_draft() -> None:
    data = response()
    data["usage"] = {"cost": 0}
    result = run(Transport(data))
    assert isinstance(result, Draft)
    assert result.cost_vnd == 0
    assert result.title == output()["title"]


def test_tx11_explicit_conversion_preserves_real_cost_and_rejects_over_budget() -> None:
    data = response()
    data["usage"] = {"cost": 0.1}
    # Synthetic conversion injected only in this test; no production rate is chosen.
    provider = OpenRouterProvider(
        "synthetic-key", transport=Transport(data), cost_to_vnd=lambda usd: int(usd * Decimal(100))
    )
    for budget, expected in [(10, Draft), (9, Failure)]:
        result = generate(
            provider,
            Context.parse(context_body()),
            provider.model,
            budget,
            seconds_left=lambda: 10.0,
            should_stop=lambda: False,
        )
        assert isinstance(result, expected)
        assert result.cost_vnd == 10
        assert result.provider_request_id == "gen-synthetic"


@pytest.mark.parametrize(
    "url",
    [
        "http://example.test",
        "file:///secret",
        "https://user:secret@example.test",
        "https://example.test?secret=x",
        "https://example.test#secret",
    ],
)
def test_inv63_invalid_base_url_is_sanitized(url: str) -> None:
    with pytest.raises(SettingsError, match="OPENROUTER_BASE_URL") as error:
        OpenRouterProvider("synthetic-key", base_url=url)
    assert "secret" not in str(error.value)


def test_fk18_model_mismatch_never_sends_request() -> None:
    transport = Transport(response())
    provider = OpenRouterProvider("synthetic-key", transport=transport)
    result = generate(
        provider,
        Context.parse(context_body()),
        "wrong-model",
        3000,
        seconds_left=lambda: 10.0,
        should_stop=lambda: False,
    )
    assert result == Failure("PROVIDER_ERROR", cost_vnd=0)
    assert transport.calls == []


@pytest.mark.parametrize(
    "message",
    [
        {"content": "broken secret"},
        {"content": "{}", "tool_calls": [{}]},
        {"content": "{}", "refusal": "secret"},
        {"content": None},
    ],
)
def test_inv41_invalid_content_keeps_known_cost_without_leaking(
    message: dict[str, Any],
    caplog: pytest.LogCaptureFixture,
) -> None:
    data = response()
    data["usage"] = {"cost": 0}
    data["choices"] = [{"message": message}]
    result = run(Transport(data))
    assert result == Failure("INVALID_OUTPUT", "gen-synthetic", 0)
    assert "secret" not in caplog.text
    assert "secret" not in str(result.body(1))


def test_fk18_live_openrouter() -> None:
    if os.environ.get("CI") or os.environ.get("TB_OPENROUTER_LIVE") != "1":
        pytest.skip("Live request requires explicit opt-in outside CI")
    provider = OpenRouterProvider.from_env()
    if provider is None:
        pytest.skip("OPENROUTER_API_KEY is absent")
    reply = provider.generate(
        Request(provider.model, "smoke-v1", "Return only JSON.", 'Return {"ok":true}', 3000),
        timeout_seconds=30,
    )
    assert reply.provider_request_id
    assert reply.output == {"ok": True}


@pytest.mark.parametrize(
    "rate", [None, "", " ", "invalid", "0", "-1", "NaN", "sNaN", "Infinity", "-Infinity"]
)
def test_s1_ai2_missing_or_invalid_rate_does_not_register(rate: str | None) -> None:
    env = {"OPENROUTER_API_KEY": "synthetic-key"}
    if rate is not None:
        env["TB_AI_USD_VND_RATE"] = rate
    assert OpenRouterProvider.from_env(env) is None


@pytest.mark.parametrize(("usd", "expected"), [("0.000001", 1), ("0.1", 2500), ("0.100001", 2501), ("0", 0)])
def test_s1_ai2_environment_rate_converts_usd_with_ceiling(usd: str, expected: int) -> None:
    provider = OpenRouterProvider.from_env(
        {"OPENROUTER_API_KEY": "synthetic-key", "TB_AI_USD_VND_RATE": "25000"}
    )
    assert provider is not None
    data = response()
    transport = Transport(json.dumps(data)[:-1].encode() + b', "usage": {"cost": ' + usd.encode() + b"}}")
    provider._transport = transport
    result = generate(
        provider,
        Context.parse(context_body()),
        provider.model,
        3000,
        seconds_left=lambda: 10.0,
        should_stop=lambda: False,
    )
    assert isinstance(result, Draft)
    assert result.cost_vnd == expected
    assert len(transport.calls) == 1


def test_s1_ai2_invalid_response_without_cost_keeps_unknown() -> None:
    data = response()
    data["choices"] = [{"message": {"content": "broken secret"}}]
    assert run(Transport(data)) == Failure("INVALID_OUTPUT", "gen-synthetic", None)
