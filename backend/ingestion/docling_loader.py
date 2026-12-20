"""
Unified document loading and semantic chunking powered by IBM Docling.
Supports PDF, DOCX, XLSX, PPTX, Markdown, TXT, CSV, and image files with
layout analysis, TableFormer table extraction, page/picture image export,
and structure-aware HybridChunker splitting.
"""

from dataclasses import dataclass, field
from io import BytesIO
import logging
import os
import threading
from typing import Any, Dict, List, Optional

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from backend.config import (
    CHUNK_OVERLAP,
    CHUNK_SIZE,
    DOCLING_DO_OCR,
    DOCLING_MAX_TOKENS,
    EMBEDDING_MODEL,
    ENABLE_TABLE_RETRIEVAL,
    MAX_IMAGE_DIMENSION,
    PAGE_IMAGE_DPI,
)
from backend.ingestion import pdf_processor
from backend.ingestion.ocr import ocr_options, requested_languages, warn
from backend.sensitive_content import require_safe_normal_content

logger = logging.getLogger(__name__)

_CONVERTER_LOCK = threading.Lock()
_CONVERTERS: Dict[tuple, Any] = {}
_CHUNKER_LOCK = threading.Lock()
_CHUNKER: Any = None


@dataclass
class DoclingLoadResult:
    """Normalized output from loading and chunking a document with Docling."""

    chunks: List[Document] = field(default_factory=list)
    figure_chunks: List[Document] = field(default_factory=list)
    pages: List[Dict[str, Any]] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)


def _get_converter(do_ocr: bool = True):
    """Return a cached thread-safe Docling DocumentConverter."""
    with _CONVERTER_LOCK:
        key = (do_ocr, requested_languages() if do_ocr else ())
        converter = _CONVERTERS.get(key)
        if converter is not None:
            return converter

        from docling.datamodel.base_models import InputFormat
        from docling.datamodel.pipeline_options import PdfPipelineOptions
        from docling.document_converter import DocumentConverter, PdfFormatOption, ImageFormatOption

        images_scale = min(2.0, max(1.0, PAGE_IMAGE_DPI / 72.0))
        pdf_options = PdfPipelineOptions(
            do_ocr=do_ocr,
            do_table_structure=True,
            generate_page_images=True,
            generate_picture_images=True,
            images_scale=images_scale,
        )
        if do_ocr:
            pdf_options.ocr_options = ocr_options()
        converter = DocumentConverter(
            format_options={
                InputFormat.PDF: PdfFormatOption(pipeline_options=pdf_options),
                InputFormat.IMAGE: ImageFormatOption(pipeline_options=pdf_options),
            }
        )
        # Bound the number of cached language combinations in a long-lived server.
        if len(_CONVERTERS) >= 3:
            _CONVERTERS.pop(next(iter(_CONVERTERS)))
        _CONVERTERS[key] = converter
        return converter


def _get_chunker():
    """Return a cached Docling HybridChunker aligned with the embedding tokenizer."""
    global _CHUNKER
    with _CHUNKER_LOCK:
        if _CHUNKER is not None:
            return _CHUNKER

        from docling.chunking import HybridChunker

        try:
            from docling_core.transforms.chunker.tokenizer.huggingface import (
                HuggingFaceTokenizer,
            )
            from transformers import AutoTokenizer

            hf_tok = AutoTokenizer.from_pretrained(EMBEDDING_MODEL, local_files_only=os.environ.get("HF_HUB_OFFLINE") == "1")
            tokenizer = HuggingFaceTokenizer(
                tokenizer=hf_tok,
                max_tokens=DOCLING_MAX_TOKENS,
            )
            _CHUNKER = HybridChunker(tokenizer=tokenizer, merge_peers=True)
        except Exception as exc:
            logger.warning(
                "Falling back to default HybridChunker tokenizer (%s): %s",
                EMBEDDING_MODEL,
                exc,
            )
            _CHUNKER = HybridChunker()
        return _CHUNKER


