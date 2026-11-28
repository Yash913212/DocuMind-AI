"""
Document Version Comparison and Change Detection Engine.

Compares two revisions of a technical manual and identifies:
- Changed numerical values and units (e.g., 80°C → 90°C)
- Added, modified, or removed safety warnings and cautions
- Changed component labels and part numbers
- Structured table differences (ratings, specs, row additions/updates)
"""

import json
import logging
import re
from typing import Dict, List, Tuple

from backend.database import db_manager
from backend.llm import create_llm_instance
from backend.models import ChangeItem, CompareResult, SimilarityItem

logger = logging.getLogger(__name__)

_VALID_DIFF_CATEGORIES = ("value", "warning", "table", "label", "text")
_VALID_SIM_CATEGORIES = ("topic", "value", "warning", "table", "label", "text")
_VALID_SEVERITIES = ("info", "warning", "critical")
_NO_CHANGE_PHRASES = ("no change", "unchanged", "identical", "same in both", "matches both")


def _extract_numerical_specs(text: str) -> Dict[str, str]:
    """Regex extractor for key engineering measurements and values."""
    patterns = [
        r'([A-Za-z\s]{3,30}?):\s*([+-]?\d+(?:\.\d+)?\s*(?:°[CF]|K|bar|psi|kPa|MPa|V|mV|kV|A|mA|W|kW|MW|rpm|Hz|kHz|MHz|mm|cm|m|kg|g|lb|dB|L|mL|%))',
        r'(\b[A-Za-z\s]{3,30}?(?:temperature|voltage|current|pressure|flow|speed|torque|power|frequency|weight|dimension))\s*(?:is|=|of)?\s*([+-]?\d+(?:\.\d+)?\s*(?:°[CF]|K|bar|psi|kPa|MPa|V|mV|kV|A|mA|W|kW|MW|rpm|Hz|kHz|MHz|mm|cm|m|kg|g|lb|dB|L|mL|%))',
    ]
    specs = {}
    for pat in patterns:
        for match in re.finditer(pat, text, re.IGNORECASE):
            key = match.group(1).strip().title()
            val = match.group(2).strip()
            if len(key) < 40 and key not in specs:
                specs[key] = val
    return specs


def _compute_chunk_similarity(ca: Dict, cb: Dict) -> float:
    """Compute lexical and page-proximity similarity between two candidate chunks."""
    content_a = ca.get("content", "").lower()
    content_b = cb.get("content", "").lower()
    if not content_a or not content_b:
        return 0.0

    # Token overlap (Jaccard similarity on significant terms)
    words_a = set(re.findall(r"\b\w{3,}\b", content_a))
    words_b = set(re.findall(r"\b\w{3,}\b", content_b))
    if not words_a or not words_b:
        return 0.0

    intersection = len(words_a.intersection(words_b))
    union = len(words_a.union(words_b))
    jaccard = intersection / max(1, union)

    # Page proximity factor
    page_a = ca.get("metadata", {}).get("page", 0)
    page_b = cb.get("metadata", {}).get("page", 0)
    page_diff = abs(page_a - page_b) if isinstance(page_a, int) and isinstance(page_b, int) else 0
    page_factor = 1.0 / (1.0 + 0.1 * page_diff)

    return 0.75 * jaccard + 0.25 * page_factor


