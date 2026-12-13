"""ADR-0012: structure first, text second. Each input runs in a disposable process."""

import io
import logging
import multiprocessing
import re
import sys
import time
import zipfile
from contextlib import closing
from importlib.metadata import version
from multiprocessing.connection import Connection
from typing import IO, Any
from xml.etree import ElementTree as ET

import pypdfium2 as pdfium  # type: ignore[import-untyped]
from pypdf import PdfReader
from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, StreamObject

from tutorbridge_worker.model import (
    ClaimedTask,
    Extraction,
    ExtractionLimits,
    Failure,
    FailureCode,
    Outcome,
    Segment,
)
from tutorbridge_worker.runner import TaskContext

VERSION = f"tx08-1/pypdf-{version('pypdf')}/pdfium-{version('pypdfium2')}"
PDF = "application/pdf"
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
M = "{http://schemas.openxmlformats.org/officeDocument/2006/math}"
KEYS = {"AA", "JS", "JavaScript", "XFA", "RichMedia", "EmbeddedFile", "EmbeddedFiles"}
ACTIONS = {
    "Launch",
    "JavaScript",
    "GoToR",
    "GoToE",
    "ImportData",
    "SubmitForm",
    "RichMediaExecute",
    "Rendition",
    "Movie",
    "Sound",
}
ANNOTATIONS = {"RichMedia", "Screen", "Movie", "Sound", "3D", "FileAttachment"}


class Refused(Exception):
    def __init__(self, code: FailureCode) -> None:
        self.code = code


def refuse(code: FailureCode) -> None:
    raise Refused(code)


def scan(raw: bytes) -> None:
    decoded = re.sub(rb"#([0-9a-fA-F]{2})", lambda m: bytes([int(m[1], 16)]), raw)
    names = re.findall(rb"/([^\s/<>\[\](){}%]+)", decoded)
    for i, name in enumerate(names):
        word = name.decode("latin1")
        if (
            word in KEYS
            or (i and names[i - 1] == b"S" and word in ACTIONS)
            or (i and names[i - 1] == b"Subtype" and word in ANNOTATIONS)
        ):
            refuse(FailureCode.ACTIVE_CONTENT)


