"""Run with python -m tutorbridge_worker; all credentials come from the environment."""

import logging

from tutorbridge_worker.ai.handler import PlanHandler
from tutorbridge_worker.ai.openrouter import OpenRouterProvider
from tutorbridge_worker.client import InternalClient
from tutorbridge_worker.embedding import EmbeddingHandler, OnnxEncoder
from tutorbridge_worker.extractor import Extractor
from tutorbridge_worker.model import TaskKind
from tutorbridge_worker.runner import Handler, Timing, Worker, install_signal_handlers
from tutorbridge_worker.settings import Settings


def main() -> None:
    settings = Settings.from_env()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    client = InternalClient(settings.internal_url, settings.token)
    provider = OpenRouterProvider.from_env()
    handlers: dict[TaskKind, Handler] = {
        TaskKind.EXTRACTION: Extractor(),
        TaskKind.PLAN_DRAFT: PlanHandler(
            client,
            provider,
            provider_name="openrouter" if provider else None,
            model=provider.model if provider else None,
        ),
    }
    encoder = OnnxEncoder.from_env()
    if encoder is not None:
        handlers[TaskKind.EMBEDDING] = EmbeddingHandler(client, encoder)
    worker = Worker(
        client,
        settings.worker_id,
        handlers,
        timing=Timing(poll=settings.poll_seconds),
    )
    install_signal_handlers(worker)
    worker.run()


if __name__ == "__main__":
    main()
