"""Ordered, source-backed branches for the single-document reader."""
import ntpath
import re
from collections import Counter


def belongs_to(document, metadata):
    # Older indexes may carry a Windows path but no separate document_name.
    names = [metadata.get("document_name"), ntpath.basename(metadata.get("source") or "")]
    return document in names and all(not name or name == document for name in names)


def document_vectors(document, data):
    indices = [i for i, meta in enumerate(data["metadatas"]) if belongs_to(document, meta or {})]
    return {key: [data[key][i] for i in indices]
            for key in ("ids", "documents", "metadatas", "embeddings")}


def _number(value, default):
    try:
        number = int(value)
        return number if number >= 0 else default
    except (ValueError, TypeError):
        return default


def build_document_map(document, chunks):
    ordered = []
    for pos, chunk in enumerate(chunks):
        meta = chunk.get("metadata") or {}
        text = (chunk.get("content") or "").strip()
        if text and belongs_to(document, meta):
            page = _number(meta.get("page"), None)
            ordered.append((page, _number(meta.get("chunk_index"), pos), meta, text))
    ordered.sort(key=lambda row: (row[0] is None, row[0], row[1]))

    sections = []
    for page, _, meta, text in ordered:
        kind = meta.get("chunk_type") or "text"
        heading = meta.get("table_title") or meta.get("subsection") or meta.get("section")
        # A short text file can be indexed as a single chunk. Keep paragraphs
        # individually selectable without fragmenting tables or OCR line breaks.
        parts = re.split(r"\n[ \t\r]*\n+", text) if kind == "text" and len(ordered) == 1 else [text]
        for part in parts:
            if not part.strip():
                continue
            number = len(sections) + 1
            fallback = f"Page {page + 1}" if page is not None else f"Passage {number}"
            first = next((line.strip(" \t#*|") for line in part.splitlines() if re.search(r"\w", line)), "")
            title = (heading if len(parts) == 1 else None) or first or fallback
            if kind == "visual_page":
                title = "AI page description"
            elif kind == "figure":
                title = meta.get("figure_id") or "Figure description"
            sections.append({
                "title": title[:84].rstrip() + ("…" if len(title) > 84 else ""),
                "text": part.strip(),
                "source_anchor": meta.get("source_anchor") or fallback,
                "page_number": page + 1 if page is not None else None,
                "chunk_type": kind,
            })
    # Long sections often span several indexed chunks with the same heading.
    counts = Counter(section["title"] for section in sections)
    seen = Counter()
    for section in sections:
        title = section["title"]
        seen[title] += 1
        if counts[title] > 1:
            section["part"] = seen[title]
    return {"document": document, "sections": sections}