def _convert_source(file_path: str, filename: str):
    """Convert a local file with Docling, handling offline OCR and plain-text edge cases."""
    from docling.datamodel.base_models import DocumentStream
    from docling.exceptions import ConversionError

    ext = os.path.splitext(filename)[1].lower()
    converter = _get_converter(do_ocr=DOCLING_DO_OCR and ext in (".pdf", ".png", ".jpg", ".jpeg", ".webp"))
    try:
        result = converter.convert(file_path)
        for message in getattr(result, "_documind_ocr_warnings", []):
            warn(message)
        if getattr(result, "errors", []):
            warn("Some document regions could not be extracted. Check the source and re-upload after correcting the extraction problem.")
        return result
    except ConversionError:
        ext = os.path.splitext(filename)[1].lower()
        if ext in (".txt", ".md"):
            with open(file_path, "rb") as handle:
                raw_bytes = handle.read()
            stem = os.path.splitext(filename)[0] or "document"
            stream = DocumentStream(name=f"{stem}.md", stream=BytesIO(raw_bytes))
            return converter.convert(stream)
        raise


def _save_bounded_image(pil_image, output_path: str):
    """Save a PIL image bounded to MAX_IMAGE_DIMENSION."""
    img = pil_image.copy()
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")
    img.thumbnail((MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION))
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    img.save(output_path, format="PNG")


def _extract_artifacts(docling_doc, file_path: str, filename: str, document_id: str):
    """Save Docling-rendered page and figure images and return page/figure structures."""
    prefix = pdf_processor.artifact_prefix(filename)
    page_images_dir = pdf_processor.PAGE_IMAGES_DIR
    extracted_images_dir = pdf_processor.EXTRACTED_IMAGES_DIR

    page_image_paths: Dict[int, str] = {}
    pages_by_index: Dict[int, Dict[str, Any]] = {}

    for page_no, page_item in sorted((docling_doc.pages or {}).items()):
        page_idx = max(0, int(page_no) - 1)
        img_path = None
        page_img_ref = getattr(page_item, "image", None)
        pil_img = getattr(page_img_ref, "pil_image", None) if page_img_ref is not None else None
        if pil_img is not None:
            img_filename = f"{prefix}{document_id}_page_{page_idx}.png"
            candidate_path = os.path.join(page_images_dir, img_filename)
            try:
                _save_bounded_image(pil_img, candidate_path)
                img_path = candidate_path
                page_image_paths[page_idx] = candidate_path
            except Exception as exc:
                logger.warning("Failed to save Docling page image p%s: %s", page_no, exc)

        pages_by_index[page_idx] = {
            "document_id": document_id,
            "document_name": filename,
            "page_number": page_idx,
            "section": "",
            "text": "",
            "figures": [],
            "images": [],
            "page_image_path": img_path,
            "source": file_path,
        }

    figure_chunks: List[Document] = []
    for pic_idx, picture in enumerate(getattr(docling_doc, "pictures", None) or []):
        prov_list = getattr(picture, "prov", None) or []
        page_idx = max(0, int(prov_list[0].page_no) - 1) if prov_list else 0
        pil_pic = None
        try:
            pil_pic = picture.get_image(docling_doc)
        except Exception:
            pil_pic = None

        if pil_pic is None or pil_pic.width < 50 or pil_pic.height < 50:
            continue

        img_filename = f"{prefix}{document_id}_p{page_idx}_img{pic_idx}.png"
        img_path = os.path.join(extracted_images_dir, img_filename)
        try:
            _save_bounded_image(pil_pic, img_path)
        except Exception as exc:
            logger.warning("Failed to save Docling picture %s: %s", pic_idx, exc)
            continue

        caption = ""
        try:
            caption = (picture.caption_text(docling_doc) or "").strip()
        except Exception:
            caption = ""

        figure_id = f"Figure {pic_idx + 1}"
        figure_data = {
            "type": "figure",
            "figure_index": pic_idx,
            "figure_id": figure_id,
            "title": caption,
            "page": page_idx,
            "image_path": img_path,
            "width": pil_pic.width,
            "height": pil_pic.height,
        }
        if page_idx in pages_by_index:
            pages_by_index[page_idx]["figures"].append(figure_data)
            pages_by_index[page_idx]["images"].append(img_path)

        fig_text = pdf_processor.figure_to_text(figure_data)
        figure_chunks.append(
            Document(
                page_content=fig_text,
                metadata={
                    "source": file_path,
                    "page": page_idx,
                    "chunk_type": "figure",
                    "document_name": filename,
                    "document_id": document_id,
                    "figure_id": figure_id,
                    "image_path": img_path,
                    "section": "",
                    "source_anchor": f"{figure_id} · Page {page_idx + 1}",
                    "loader": "docling",
                },
            )
        )

    return [pages_by_index[idx] for idx in sorted(pages_by_index)], figure_chunks