def _align_chunks(chunks_a: List[Dict], chunks_b: List[Dict]) -> List[Tuple[Dict, Dict]]:
    """Align chunks between two document versions by section, table title, or semantic bipartite matching."""
    pairs = []
    used_b = set()

    # 1. Exact match by table title or figure id
    for ca in chunks_a:
        meta_a = ca.get("metadata", {})
        ct_a = meta_a.get("chunk_type")
        tt_a = meta_a.get("table_title")
        fig_a = meta_a.get("figure_id")

        best_b = None
        for i, cb in enumerate(chunks_b):
            if i in used_b:
                continue
            meta_b = cb.get("metadata", {})
            ct_b = meta_b.get("chunk_type")

            if tt_a and ct_a == "table" and ct_b == "table" and meta_b.get("table_title") == tt_a:
                best_b = i
                break
            if fig_a and ct_a == "figure" and ct_b == "figure" and meta_b.get("figure_id") == fig_a:
                best_b = i
                break

        if best_b is not None:
            pairs.append((ca, chunks_b[best_b]))
            used_b.add(best_b)

    # 2. Match by section title
    for ca in chunks_a:
        meta_a = ca.get("metadata", {})
        sec_a = meta_a.get("section")
        if not sec_a:
            continue
        if any(ca["id"] == p[0]["id"] for p in pairs):
            continue

        best_b = None
        for i, cb in enumerate(chunks_b):
            if i in used_b:
                continue
            meta_b = cb.get("metadata", {})
            if meta_b.get("section") == sec_a:
                best_b = i
                break

        if best_b is not None:
            pairs.append((ca, chunks_b[best_b]))
            used_b.add(best_b)

    # 3. Match remaining by maximum semantic similarity (bipartite alignment)
    remaining_a = [c for c in chunks_a if not any(c["id"] == p[0]["id"] for p in pairs)]
    remaining_b = [(i, chunks_b[i]) for i in range(len(chunks_b)) if i not in used_b]

    for ca in remaining_a:
        best_sim = -1.0
        best_b_idx = None
        best_cb = None
        for orig_idx, cb in remaining_b:
            if orig_idx in used_b:
                continue
            sim = _compute_chunk_similarity(ca, cb)
            if sim > best_sim:
                best_sim = sim
                best_b_idx = orig_idx
                best_cb = cb

        if best_b_idx is not None and best_sim >= 0.15:
            pairs.append((ca, best_cb))
            used_b.add(best_b_idx)
        elif best_b_idx is not None and not pairs and len(remaining_a) == 1 and len(remaining_b) == 1:
            pairs.append((ca, best_cb))
            used_b.add(best_b_idx)

    # Fallback if both documents have chunks but zero pairs met thresholds
    if not pairs and chunks_a and chunks_b:
        pairs.append((chunks_a[0], chunks_b[0]))

    return pairs