class RejectRepair(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        # pypdf may log a repair even in strict mode. A repaired input is not accepted.
        refuse(FailureCode.CORRUPT)


def pdf_text(data: bytes, limits: ExtractionLimits) -> Extraction:
    reader = PdfReader(io.BytesIO(data), strict=True)
    if reader.is_encrypted:
        refuse(FailureCode.ENCRYPTED)
    scan(data)
    seen: set[tuple[int, int]] = set()

    def visit(obj: Any) -> None:
        if isinstance(obj, IndirectObject):
            key = (obj.idnum, obj.generation)
            if key in seen:
                return
            seen.add(key)
            visit(obj.get_object())
        elif isinstance(obj, DictionaryObject):
            if any(str(k)[1:] in KEYS for k in obj):
                refuse(FailureCode.ACTIVE_CONTENT)
            if str(obj.get("/S", ""))[1:] in ACTIONS or str(obj.get("/Subtype", ""))[1:] in ANNOTATIONS:
                refuse(FailureCode.ACTIVE_CONTENT)
            if isinstance(obj, StreamObject):
                scan(obj.get_data())
            for value in obj.values():
                visit(value)
        elif isinstance(obj, ArrayObject):
            for value in obj:
                visit(value)

    # Include unreferenced objects and compressed object streams, not just the page tree.
    for generation, objects in reader.xref.items():
        if generation != 65535:
            for number in objects:
                if number:
                    visit(IndirectObject(number, generation, reader))
    for number in reader.xref_objStm:
        visit(IndirectObject(number, 0, reader))
    pages = len(reader.pages)
    if pages > min(100, limits.max_pdf_pages):
        refuse(FailureCode.TOO_MANY_PAGES)
    if pages == 0:
        refuse(FailureCode.NO_TEXT)
    segments: list[Segment] = []
    low: list[int] = []
    total = 0
    with pdfium.PdfDocument(data) as document:
        if len(document) != pages:
            refuse(FailureCode.CORRUPT)
        for index in range(pages):
            with closing(document[index]) as page, closing(page.get_textpage()) as textpage:
                text = str(textpage.get_text_bounded()).replace("\r\n", "\n").strip()
            total += len(text)
            if total > min(200_000, limits.max_characters):
                refuse(FailureCode.TOO_MANY_CHARACTERS)
            if sum(not c.isspace() for c in text) < 50:
                low.append(index + 1)
            else:
                segments.append(Segment(len(segments) + 1, f"PDF page {index + 1}", text))
    if len(low) * 2 > pages or not segments:
        refuse(FailureCode.NO_TEXT)
    return Extraction(VERSION, pages, tuple(segments), tuple(low))


def math_text(node: ET.Element) -> str:
    if node.tag in (W + "t", M + "t"):
        return node.text or ""
    if node.tag == M + "f":
        return f"({part(node, 'num')})/({part(node, 'den')})"
    if node.tag == M + "sSup":
        return f"{part(node, 'e')}^({part(node, 'sup')})"
    if node.tag == M + "rad":
        degree = part(node, "deg")
        return f"root({degree},{part(node, 'e')})" if degree else f"√({part(node, 'e')})"
    if node.tag == W + "tab":
        return "\t"
    if node.tag in (W + "br", W + "cr"):
        return "\n"
    return "".join(math_text(child) for child in node)


def part(node: ET.Element, name: str) -> str:
    child = node.find(M + name)
    return math_text(child) if child is not None else ""


def docx_text(data: bytes, limits: ExtractionLimits) -> Extraction:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        names = [e.filename for e in entries]
        if len(entries) > 1000 or len(set(names)) != len(names):
            refuse(FailureCode.ARCHIVE_LIMIT)
        if any("vbaproject.bin" in n.lower() for n in names):
            refuse(FailureCode.ACTIVE_CONTENT)
        total = 0
        documents: dict[str, ET.Element] = {}
        for entry in entries:
            total += entry.file_size
            if (
                total > 32 * 1024 * 1024
                or entry.file_size > 16 * 1024 * 1024
                or (entry.file_size > max(1, entry.compress_size) * 100)
            ):
                refuse(FailureCode.ARCHIVE_LIMIT)
            if entry.flag_bits & 1:
                refuse(FailureCode.ENCRYPTED)
            if ".." in entry.filename.split("/") or entry.filename.startswith(("/", "\\")):
                refuse(FailureCode.CORRUPT)
            raw = archive.read(entry)
            if entry.filename.endswith((".xml", ".rels")):
                # Disallow declarations before parsing, including UTF-16 encoded DTDs.
                plain = raw.replace(b"\x00", b"")
                if b"<!DOCTYPE" in plain.upper() or b"<!ENTITY" in plain.upper():
                    refuse(FailureCode.CORRUPT)
                if b"macroenabled" in plain.lower():
                    refuse(FailureCode.ACTIVE_CONTENT)
                documents[entry.filename] = ET.fromstring(raw)  # noqa: S314 - DTD/entities refused above
        if "[Content_Types].xml" not in documents or "word/document.xml" not in documents:
            refuse(FailureCode.MEDIA_MISMATCH)
        content_types = documents["[Content_Types].xml"]
        expected = DOCX.replace("wordprocessingml.document", "wordprocessingml.document.main+xml")
        if not any(
            e.get("PartName") == "/word/document.xml" and e.get("ContentType") == expected
            for e in content_types
        ):
            refuse(FailureCode.MEDIA_MISMATCH)
        document = documents["word/document.xml"]
        if document.tag != W + "document":
            refuse(FailureCode.CORRUPT)
        segments: list[Segment] = []
        count = 0
        block: list[str] = []
        start = 0
        end = 0

        def flush() -> None:
            if block:
                locator = f"DOCX paragraph {start}" if start == end else f"DOCX paragraphs {start}-{end}"
                segments.append(Segment(len(segments) + 1, locator, "\n".join(block)))
                block.clear()

        for number, paragraph in enumerate(document.iter(W + "p"), 1):
            text = math_text(paragraph).strip()
            if not text:
                continue
            # Group short adjacent paragraphs so a legal 200k-character document never exceeds
            # the wire contract's 2000 segments. Inserted newlines count toward the same limit.
            count += len(text) + bool(block)
            if count > min(200_000, limits.max_characters):
                refuse(FailureCode.TOO_MANY_CHARACTERS)
            if not block:
                start = number
            end = number
            block.append(text)
            if sum(map(len, block)) + len(block) - 1 >= 1000:
                flush()
        flush()
        if not segments:
            refuse(FailureCode.NO_TEXT)
        return Extraction(VERSION, None, tuple(segments))


def extract(data: bytes, media_type: str, limits: ExtractionLimits) -> Outcome:
    """Synchronous core; production only invokes this inside the isolated child."""
    handler = RejectRepair()
    logger = logging.getLogger("pypdf")
    logger.addHandler(handler)
    try:
        if len(data) > 10 * 1024 * 1024:
            refuse(FailureCode.ARCHIVE_LIMIT)
        if data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):
            refuse(
                FailureCode.ENCRYPTED
                if "EncryptedPackage".encode("utf-16le") in data
                else FailureCode.MEDIA_MISMATCH
            )
        if media_type == PDF and data.startswith(b"%PDF-"):
            return pdf_text(data, limits)
        if media_type == DOCX and data.startswith(b"PK\x03\x04"):
            return docx_text(data, limits)
        refuse(FailureCode.MEDIA_MISMATCH)
    except Refused as error:
        return Failure(error.code, VERSION)
    except MemoryError:
        return Failure(FailureCode.EXTRACTOR_ERROR, VERSION)
    except Exception:
        # Neither a parser message nor file bytes may enter logs or failure responses.
        return Failure(FailureCode.CORRUPT, VERSION)
    finally:
        logger.removeHandler(handler)
    return Failure(FailureCode.EXTRACTOR_ERROR, VERSION)


