"""
Main document processing orchestrator.
Uses IBM Docling for unified document parsing, table structure extraction,
layout-aware chunking, and artifact extraction across supported file formats.
"""

import asyncio
import json
import logging
import os
import uuid
from anyio import to_thread
from typing import AsyncGenerator, Dict, List

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from backend.config import (
    CHUNK_SIZE,
    CHUNK_OVERLAP,
    ENABLE_DIAGRAM_ANALYSIS,
    ENABLE_VISUAL_RETRIEVAL,
)
from backend.database import db_manager
from backend.sensitive_content import (
    SensitiveContentError, UNREADABLE_MESSAGE,
    require_safe_normal_content, screen_extracted_document,
)
from backend.config import is_private_mode, get_privacy_mode, set_request_privacy_mode
from backend.ingestion.docling_loader import (
    extract_image_text_with_docling,
    load_with_docling,
)
from backend.ingestion.ocr import extraction_warnings, requested_languages
from backend.vision import (
    describe_image,
    analyze_technical_page,
    analyze_diagram,
)

logger = logging.getLogger(__name__)


def local_vision(function, *args):
    """Raw document images stay local even if OCR misses sensitive text."""
    original_mode = get_privacy_mode()
    set_request_privacy_mode("private")
    try:
        return function(*args)
    finally:
        set_request_privacy_mode(original_mode)


def sse(data: dict) -> str:
    """Format data as a Server-Sent Event."""
    return f"data: {json.dumps(data)}\n\n"


async def process_document(
    file_path: str,
    filename: str,
    upload_lock: asyncio.Lock,
    store_batch=db_manager.add_documents,
) -> AsyncGenerator[str, None]:
    """
    Main document processing pipeline powered by IBM Docling.
    Handles PDF, DOCX, XLSX, PPTX, MD, TXT, CSV via Docling layout & chunking,
    and standalone images via vision + Docling text extraction.

    Yields SSE progress events.
    """
    ext = os.path.splitext(filename)[1].lower()
    document_id = str(uuid.uuid4())

    try:
        require_safe_normal_content(filename)
        yield sse({"type": "progress", "phase": "upload", "percent": 25})

        if ext in [".png", ".jpg", ".jpeg", ".webp"]:
            async for event in _process_image(
                file_path, filename, document_id, upload_lock, store_batch
            ):
                yield event
        else:
            async for event in _process_with_docling(
                file_path, filename, ext, document_id, upload_lock, store_batch
            ):
                yield event

    except SensitiveContentError as exc:
        yield sse({"type": "error", "code": "private_mode_required", "message": str(exc)})
    except Exception as exc:
        logger.error(f"Document processing error: {exc}", exc_info=True)
        yield sse({"type": "error", "message": f"Failed to process document: {str(exc)}"})


