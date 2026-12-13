"""Opt-in real Spring smoke helper, invoked by SpringWorkerSmokeTest. Synthetic files only."""

import os
import sys
from pathlib import Path
from uuid import UUID

from test_extractor import TEXT, docx, pdf

from tutorbridge_worker.client import InternalClient
from tutorbridge_worker.extractor import Extractor
from tutorbridge_worker.model import Extraction, Failure, TaskKind
from tutorbridge_worker.runner import Timing, Worker


def main() -> None:
    if sys.argv[1] == "generate":
        target = Path(sys.argv[2])
        target.mkdir(parents=True, exist_ok=True)
        (target / "synthetic.pdf").write_bytes(pdf([TEXT]))
        (target / "synthetic.docx").write_bytes(docx())
        (target / "encrypted.pdf").write_bytes(pdf([TEXT], encrypted=True))
        return

    class SmokeClient(InternalClient):
        delivered = 0

        def finish(self) -> None:
            self.delivered += 1
            if self.delivered == 3:
                worker.request_stop()

        def submit_extraction(self, task_id: UUID, token: int, result: Extraction) -> str:
            state = super().submit_extraction(task_id, token, result)
            self.finish()
            return state

        def fail(self, task_id: UUID, token: int, failure: Failure) -> str:
            state = super().fail(task_id, token, failure)
            self.finish()
            return state

    client = SmokeClient(os.environ["TB_INTERNAL_URL"], os.environ["TB_INTERNAL_TOKEN"])
    worker = Worker(client, "spring.smoke", {TaskKind.EXTRACTION: Extractor()}, timing=Timing(poll=0.1))
    worker.run()
    print(f"delivered={client.delivered}")


if __name__ == "__main__":
    main()
