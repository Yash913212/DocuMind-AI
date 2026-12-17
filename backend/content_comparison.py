"""Evidence-first comparison of every indexed passage, without generated claims."""

import re
import unicodedata
from backend.quantities import label_key, passage_key, literals
from collections import Counter, defaultdict

from backend.models import ChangeItem, CompareResult, ComparisonPassage, SimilarityItem


_STOP_WORDS = set("a an the and or of in on to for from with by as is are was were be been this that these those it its at into document page section chapter".split())


def _key(text):
    return passage_key(text) if text else None


def _field(text):
    match = re.match(r"^\s*\|?\s*([^:|=\n]{1,100}?)(?:\s*[:=|]|\s+(?:is\s+)?(?=[+±−.\d-]))", text, re.I)
    if match and any(c.isalpha() for c in match[1]):
        return label_key(match[1])
    return None


def _tokens(text):
    words = "".join(c if c.isalnum() or unicodedata.category(c).startswith("M") else " "
                    for c in label_key(text))
    return set(words.split()) - _STOP_WORDS


def _number(value, default=0):
    return value if isinstance(value, int) and not isinstance(value, bool) else default


def _table_rows(text):
    """Preserve column identity for Markdown tables even if columns move."""
    def cells(line):
        return [cell.strip() for cell in line.strip().strip("|").split("|")]

    rows = text.splitlines()
    i = 0
    while i < len(rows):
        headers = cells(rows[i])
        separator = cells(rows[i+1]) if i+1 < len(rows) else []
        if (len(headers) >= 2 and len(headers) == len(separator) and all(headers)
                and len(set(headers)) == len(headers)
                and all(re.fullmatch(r":?-{2,}:?", value) for value in separator)
                and i + 2 < len(rows) and len(cells(rows[i+2])) == len(headers)):
            i += 2
            while i < len(rows) and len(cells(rows[i])) == len(headers):
                values = cells(rows[i])
                # Keep the first (row identifier) column first. Other fields
                # are sorted by header so values cannot drift across columns.
                pairs = sorted(zip(headers[1:], values[1:]))
                yield f"{headers[0]} {values[0]} | " + " | ".join(f"{k}: {v}" for k, v in pairs)
                i += 1
        else:
            yield rows[i]
            i += 1


def _read_passages(chunks):
    """Keep source chunks intact for reading; deduplicate repeated indexed passages."""
    sources, passages, seen = [], [], set()
    ordered = sorted(enumerate(chunks), key=lambda pair: (
        _number((pair[1].get("metadata") or {}).get("page")),
        _number((pair[1].get("metadata") or {}).get("chunk_index"), pair[0]),
    ))
    for _, chunk in ordered:
        text = (chunk.get("content") or "").strip()
        if not text:
            continue
        meta = chunk.get("metadata") or {}
        page = meta.get("page")
        source = ComparisonPassage(
            content=text,
            page=page + 1 if isinstance(page, int) and page >= 0 else None,
            title=str(meta.get("section") or meta.get("table_title") or "Extracted content"),
            kind=str(meta.get("chunk_type") or "text"),
        )
        sources.append(source)
        # Split sentences and paragraphs, retaining complete table rows. Never cut
        # at decimal points. Single PDF line wraps remain in the same passage.
        pattern = r"\n+|(?<=[.!?])\s+(?=[^\W\d_])" if source.kind == "table" else r"\n\s*\n|(?<=[.!?])\s+(?=[^\W\d_])"
        if sum(bool(_field(row)) for row in text.splitlines()) >= 2:
            pattern = r"\n+|(?<=[.!?])\s+(?=[^\W\d_])"
        parts = _table_rows(text) if "|" in text and "---" in text else re.split(pattern, text)
        for part in parts:
            part = part.strip()
            key = _key(part)
            if key and key not in seen:
                seen.add(key)
                passages.append(source.model_copy(update={"content": part}))
    return sources, passages