async def _process_with_docling(
    file_path: str,
    filename: str,
    ext: str,
    document_id: str,
    upload_lock: asyncio.Lock,
    store_batch=db_manager.add_documents,
) -> AsyncGenerator[str, None]:
    """Load, extract layout/tables/figures, and index chunks using Docling."""
    yield sse({"type": "progress", "phase": "analyzing", "percent": 30})

    load_result = await asyncio.to_thread(
        load_with_docling, file_path, filename, document_id
    )
    screen_extracted_document(filename, load_result)
    pages = load_result.pages
    doc_metadata = load_result.metadata
    text_splits = list(load_result.chunks)
    figure_docs = list(load_result.figure_chunks)

    if pages:
        yield sse({
            "type": "progress",
            "phase": "extracting",
            "percent": 45,
            "detail": f"{len(pages)} pages found",
        })
    else:
        yield sse({
            "type": "progress",
            "phase": "extracting",
            "percent": 45,
            "detail": f"{len(text_splits)} chunks extracted",
        })

    visual_docs: List[Document] = []
    visual_status = {"enabled": False, "eligible": 0, "analyzed": 0, "failed": 0}
    if ext == ".pdf" and pages and (ENABLE_VISUAL_RETRIEVAL or ENABLE_DIAGRAM_ANALYSIS):
        visual_status["enabled"] = True
        yield sse({"type": "progress", "phase": "vision", "percent": 50,
                   "detail": "Analyzing all eligible visual pages. Large documents may take several minutes."})
        visual_docs = await _process_visual_pages(
            pages, file_path, filename, document_id, visual_status
        )
        if visual_docs:
            yield sse({
                "type": "progress",
                "phase": "vision",
                "percent": 60,
                "detail": f"{len(visual_docs)} visual descriptions generated",
            })

    extra_splits: List[Document] = []
    if figure_docs or visual_docs:
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=CHUNK_SIZE, chunk_overlap=CHUNK_OVERLAP
        )
        extra_splits = await asyncio.to_thread(
            splitter.split_documents, figure_docs + visual_docs
        )

    all_docs = text_splits + extra_splits
    for index, chunk in enumerate(all_docs):
        chunk.metadata["chunk_index"] = index
        if ext == ".pdf":
            chunk.metadata.update({f"visual_analysis_{key}": value for key, value in visual_status.items()})

    if not all_docs:
        yield sse({"type": "error", "message": "No extractable content found."})
        return

    yield sse({
        "type": "progress",
        "phase": "embedding",
        "percent": 65,
        "detail": f"{len(all_docs)} total chunks to embed",
    })

    total = len(all_docs)
    batch_size = 5
    for i in range(0, total, batch_size):
        batch = all_docs[i: i + batch_size]
        ids = [str(uuid.uuid4()) for _ in batch]
        async with upload_lock:
            await to_thread.run_sync(store_batch, batch, ids)
        percent = 65 + int(35 * (i + len(batch)) / total)
        yield sse({
            "type": "progress",
            "phase": "embedding",
            "percent": min(percent, 99),
        })

    done_payload = {
        "type": "done",
        "filename": filename,
        "chunks_added": total,
        "loader": doc_metadata.get("loader", "docling"),
        "ocr_languages": list(requested_languages()) or ["auto"],
    }
    if ext == ".pdf":
        done_payload["visual_analysis"] = visual_status
        if visual_status["failed"]:
            done_payload["warning"] = (
                f"Document indexed, but visual analysis succeeded for {visual_status['analyzed']} "
                f"of {visual_status['eligible']} eligible pages. Restore the local vision model and re-upload to retry."
            )
        done_payload["document_info"] = {
            "pages": doc_metadata.get("total_pages", len(pages)),
            "tables": doc_metadata.get("total_tables", 0),
            "figures": doc_metadata.get("total_figures", len(figure_docs)),
            "images": doc_metadata.get("total_images", 0),
            "text_chunks": sum(d.metadata.get("chunk_type") == "text" for d in all_docs),
            "table_chunks": sum(d.metadata.get("chunk_type") == "table" for d in all_docs),
            "figure_chunks": sum(d.metadata.get("chunk_type") == "figure" for d in all_docs),
            "visual_chunks": sum(d.metadata.get("chunk_type") == "visual_page" for d in all_docs),
        }

    warnings = extraction_warnings()
    if warnings:
        done_payload["warning"] = " ".join([done_payload.get("warning", "")] + warnings).strip()
    yield sse(done_payload)