def child(connection: Connection, data: bytes, media: str, limits: ExtractionLimits) -> None:
    try:
        if sys.platform != "win32":
            import resource

            resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024, 512 * 1024 * 1024))
        connection.send(extract(data, media, limits))
    finally:
        connection.close()


class Extractor:
    def __init__(self, timeout: float = 60) -> None:
        self.timeout = timeout

    def __call__(self, task: ClaimedTask, file: IO[bytes] | None, context: TaskContext) -> Outcome:
        if task.extraction is None or file is None:
            return Failure(FailureCode.EXTRACTOR_ERROR, VERSION)
        process_context = multiprocessing.get_context("spawn")
        receiver, sender = process_context.Pipe(duplex=False)
        process = process_context.Process(
            target=child,
            args=(sender, file.read(10485761), task.extraction.media_type, task.extraction.limits),
        )
        started = time.monotonic()
        process.start()
        sender.close()
        try:
            while not context.should_stop() and time.monotonic() - started < self.timeout:
                if receiver.poll(0.05):
                    try:
                        outcome: Outcome = receiver.recv()
                        return outcome
                    except EOFError:
                        return Failure(FailureCode.EXTRACTOR_ERROR, VERSION)
                if not process.is_alive():
                    return Failure(FailureCode.EXTRACTOR_ERROR, VERSION)
            return Failure(FailureCode.EXTRACTOR_TIMEOUT, VERSION)
        finally:
            if process.is_alive():
                process.terminate()
            process.join(timeout=2)
            if process.is_alive():
                process.kill()
                process.join()
            receiver.close()
            process.close()
