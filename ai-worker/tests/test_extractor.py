import io
import zipfile
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from tutorbridge_worker.extractor import Extractor, extract
from tutorbridge_worker.model import (
    ClaimedTask,
    Extraction,
    ExtractionLimits,
    ExtractionSubject,
    Failure,
    FailureCode,
    TaskKind,
)
from tutorbridge_worker.runner import TaskContext

LIMITS = ExtractionLimits(100, 200_000)
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
TEXT = "Synthetic algebra exercise: simplify the expression and explain each step. " * 2


def pdf(texts: list[str], *, active: bool = False, encrypted: bool = False) -> bytes:
    writer = PdfWriter()
    for text in texts:
        page = writer.add_blank_page(width=1800, height=800)
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): writer._add_object(font)})}
        )
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 10 Tf 30 700 Td ({text}) Tj ET".encode())
        page[NameObject("/Contents")] = writer._add_object(stream)
    if active:
        writer.root_object[NameObject("/OpenAction")] = DictionaryObject(
            {NameObject("/S"): NameObject("/JavaScript")}
        )
    if encrypted:
        writer.encrypt("", "synthetic-owner")
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def docx(xml: str = TEXT, *, macro: bool = False) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr(
            "[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Override PartName="/word/document.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.'
            'wordprocessingml.document.main+xml"/></Types>',
        )
        z.writestr(
            "word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body><w:p><w:r><w:t>'
            + xml
            + "</w:t></w:r></w:p></w:body></w:document>",
        )
        if macro:
            z.writestr("word/vbaProject.bin", b"synthetic")
    return out.getvalue()


def test_AC_UC10_02_pdf_text_and_low_pages() -> None:
    result = extract(pdf([TEXT, "", TEXT]), "application/pdf", LIMITS)
    assert isinstance(result, Extraction)
    assert result.pdf_pages == 3
    assert result.low_text_pages == (2,)
    assert len(result.segments) == 2
    assert result.segments[1].locator == "PDF page 3"
    assert TEXT.strip() in result.segments[0].text
    assert result.extracted_characters == sum(len(s.text) for s in result.segments)


def test_AC_UC10_03_docx_keeps_paragraph_and_math() -> None:
    xml = (
        "exercise</w:t></w:r><m:oMath><m:f><m:num><m:r><m:t>a</m:t></m:r></m:num>"
        "<m:den><m:r><m:t>b</m:t></m:r></m:den></m:f></m:oMath><w:r><w:t> end"
    )
    result = extract(docx(xml), DOCX, LIMITS)
    assert isinstance(result, Extraction)
    assert result.pdf_pages is None
    assert result.segments[0].text == "exercise(a)/(b) end"
    assert result.segments[0].locator == "DOCX paragraph 1"


@pytest.mark.parametrize(
    ("data", "media", "code"),
    [
        (b"bad", "application/pdf", FailureCode.MEDIA_MISMATCH),
        (b"%PDF-1.7 broken", "application/pdf", FailureCode.CORRUPT),
        (pdf([""]), "application/pdf", FailureCode.NO_TEXT),
        (pdf([TEXT], encrypted=True), "application/pdf", FailureCode.ENCRYPTED),
        (pdf([TEXT], active=True), "application/pdf", FailureCode.ACTIVE_CONTENT),
        (docx(macro=True), DOCX, FailureCode.ACTIVE_CONTENT),
        (pdf([TEXT]), DOCX, FailureCode.MEDIA_MISMATCH),
        (docx(""), DOCX, FailureCode.NO_TEXT),
    ],
)
def test_AC_UC10_02_rejections(data: bytes, media: str, code: FailureCode) -> None:
    result = extract(data, media, LIMITS)
    assert isinstance(result, Failure)
    assert result.code == code


def test_TX08_limits_count_codepoints_and_spaces() -> None:
    assert isinstance(extract(pdf([TEXT, TEXT]), "application/pdf", ExtractionLimits(1, 200_000)), Failure)
    result = extract(docx("𐐀 " * 5), DOCX, ExtractionLimits(100, 8))
    assert isinstance(result, Failure)
    assert result.code == FailureCode.TOO_MANY_CHARACTERS


