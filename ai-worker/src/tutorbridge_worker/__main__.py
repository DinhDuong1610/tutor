"""Run with python -m tutorbridge_worker; all credentials come from the environment."""

import logging

from tutorbridge_worker.client import InternalClient
from tutorbridge_worker.extractor import Extractor
from tutorbridge_worker.model import TaskKind
from tutorbridge_worker.runner import Timing, Worker, install_signal_handlers
from tutorbridge_worker.settings import Settings


def main() -> None:
    settings = Settings.from_env()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    worker = Worker(
        InternalClient(settings.internal_url, settings.token),
        settings.worker_id,
        {TaskKind.EXTRACTION: Extractor()},
        timing=Timing(poll=settings.poll_seconds),
    )
    install_signal_handlers(worker)
    worker.run()


if __name__ == "__main__":
    main()