def _item_label(item: Any) -> str:
    label = getattr(item, "label", "")
    return str(getattr(label, "value", label) or "").lower()


def _native_manual(file_path, filename, document_id):
    """Keep native text on its original page in long, simple single-column PDFs."""
    import pymupdf

    with pymupdf.open(file_path) as pdf:
        if pdf.needs_pass or len(pdf) < 8:
            return None
        texts = []
        for page in pdf:
            # A single ambiguous page sends the entire file through the normal
            # layout/OCR pipeline, before any preview or chunk is published.
            if (page.rotation or page.first_widget or page.first_annot or
                    page.get_image_info() or page.get_drawings()):
                return None
            blocks = page.get_text("blocks", sort=True)
            if not blocks or any(block[6] != 0 for block in blocks):
                return None
            if max(b[0] for b in blocks) - min(b[0] for b in blocks) > 24:
                return None
            text = "\n".join(block[4].strip() for block in blocks).strip()
            if len(text) < 80 or not text.isascii() or any(mark in text for mark in ("|", "\t", "   ")):
                return None
            texts.append(text)
        require_safe_normal_content(filename, "\n".join(texts))
        splitter = RecursiveCharacterTextSplitter(chunk_size=CHUNK_SIZE, chunk_overlap=CHUNK_OVERLAP)
        prefix = pdf_processor.artifact_prefix(filename)
        os.makedirs(pdf_processor.PAGE_IMAGES_DIR, exist_ok=True)
        pages, chunks = [], []
        for index, text in enumerate(texts):
            page = pdf[index]
            path = os.path.join(pdf_processor.PAGE_IMAGES_DIR, f"{prefix}{document_id}_page_{index}.png")
            scale = min(PAGE_IMAGE_DPI / 72, MAX_IMAGE_DIMENSION / max(page.rect.width, page.rect.height))
            page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False).save(path)
            common = {"source": file_path, "document_id": document_id, "document_name": filename}
            pages.append({**common, "page_number": index, "section": "", "text": text,
                          "figures": [], "images": [], "page_image_path": path})
            for piece in splitter.split_text(text):
                chunks.append(Document(page_content=piece, metadata={
                    **common, "page": index, "source_anchor": f"Page {index + 1}",
                    "chunk_type": "text", "file_type": "pdf", "loader": "native_pdf",
                }))
        return DoclingLoadResult(chunks=chunks, pages=pages, metadata={
            "document_id": document_id, "document_name": filename, "total_pages": len(pages),
            "total_tables": 0, "total_figures": 0, "total_images": 0, "loader": "native_pdf",
        })