@pytest.mark.parametrize(
    "action",
    [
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
    ],
)
def test_ADR0012_rejects_unreferenced_actions(action: str) -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=600, height=800)
    writer._add_object(DictionaryObject({NameObject("/S"): NameObject("/" + action)}))
    out = io.BytesIO()
    writer.write(out)
    result = extract(out.getvalue(), "application/pdf", LIMITS)
    assert isinstance(result, Failure)
    assert result.code == FailureCode.ACTIVE_CONTENT


@pytest.mark.parametrize(
    "key", ["AA", "JS", "JavaScript", "XFA", "RichMedia", "EmbeddedFile", "EmbeddedFiles"]
)
def test_ADR0012_rejects_dangerous_keys(key: str) -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=600, height=800)
    writer.root_object[NameObject("/" + key)] = DictionaryObject()
    out = io.BytesIO()
    writer.write(out)
    result = extract(out.getvalue(), "application/pdf", LIMITS)
    assert isinstance(result, Failure)
    assert result.code == FailureCode.ACTIVE_CONTENT


@pytest.mark.parametrize("subtype", ["RichMedia", "Screen", "Movie", "Sound", "3D", "FileAttachment"])
def test_ADR0012_rejects_dangerous_annotations(subtype: str) -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=600, height=800)
    writer._add_object(DictionaryObject({NameObject("/Subtype"): NameObject("/" + subtype)}))
    out = io.BytesIO()
    writer.write(out)
    result = extract(out.getvalue(), "application/pdf", LIMITS)
    assert isinstance(result, Failure)
    assert result.code == FailureCode.ACTIVE_CONTENT


def test_ADR0012_scans_decoded_stream_and_escaped_names() -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=600, height=800)
    stream = DecodedStreamObject()
    stream.set_data(b"<< /S /#4aavaScript >>")
    writer._add_object(stream.flate_encode())
    out = io.BytesIO()
    writer.write(out)
    result = extract(out.getvalue(), "application/pdf", LIMITS)
    assert isinstance(result, Failure)
    assert result.code == FailureCode.ACTIVE_CONTENT


def test_ADR0012_archive_bomb_xml_entities_and_ole_are_refused() -> None:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("word/document.xml", "x" * 100_000)
    result = extract(out.getvalue(), DOCX, LIMITS)
    assert isinstance(result, Failure)
    assert result.code == FailureCode.ARCHIVE_LIMIT
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("word/document.xml", '<!DOCTYPE doc [<!ENTITY x "secret">]><doc>&x;</doc>')
    result = extract(out.getvalue(), DOCX, LIMITS)
    assert isinstance(result, Failure)
    assert result.code == FailureCode.CORRUPT
    for marker, code in [
        (b"", FailureCode.MEDIA_MISMATCH),
        ("EncryptedPackage".encode("utf-16le"), FailureCode.ENCRYPTED),
    ]:
        result = extract(bytes.fromhex("d0cf11e0a1b11ae1") + marker, DOCX, LIMITS)
        assert isinstance(result, Failure)
        assert result.code == code


def test_ADR0012_child_timeout_is_terminated_and_no_process_is_left() -> None:
    now = datetime.now(UTC)
    task = ClaimedTask(
        uuid4(),
        TaskKind.EXTRACTION,
        1,
        now + timedelta(seconds=30),
        now + timedelta(seconds=120),
        ExtractionSubject(uuid4(), "application/pdf", 1, "0" * 64, LIMITS),
        None,
    )
    result = Extractor(timeout=0)(task, io.BytesIO(pdf([TEXT])), TaskContext(task.deadline_at))
    assert isinstance(result, Failure)
    assert result.code == FailureCode.EXTRACTOR_TIMEOUT


def test_TX08_many_docx_paragraphs_fit_contract_with_real_locators() -> None:
    xml = "</w:t></w:r></w:p><w:p><w:r><w:t>".join(["Synthetic paragraph 𐐀"] * 2001)
    result = extract(docx(xml), DOCX, LIMITS)
    assert isinstance(result, Extraction)
    assert len(result.segments) <= 2000
    assert result.segments[0].locator.startswith("DOCX paragraphs 1-")
    assert sum(s.text.count("Synthetic paragraph 𐐀") for s in result.segments) == 2001
    assert result.extracted_characters == sum(len(s.text) for s in result.segments)
