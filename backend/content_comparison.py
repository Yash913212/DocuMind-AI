"""Evidence-first comparison of every indexed passage, without generated claims."""

import re
from collections import Counter, defaultdict

from backend.models import ChangeItem, CompareResult, ComparisonPassage, SimilarityItem


_STOP_WORDS = set("a an the and or of in on to for from with by as is are was were be been this that these those it its at into document page section chapter".split())


def _key(text):
    return re.sub(r"\s+", " ", text).strip().casefold()


def _tokens(text):
    return set(re.findall(r"\w+", text.casefold())) - _STOP_WORDS


def _number(value, default=0):
    return value if isinstance(value, int) and not isinstance(value, bool) else default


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
        for part in re.split(pattern, text):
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
        "Repeated passages are counted once. Matches ignore letter case and whitespace; "
        "related wording is shown as a difference, not assumed to mean the same thing. "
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
            page_a=a.page, page_b=b.page, details="Matching text in both files (ignoring case and whitespace)."))

    # Use a word index instead of comparing every passage to every other passage.
    # Very common terms are not useful evidence for aligning two passages.
    tokens_b = [_tokens(p.content) for p in passages_b]
    index = defaultdict(list)
    for j, words in enumerate(tokens_b):
        if j not in used_b:
            for word in words:
                index[word].append(j)
    candidates = []
    for i, a in enumerate(passages_a):
        if i in used_a:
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
        if re.findall(r"\d+(?:\.\d+)?", a.content) != re.findall(r"\d+(?:\.\d+)?", b.content):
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