def load_with_docling(
    file_path: str,
    filename: str,
    document_id: str,
) -> DoclingLoadResult:
    """Load, extract layout/tables/images, and semantically chunk a file via Docling."""
    if not os.path.exists(file_path) or os.path.getsize(file_path) == 0:
        return DoclingLoadResult()

    ext = os.path.splitext(filename)[1].lower()
    file_type = ext.lstrip(".") or "txt"

    if ext == ".pdf":
        manual = _native_manual(file_path, filename, document_id)
        if manual is not None:
            return manual

    if ext == ".txt":
        # Markdown conversion folds adjacent rows together. Preserve plain-text
        # field boundaries, signs and Unicode for retrieval and comparison.
        try:
            with open(file_path, encoding="utf-8-sig") as stream:
                raw = stream.read()
        except UnicodeDecodeError:
            pass  # retain converter support for other encodings
        else:
            require_safe_normal_content(filename, raw)
            splitter = RecursiveCharacterTextSplitter(chunk_size=CHUNK_SIZE, chunk_overlap=CHUNK_OVERLAP)
            chunks = [Document(page_content=piece, metadata={
                "source": file_path, "page": -1, "document_name": filename, "document_id": document_id,
                "chunk_type": "text", "file_type": file_type, "loader": "text",
                "source_anchor": f"Passage {i + 1}",
            }) for i, piece in enumerate(splitter.split_text(raw)) if piece.strip()]
            return DoclingLoadResult(chunks=chunks, metadata={"loader": "text"})

    result = _convert_source(file_path, filename)
    docling_doc = result.document
    # Screen the complete local extraction before chunk boundaries can split
    # credentials and before rendered artifacts enter the vision pipeline.
    require_safe_normal_content(filename, docling_doc.export_to_markdown())

    has_pages = bool(getattr(docling_doc, "pages", None))
    pages, figure_chunks = _extract_artifacts(docling_doc, file_path, filename, document_id)
    pages_lookup = {p["page_number"]: p for p in pages}

    chunker = _get_chunker()
    raw_chunks = list(chunker.chunk(docling_doc))

    chunks: List[Document] = []
    table_counter = 0

    for idx, raw_chunk in enumerate(raw_chunks):
        content = chunker.contextualize(raw_chunk).strip()
        if not content:
            continue

        meta = getattr(raw_chunk, "meta", None)
        headings = list(getattr(meta, "headings", None) or [])
        section = str(headings[0]) if headings else ""
        subsection = str(headings[-1]) if len(headings) > 1 else ""

        doc_items = list(getattr(meta, "doc_items", None) or [])
        labels = [_item_label(item) for item in doc_items]

        page_numbers = sorted(
            {
                int(prov.page_no)
                for item in doc_items
                for prov in (getattr(item, "prov", None) or [])
                if getattr(prov, "page_no", None) is not None
            }
        )

        if has_pages and page_numbers:
            page = max(0, page_numbers[0] - 1)
        else:
            page = -1

        if page in pages_lookup:
            page_entry = pages_lookup[page]
            page_entry["text"] = (page_entry["text"] + "\n" + content).strip()
            if section and not page_entry["section"]:
                page_entry["section"] = section

        contains_table = any(label == "table" for label in labels)
        if ext in (".csv", ".xlsx"):
            chunk_type = "table"
        elif contains_table and ENABLE_TABLE_RETRIEVAL:
            chunk_type = "table"
        else:
            chunk_type = "text"

        metadata: Dict[str, Any] = {
            "source": file_path,
            "page": page,
            "chunk_type": chunk_type,
            "document_name": filename,
            "document_id": document_id,
            "file_type": file_type,
            "section": section,
            "subsection": subsection,
            "loader": "docling",
        }

        if chunk_type == "table":
            table_counter += 1
            metadata["table_index"] = table_counter
            metadata["table_title"] = subsection or section or f"Table {table_counter}"
            anchor = f"Table {table_counter}"
            if page >= 0:
                anchor += f" · Page {page + 1}"
            elif section:
                anchor += f" · {section}"
        elif ext == ".pptx" and page >= 0:
            metadata["slide_number"] = page + 1
            anchor = f"Slide {page + 1}" + (f" · {section}" if section else "")
        elif page >= 0:
            anchor = f"Page {page + 1}" + (f" · {section}" if section else "")
        else:
            anchor = f"Passage {idx + 1}" + (f" · {section}" if section else "")

        metadata["source_anchor"] = anchor
        chunks.append(Document(page_content=content, metadata=metadata))

    if not chunks:
        markdown_text = (docling_doc.export_to_markdown() or "").strip()
        if markdown_text:
            splitter = RecursiveCharacterTextSplitter(
                chunk_size=CHUNK_SIZE,
                chunk_overlap=CHUNK_OVERLAP,
            )
            for idx, piece in enumerate(splitter.split_text(markdown_text)):
                piece = piece.strip()
                if not piece:
                    continue
                chunks.append(
                    Document(
                        page_content=piece,
                        metadata={
                            "source": file_path,
                            "page": 0 if has_pages else -1,
                            "chunk_type": "table" if ext in (".csv", ".xlsx") else "text",
                            "document_name": filename,
                            "document_id": document_id,
                            "file_type": file_type,
                            "section": "",
                            "subsection": "",
                            "source_anchor": f"Page 1" if has_pages else f"Passage {idx + 1}",
                            "loader": "docling",
                        },
                    )
                )

    doc_tables = getattr(docling_doc, "tables", None) or []
    doc_pictures = getattr(docling_doc, "pictures", None) or []
    doc_metadata = {
        "document_id": document_id,
        "document_name": filename,
        "total_pages": len(pages) if pages else len(getattr(docling_doc, "pages", None) or {}),
        "total_tables": max(table_counter, len(doc_tables)),
        "total_figures": len(doc_pictures),
        "total_images": sum(len(p.get("images", [])) for p in pages),
        "loader": "docling",
    }

    return DoclingLoadResult(
        chunks=chunks,
        figure_chunks=figure_chunks,
        pages=pages,
        metadata=doc_metadata,
    )


def extract_image_text_with_docling(file_path: str, filename: str) -> str:
    """Use Docling to extract OCR/layout text from a standalone image file."""
    result = _convert_source(file_path, filename)
    return (result.document.export_to_markdown() or "").strip()