async def _process_visual_pages(
    pages: List[Dict],
    file_path: str,
    filename: str,
    document_id: str,
    status: Dict = None,
) -> List[Document]:
    """
    Process pages that have visual content (images, diagrams, schematics)
    through the vision model for semantic understanding.
    """
    visual_docs = []

    # Only process pages that have figures/images or are likely to contain diagrams
    visual_pages = [
        p for p in pages
        if (p["figures"] or p["images"] or _page_likely_has_diagram(p))
    ]
    if status is None:
        status = {}
    status.update(eligible=len(visual_pages), analyzed=0, failed=0)

    for page_data in visual_pages:
        page_num = page_data["page_number"]
        page_image = page_data.get("page_image_path")

        if not page_image or not os.path.exists(page_image):
            status["failed"] += 1
            continue

        try:
            # Use vision model to analyze the page
            if ENABLE_DIAGRAM_ANALYSIS and page_data["figures"]:
                analysis = await asyncio.to_thread(
                    local_vision, analyze_diagram, page_image
                )
                description = analysis.get("description", "")
            else:
                analysis = await asyncio.to_thread(
                    local_vision, analyze_technical_page, page_image
                )
                description = analysis.get("description", "")

            if description and description != "Failed to generate description.":
                visual_metadata = {
                    "source": file_path,
                    "page": page_num,
                    "chunk_type": "visual_page",
                    "document_name": filename,
                    "document_id": document_id,
                    "image_path": page_image,
                    "has_diagram": analysis.get("has_diagram", False),
                    "has_table": analysis.get("has_table", False),
                    "section": page_data.get("section", ""),
                }

                visual_docs.append(
                    Document(
                        page_content=f"[Visual Analysis - Page {page_num + 1}]\n{description}",
                        metadata=visual_metadata,
                    )
                )
                status["analyzed"] += 1
            else:
                status["failed"] += 1

        except Exception as e:
            status["failed"] += 1
            logger.warning(f"Vision analysis failed for page {page_num}: {e}")

    return visual_docs


def _page_likely_has_diagram(page_data: Dict) -> bool:
    """Heuristic: does this page likely contain a diagram based on text patterns?"""
    text = page_data.get("text", "").lower()
    indicators = [
        "figure", "fig.", "diagram", "schematic", "circuit",
        "flowchart", "layout", "assembly", "exploded view",
    ]
    return any(ind in text for ind in indicators)


async def _process_image(
    file_path: str,
    filename: str,
    document_id: str,
    upload_lock: asyncio.Lock,
    store_batch=db_manager.add_documents,
) -> AsyncGenerator[str, None]:
    """Process a standalone image file using vision analysis plus Docling text extraction."""
    docling_text = await asyncio.to_thread(extract_image_text_with_docling, file_path, filename)
    require_safe_normal_content(filename, docling_text)
    if not is_private_mode() and not docling_text.strip():
        raise SensitiveContentError(UNREADABLE_MESSAGE)
    description = await asyncio.to_thread(local_vision, describe_image, file_path)
    require_safe_normal_content(description)

    valid_description = (
        description
        and not description.startswith("Error")
        and description != "Failed to generate description."
    )
    parts = []
    if docling_text:
        parts.append(f"Extracted text:\n{docling_text}")
    if valid_description:
        parts.append(description)

    if not parts:
        yield sse({"type": "error", "message": "Failed to process image with vision model or Docling."})
        return

    combined_content = "\n\n".join(parts)
    docs = [
        Document(
            page_content=f"Image Description for {filename}:\n{combined_content}",
            metadata={
                "source": file_path,
                "page": 0,
                "chunk_type": "image",
                "document_name": filename,
                "document_id": document_id,
                "loader": "docling",
            },
        )
    ]

    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE, chunk_overlap=CHUNK_OVERLAP
    )
    splits = await asyncio.to_thread(text_splitter.split_documents, docs)

    total = len(splits)
    batch_size = 5
    for i in range(0, total, batch_size):
        batch = splits[i: i + batch_size]
        ids = [str(uuid.uuid4()) for _ in batch]
        async with upload_lock:
            await to_thread.run_sync(store_batch, batch, ids)
        percent = 25 + int(75 * (i + len(batch)) / total)
        yield sse({"type": "progress", "phase": "embedding", "percent": min(percent, 100)})

    warnings = extraction_warnings()
    if not valid_description:
        warnings.append("Text was extracted, but visual analysis was unavailable. Start the local vision model and re-upload if you need diagram or scene understanding.")
    if not docling_text.strip():
        warnings.append("No text was extracted from this image. Only a visual description was indexed; check the language and scan quality.")
    done = {"type": "done", "filename": filename, "chunks_added": total, "loader": "docling",
            "ocr_languages": list(requested_languages()) or ["auto"]}
    if warnings:
        done["warning"] = " ".join(warnings)
    yield sse(done)