def _strip_json_fences(content: str) -> str:
    cleaned = (content or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _parse_llm_json_response(content: str) -> List[Dict]:
    """Robustly parse JSON array from LLM output."""
    cleaned = _strip_json_fences(content)

    # Try direct parse
    try:
        data = json.loads(cleaned)
        if isinstance(data, list):
            return data
        if isinstance(data, dict):
            if "differences" in data and isinstance(data["differences"], list):
                return data["differences"]
            if "changes" in data and isinstance(data["changes"], list):
                return data["changes"]
            return [data]
    except Exception:
        pass

    # Try regex finding array
    match = re.search(r"\[\s*\{.*\}\s*\]", cleaned, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except Exception:
            pass

    return []


def _parse_llm_comparison_response(content: str) -> Tuple[List[Dict], List[Dict]]:
    """Parse `{similarities: [...], differences: [...]}` or flat list JSON from LLM output."""
    cleaned = _strip_json_fences(content)

    def _split_dict(payload: Dict) -> Tuple[List[Dict], List[Dict]]:
        sims = payload.get("similarities")
        diffs = payload.get("differences")
        if diffs is None:
            diffs = payload.get("changes")
        sim_list = [x for x in sims if isinstance(x, dict)] if isinstance(sims, list) else []
        diff_list = [x for x in diffs if isinstance(x, dict)] if isinstance(diffs, list) else []
        return sim_list, diff_list

    try:
        data = json.loads(cleaned)
        if isinstance(data, dict):
            return _split_dict(data)
        if isinstance(data, list):
            return [], [x for x in data if isinstance(x, dict)]
    except Exception:
        pass

    obj_match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if obj_match:
        try:
            data = json.loads(obj_match.group(0))
            if isinstance(data, dict):
                return _split_dict(data)
        except Exception:
            pass

    arr_match = re.search(r"\[\s*\{.*\}\s*\]", cleaned, re.DOTALL)
    if arr_match:
        try:
            data = json.loads(arr_match.group(0))
            if isinstance(data, list):
                return [], [x for x in data if isinstance(x, dict)]
        except Exception:
            pass

    return [], []


def _normalize_text(val: str) -> str:
    return re.sub(r"\s+", " ", (val or "").strip()).lower()


def _is_numeric_grounded(value: str, source_text: str) -> bool:
    """Reject LLM hallucinations whose numeric literals do not appear in the source excerpt."""
    if not value:
        return True
    nums = re.findall(r"\d+(?:\.\d+)?", value)
    if not nums:
        return True
    src = source_text or ""
    return any(num in src for num in nums)


def _normalize_pair_comparison(
    sim_raw: List[Dict],
    diff_raw: List[Dict],
    text_a: str,
    text_b: str,
    page_a_num: int | None,
    page_b_num: int | None,
) -> Tuple[List[SimilarityItem], List[ChangeItem]]:
    """Validate, ground-check, and partition extracted similarities and differences."""
    similarities: List[SimilarityItem] = []
    changes: List[ChangeItem] = []

    for it in sim_raw:
        item_name = str(it.get("item", "")).strip()
        if not item_name:
            continue
        shared = str(it.get("shared_value", "") or it.get("value", "") or "").strip() or None
        val_a = str(it.get("value_a", "") or "").strip() or None
        val_b = str(it.get("value_b", "") or "").strip() or None
        details = str(it.get("details", "") or "").strip() or None

        combined_src = f"{text_a}\n{text_b}"
        if shared and not _is_numeric_grounded(shared, combined_src):
            continue
        if (val_a and not _is_numeric_grounded(val_a, text_a)) or (
            val_b and not _is_numeric_grounded(val_b, text_b)
        ):
            continue

        cat = str(it.get("category", "topic")).lower()
        if cat not in _VALID_SIM_CATEGORIES:
            cat = "topic"

        similarities.append(
            SimilarityItem(
                category=cat,
                item=item_name,
                shared_value=shared or val_a or val_b,
                value_a=val_a,
                value_b=val_b,
                page_a=page_a_num,
                page_b=page_b_num,
                details=details,
            )
        )

    for it in diff_raw:
        item_name = str(it.get("item", "")).strip()
        if not item_name:
            continue
        old_val = str(it.get("old_value", "")).strip() if it.get("old_value") is not None else None
        new_val = str(it.get("new_value", "")).strip() if it.get("new_value") is not None else None
        details = str(it.get("details", "") or "").strip()

        if old_val and not _is_numeric_grounded(old_val, text_a):
            continue
        if new_val and not _is_numeric_grounded(new_val, text_b):
            continue

        same_values = bool(old_val and new_val and _normalize_text(old_val) == _normalize_text(new_val))
        no_change_detail = _normalize_text(details) in _NO_CHANGE_PHRASES or _normalize_text(details).startswith(
            "no change"
        )
        if same_values or no_change_detail:
            similarities.append(
                SimilarityItem(
                    category=str(it.get("category", "text")).lower()
                    if str(it.get("category", "")).lower() in _VALID_SIM_CATEGORIES
                    else "text",
                    item=item_name,
                    shared_value=old_val or new_val,
                    value_a=old_val,
                    value_b=new_val,
                    page_a=page_a_num,
                    page_b=page_b_num,
                    details=details or "Identical in both documents.",
                )
            )
            continue

        cat = str(it.get("category", "text")).lower()
        if cat not in _VALID_DIFF_CATEGORIES:
            cat = "text"
        sev = str(it.get("severity", "info")).lower()
        if sev not in _VALID_SEVERITIES:
            sev = "info"

        changes.append(
            ChangeItem(
                category=cat,
                item=item_name,
                old_value=old_val,
                new_value=new_val,
                page_old=page_a_num,
                page_new=page_b_num,
                severity=sev,
                details=details or None,
            )
        )

    return similarities, changes


def _build_compare_summary(
    doc_a_name: str,
    doc_b_name: str,
    similarities: List[SimilarityItem],
    changes: List[ChangeItem],
    aligned_count: int,
) -> str:
    parts = [
        f"Comparison between **{doc_a_name}** and **{doc_b_name}** across {aligned_count} aligned section(s) found **{len(similarities)} similarity(ies)** and **{len(changes)} difference(s)**."
    ]
    crit_count = sum(1 for c in changes if c.severity == "critical")
    val_count = sum(1 for c in changes if c.category == "value")
    warn_count = sum(1 for c in changes if c.category == "warning")
    if crit_count:
        parts.append(f"⚠️ {crit_count} critical difference(s) flagged.")
    if val_count:
        parts.append(f"🔢 {val_count} numerical value difference(s).")
    if warn_count:
        parts.append(f"🛡️ {warn_count} warning/notice difference(s).")
    return " ".join(parts)


async def compare_documents(doc_a_name: str, doc_b_name: str) -> CompareResult:
    """Compare two documents and identify both similarities and differences."""
    chunks_a = db_manager.get_document_chunks(doc_a_name)
    chunks_b = db_manager.get_document_chunks(doc_b_name)

    if not chunks_a and not chunks_b:
        return CompareResult(
            doc_a=doc_a_name,
            doc_b=doc_b_name,
            summary=f"Neither '{doc_a_name}' nor '{doc_b_name}' has indexed content in the vector database.",
            total_changes=0,
            changes=[],
            total_similarities=0,
            similarities=[],
            aligned_sections=0,
        )

    if not chunks_a:
        return CompareResult(
            doc_a=doc_a_name,
            doc_b=doc_b_name,
            summary=f"Document A '{doc_a_name}' was not found in the database. Ensure it has been uploaded and indexed.",
            total_changes=0,
            changes=[],
            total_similarities=0,
            similarities=[],
            aligned_sections=0,
        )

    if not chunks_b:
        return CompareResult(
            doc_a=doc_a_name,
            doc_b=doc_b_name,
            summary=f"Document B '{doc_b_name}' was not found in the database. Ensure it has been uploaded and indexed.",
            total_changes=0,
            changes=[],
            total_similarities=0,
            similarities=[],
            aligned_sections=0,
        )

    pairs = _align_chunks(chunks_a, chunks_b)
    llm = create_llm_instance()

    all_similarities: List[SimilarityItem] = []
    all_changes: List[ChangeItem] = []

    # Limit comparison pairs to top 8 most informative sections to maintain fast response
    selected_pairs = pairs[:8]

    for ca, cb in selected_pairs:
        text_a = ca.get("content", "")
        text_b = cb.get("content", "")
        meta_a = ca.get("metadata", {})
        meta_b = cb.get("metadata", {})

        page_a = meta_a.get("page")
        page_b = meta_b.get("page")
        page_a_num = (page_a + 1) if (isinstance(page_a, int) and page_a >= 0) else None
        page_b_num = (page_b + 1) if (isinstance(page_b, int) and page_b >= 0) else None

        # Identical chunks count as a verified similarity
        if text_a.strip() and text_a.strip() == text_b.strip():
            sec_title = meta_a.get("section") or meta_a.get("table_title") or "Identical Section"
            snippet = re.sub(r"\s+", " ", text_a.strip())[:240]
            all_similarities.append(
                SimilarityItem(
                    category="text",
                    item=str(sec_title),
                    shared_value=snippet,
                    page_a=page_a_num,
                    page_b=page_b_num,
                    details="Exact textual match across both documents.",
                )
            )
            continue

        prompt = (
            "You are a precise document comparison system.\n"
            "Compare the two document excerpts below and extract BOTH:\n"
            "1) **similarities**: shared topics, matching facts, common attributes, identical ratings, or aligned concepts present in BOTH excerpts.\n"
            "2) **differences**: concrete differences where values, dates, entities, warnings, tables, labels, or statements differ or appear in only one document.\n\n"
            "STRICT GROUNDING RULE: Only cite facts, values, names, and numbers explicitly present in the excerpts below. Never invent examples or unseen numbers. Never put identical/unchanged items into differences.\n\n"
            f"--- DOCUMENT A ({doc_a_name}) ---\n"
            f"{text_a[:2500]}\n\n"
            f"--- DOCUMENT B ({doc_b_name}) ---\n"
            f"{text_b[:2500]}\n\n"
            "Classify difference categories as one of: 'value', 'warning', 'table', 'label', 'text'.\n"
            "Assign difference severity as: 'critical' (safety/compliance/major tolerance changes), 'warning' (significant attribute or metric differences), or 'info' (other textual/metadata differences).\n"
            "Classify similarity categories as one of: 'topic', 'value', 'warning', 'table', 'label', 'text'.\n\n"
            "Return ONLY a valid JSON object matching this schema:\n"
            "{\n"
            '  "similarities": [\n'
            "    {\n"
            '      "category": "topic",\n'
            '      "item": "<shared topic or attribute name>",\n'
            '      "shared_value": "<summary of what matches in both documents>",\n'
            '      "value_a": "<short quote/value from A>",\n'
            '      "value_b": "<short quote/value from B>",\n'
            '      "details": "<why they are similar>"\n'
            "    }\n"
            "  ],\n"
            '  "differences": [\n'
            "    {\n"
            '      "category": "text",\n'
            '      "item": "<attribute or topic that differs>",\n'
            '      "old_value": "<exact value or statement in Document A, or null>",\n'
            '      "new_value": "<exact value or statement in Document B, or null>",\n'
            '      "severity": "info",\n'
            '      "details": "<clear explanation of the difference>"\n'
            "    }\n"
            "  ]\n"
            "}"
        )

        try:
            response = await llm.ainvoke(prompt)
            raw_text = response.content if hasattr(response, "content") else str(response)
            sim_raw, diff_raw = _parse_llm_comparison_response(raw_text)
            sims, diffs = _normalize_pair_comparison(
                sim_raw, diff_raw, text_a, text_b, page_a_num, page_b_num
            )
            all_similarities.extend(sims)
            all_changes.extend(diffs)
        except Exception as e:
            logger.warning(f"LLM comparison error on section pair: {e}")

    # Deterministic numerical spec check (catches both matching specs and differing specs)
    full_text_a = " ".join(c.get("content", "") for c in chunks_a[:6])
    full_text_b = " ".join(c.get("content", "") for c in chunks_b[:6])
    specs_a = _extract_numerical_specs(full_text_a)
    specs_b = _extract_numerical_specs(full_text_b)

    seen_sim_keys = {(_normalize_text(s.item), _normalize_text(s.shared_value or "")) for s in all_similarities}
    seen_diff_keys = {
        (_normalize_text(c.item), _normalize_text(c.old_value or ""), _normalize_text(c.new_value or ""))
        for c in all_changes
    }

    for key, val_a in specs_a.items():
        if key not in specs_b:
            continue
        val_b = specs_b[key]
        if _normalize_text(val_a) == _normalize_text(val_b):
            sim_key = (_normalize_text(key), _normalize_text(val_a))
            if sim_key not in seen_sim_keys:
                all_similarities.append(
                    SimilarityItem(
                        category="value",
                        item=key,
                        shared_value=val_a,
                        value_a=val_a,
                        value_b=val_b,
                        details=f"Both documents specify {key}: {val_a}.",
                    )
                )
                seen_sim_keys.add(sim_key)
        else:
            diff_key = (_normalize_text(key), _normalize_text(val_a), _normalize_text(val_b))
            if diff_key not in seen_diff_keys:
                all_changes.append(
                    ChangeItem(
                        category="value",
                        item=key,
                        old_value=val_a,
                        new_value=val_b,
                        severity="warning",
                        details=f"Numerical value differs from {val_a} to {val_b}.",
                    )
                )
                seen_diff_keys.add(diff_key)

    # Deduplicate LLM outputs while preserving order
    deduped_sims: List[SimilarityItem] = []
    seen_s = set()
    for sim in all_similarities:
        sig = (_normalize_text(sim.item), _normalize_text(sim.shared_value or ""))
        if sig not in seen_s:
            seen_s.add(sig)
            deduped_sims.append(sim)

    deduped_changes: List[ChangeItem] = []
    seen_c = set()
    for chg in all_changes:
        sig = (_normalize_text(chg.item), _normalize_text(chg.old_value or ""), _normalize_text(chg.new_value or ""))
        if sig not in seen_c:
            seen_c.add(sig)
            deduped_changes.append(chg)

    summary = _build_compare_summary(doc_a_name, doc_b_name, deduped_sims, deduped_changes, len(pairs))

    return CompareResult(
        doc_a=doc_a_name,
        doc_b=doc_b_name,
        summary=summary,
        total_changes=len(deduped_changes),
        changes=deduped_changes,
        total_similarities=len(deduped_sims),
        similarities=deduped_sims,
        aligned_sections=len(pairs),
    )
