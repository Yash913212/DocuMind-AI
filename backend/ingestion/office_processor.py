"""Extract searchable text and stable source anchors from Office documents."""

import logging
import os
import re
from typing import List

from langchain_core.documents import Document

logger = logging.getLogger(__name__)


def _clean(value) -> str:
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value)).strip()


def _metadata(file_path: str, filename: str, file_type: str, **extra):
    return {"source": file_path, "document_name": filename, "chunk_type": "text", "file_type": file_type, "page": -1, **extra}


def _docx_documents(file_path: str, filename: str) -> List[Document]:
    from docx import Document as WordDocument

    doc = WordDocument(file_path)
    output: List[Document] = []
    active_heading = ""
    for paragraph_number, paragraph in enumerate(doc.paragraphs, start=1):
        text = _clean(paragraph.text)
        if not text:
            continue
        style = getattr(paragraph.style, "name", "") or ""
        if style.lower().startswith("heading"):
            active_heading = text
        output.append(Document(
            page_content=text,
            metadata=_metadata(file_path, filename, "docx", section=active_heading,
                paragraph_number=paragraph_number,
                source_anchor=f"Paragraph {paragraph_number}" + (f" · {active_heading}" if active_heading else "")),
        ))
    for table_index, table in enumerate(doc.tables, start=1):
        rows = []
        for row in table.rows:
            seen_cells = set()
            cleaned_row = []
            for cell in row.cells:
                # Deduplicate identical merged cell objects within the same row
                cell_id = id(cell._tc) if hasattr(cell, "_tc") else id(cell)
                if cell_id in seen_cells:
                    continue
                seen_cells.add(cell_id)
                cleaned_row.append(_clean(cell.text))
            if any(cleaned_row):
                rows.append(cleaned_row)
        if rows:
            output.append(Document(
                page_content=f"DOCX table {table_index}\n" + "\n".join(" | ".join(r) for r in rows),
                metadata=_metadata(file_path, filename, "docx", chunk_type="table",
                    table_index=table_index, source_anchor=f"Table {table_index}"),
            ))
    return output


def _xlsx_documents(file_path: str, filename: str) -> List[Document]:
    from openpyxl import load_workbook

    # data_only=True returns evaluated formula numbers instead of formula text
    workbook = load_workbook(file_path, read_only=True, data_only=True)
    output: List[Document] = []
    try:
        for sheet in workbook.worksheets:
            batch, first_row, last_row = [], None, None
            for row in sheet.iter_rows():
                if not row:
                    continue
                cells = []
                for cell in row:
                    if cell.value is not None:
                        coord = getattr(cell, "coordinate", None) or (
                            f"R{cell.row}C{cell.column}" if getattr(cell, "row", None) and getattr(cell, "column", None) else ""
                        )
                        label = f"{coord}=" if coord else ""
                        cells.append(f"{label}{_clean(cell.value)}")
                if not cells:
                    continue
                row_idx = getattr(row[0], "row", None)
                first_row = row_idx if first_row is None else first_row
                last_row = row_idx or last_row
                batch.append(" | ".join(cells))
                if len(batch) >= 25:
                    anchor = f"Sheet {sheet.title}, rows {first_row}-{last_row}" if first_row and last_row else f"Sheet {sheet.title}"
                    output.append(Document(page_content=f"Worksheet: {sheet.title}\n" + "\n".join(batch),
                        metadata=_metadata(file_path, filename, "xlsx", chunk_type="table", sheet_name=sheet.title,
                            row_start=first_row, row_end=last_row, source_anchor=anchor)))
                    batch, first_row, last_row = [], None, None
            if batch:
                anchor = f"Sheet {sheet.title}, rows {first_row}-{last_row}" if first_row and last_row else f"Sheet {sheet.title}"
                output.append(Document(page_content=f"Worksheet: {sheet.title}\n" + "\n".join(batch),
                    metadata=_metadata(file_path, filename, "xlsx", chunk_type="table", sheet_name=sheet.title,
                        row_start=first_row, row_end=last_row, source_anchor=anchor)))
    finally:
        workbook.close()
    return output


def _pptx_documents(file_path: str, filename: str) -> List[Document]:
    from pptx import Presentation

    presentation = Presentation(file_path)
    output: List[Document] = []
    for slide_number, slide in enumerate(presentation.slides, start=1):
        parts = []
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False):
                text = _clean(shape.text)
                if text:
                    parts.append(text)
            if getattr(shape, "has_table", False):
                for row in shape.table.rows:
                    parts.append(" | ".join(_clean(cell.text) for cell in row.cells))
        if parts:
            output.append(Document(page_content="\n".join(parts),
                metadata=_metadata(file_path, filename, "pptx", slide_number=slide_number,
                    page=slide_number - 1, source_anchor=f"Slide {slide_number}")))
    return output


def process_office_document(file_path: str, filename: str) -> List[Document]:
    """Load DOCX, XLSX, or PPTX content with paragraph/sheet/slide anchors."""
    extension = os.path.splitext(filename)[1].lower()
    loaders = {".docx": _docx_documents, ".xlsx": _xlsx_documents, ".pptx": _pptx_documents}
    loader = loaders.get(extension)
    if not loader:
        raise ValueError(f"Unsupported Office document: {extension}")
    try:
        return loader(file_path, filename)
    except ImportError as exc:
        logger.exception("Office document dependency is unavailable")
        raise RuntimeError("Office document support is missing. Install the project requirements.") from exc