def compare_indexed_content(doc_a, doc_b, chunks_a, chunks_b):
    content_a, passages_a = _read_passages(chunks_a)
    content_b, passages_b = _read_passages(chunks_b)
    note = (
        "Compared all available indexed text, tables, and figure descriptions. "
        "Table findings pair cells with column names. Original rows appear in Contents. "
        "Repeated passages are counted once. Matches preserve measurement units and signs while ignoring prose case and extra spaces. "
        "Related wording is shown as a difference, not assumed to mean the same thing. "
        "Scans or images without extracted content cannot be compared."
    )
    common = dict(doc_a=doc_a, doc_b=doc_b, content_a=content_a, content_b=content_b,
                  passages_a=len(passages_a), passages_b=len(passages_b), coverage_note=note)
    if not passages_a or not passages_b:
        return CompareResult(**common, summary="Comparison unavailable: one or both files have no readable indexed content. Upload and index them before comparing.",
                             total_changes=0, changes=[])

    exact_b = {_key(p.content): i for i, p in enumerate(passages_b)}
    used_a, used_b, similarities, changes = set(), set(), [], []
    for i, a in enumerate(passages_a):
        j = exact_b.get(_key(a.content))
        if j is None:
            continue
        b = passages_b[j]
        used_a.add(i)
        used_b.add(j)
        similarities.append(SimilarityItem(category="text", item=a.title,
            shared_value=a.content, value_a=a.content, value_b=b.content,
            page_a=a.page, page_b=b.page, details="Matching text in both files (preserving unit case and signs)."))

    # Use a word index instead of comparing every passage to every other passage.
    # Very common terms are not useful evidence for aligning two passages.
    tokens_b = [_tokens(p.content) for p in passages_b]
    index = defaultdict(list)
    for j, words in enumerate(tokens_b):
        if j not in used_b:
            for word in words:
                index[word].append(j)
    # Prioritize an unambiguous row label even when the value is the only other word.
    fields_a = [_field(p.content) for p in passages_a]
    fields_b = [_field(p.content) for p in passages_b]
    counts_a, counts_b = Counter(fields_a), Counter(fields_b)
    rows = {name: j for j, name in enumerate(fields_b) if name and counts_b[name] == 1}
    candidates = []
    for i, a in enumerate(passages_a):
        if i in used_a:
            continue
        field = fields_a[i]
        if field in rows and counts_a[field] == 1 and rows[field] not in used_b:
            candidates.append((-2, i, rows[field]))
            continue
        words = _tokens(a.content)
        hits = Counter()
        for word in sorted(words, key=lambda w: (len(index[w]), w))[:24]:
            if len(index[word]) <= max(100, len(passages_b) // 4):
                hits.update(index[word])
        for j, _ in hits.most_common(64):
            overlap = len(words & tokens_b[j])
            score = overlap / max(1, len(words | tokens_b[j]))
            if overlap >= 2 and score >= .45:
                candidates.append((-score, i, j))
    for _, i, j in sorted(candidates):
        if i in used_a or j in used_b:
            continue
        a, b = passages_a[i], passages_b[j]
        used_a.add(i)
        used_b.add(j)
        label = a.content.split(":", 1)[0].strip() if ":" in a.content else a.title
        category = "table" if a.kind == b.kind == "table" else "text"
        if literals(a.content) != literals(b.content):
            category = "value"
        changes.append(ChangeItem(category=category, item=label[:100].title(),
            old_value=a.content, new_value=b.content, page_old=a.page, page_new=b.page,
            details="Related wording with different text. Read both source passages below."))

    only_a = [p for i, p in enumerate(passages_a) if i not in used_a]
    only_b = [p for i, p in enumerate(passages_b) if i not in used_b]
    if not changes and not only_a and not only_b:
        relationship = "matching"
        summary = "The extracted passages match. No textual differences were found."
    elif not similarities and not changes:
        relationship = "different"
        summary = "No matching or closely related passages were found. Read the contents of each file side by side below."
    else:
        relationship = "partial"
        matching_label = "portion" if len(similarities) == 1 else "portions"
        difference_label = "difference" if len(changes) == 1 else "differences"
        summary = f"Found {len(similarities)} matching {matching_label} and {len(changes)} paired {difference_label}."
    if only_a or only_b:
        summary += f" Unmatched passages: {len(only_a)} in A, {len(only_b)} in B."
    return CompareResult(**common, relationship=relationship, summary=summary,
        total_similarities=len(similarities), similarities=similarities,
        total_changes=len(changes), changes=changes, only_a=only_a, only_b=only_b,
        aligned_sections=len(similarities) + len(changes))
