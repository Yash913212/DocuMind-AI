"""
Interactive Engineering Knowledge Graph Engine.

Extracts components, specifications, safety warnings, procedures, figures,
and source pages from technical documentation, establishing explicit semantic
relationships:
- COMPONENT → HAS_SPEC → Specification (e.g., Motor → 400V AC / 90°C)
- COMPONENT → SHOWN_IN → Figure / Wiring Diagram
- COMPONENT → HAS_WARNING → Safety Warning
- COMPONENT → MAINTENANCE → Maintenance Procedure
- COMPONENT → CO_OCCURS → Component in the same passage
- DOCUMENT → CONTAINS → Page or sheet → CONTAINS → Source item
"""

from collections import defaultdict
import json
import asyncio

import logging
import ntpath
import re
from typing import Any, Dict, List, Optional

from backend.config import get_privacy_mode
from backend.privacy_manager import is_document_allowed_in_current_mode
from backend.database import db_manager
from backend.document_map import belongs_to, passage_graph
from backend.llm import create_llm_instance

logger = logging.getLogger(__name__)
_ENRICHMENT_TIMEOUT_SECONDS = 10

# In-memory graph cache: { document_name_or_global: graph_data }
_GRAPH_CACHE: Dict[tuple, Dict] = {}
_MAP_READS: Dict[tuple, asyncio.Task] = {}


def clear_knowledge_graph_cache():
    """Clear cached graphs on document modification."""
    global _GRAPH_CACHE, _MAP_READS
    _GRAPH_CACHE = {}
    # Old readers can finish, but a replaced file must start a new read.
    _MAP_READS = {}


async def read_map_chunks(name: str) -> List[Dict]:
    """Share only concurrent screened reads for the graph and passage pane."""
    reads = _MAP_READS
    key = (asyncio.get_running_loop(), get_privacy_mode(), name)
    task = reads.get(key)
    if task is None:
        async def load():
            try:
                rows = await asyncio.to_thread(db_manager.get_document_chunks, name)
                return [row for row in rows if belongs_to(name, row.get("metadata") or {})]
            finally:
                reads.pop(key, None)

        task = asyncio.create_task(load())
        reads[key] = task
        # A disconnected last reader may leave nobody to observe a store failure.
        task.add_done_callback(lambda done: None if done.cancelled() else done.exception())
    return await asyncio.shield(task)


def _extract_entities_heuristically(chunks: List[Dict]) -> Dict[str, Any]:
    """Keep identically named components in different source files separate."""
    sources = defaultdict(list)
    for chunk in chunks:
        meta = chunk.get("metadata") or {}
        name = ntpath.basename(meta.get("source") or meta.get("document_name") or "")
        sources[name].append(chunk)

    graph = {"nodes": [], "edges": []}
    for number, (name, rows) in enumerate(sorted(sources.items())):
        part = _extract_source(rows)
        if not part["nodes"] and len(sources) > 1 and name:
            part = passage_graph(name, rows)
        prefix = f"file-{number}:"
        for node in part["nodes"]:
            graph["nodes"].append({**node, "id": prefix + node["id"]})
        for edge in part["edges"]:
            graph["edges"].append({**edge, "source": prefix + edge["source"],
                                   "target": prefix + edge["target"]})
    return graph


def _source_order(chunk):
    meta = chunk.get("metadata") or {}
    return tuple(value if isinstance(value, int) else -1
                 for value in (meta.get("page"), meta.get("row_start"), meta.get("chunk_index")))


# Preserve the field name, never use arbitrary cell values as graph hubs.
_FIELD = re.compile(r"(?:^|[,|\n])\s*([^\W\d_][^=,|\n:]{1,44}?)\s*=\s*(?=[^|\s,])", re.M)
_CELL = re.compile(r"(?:^|\|)\s*([A-Z]{1,3})(\d+)=([^|\n]+)", re.M)
# Only assert precise relationships for explicit, affirmative statements.
_PREDICATES = {
    "DEPENDS_ON": ("Depends on", ("depends on", "requires", "relies on", "needs")),
    "DEFINED_AS": ("Defined as", ("is defined as", "means", "stands for", "refers to", "is a", "is an")),
    "CAUSES": ("Causes", ("causes", "leads to", "results in", "triggers")),
    "PRECEDES": ("Precedes", ("precedes", "is followed by", "occurs before", "comes before")),
    "USES": ("Uses", ("uses", "utilizes")),
    "INCLUDES": ("Includes", ("includes", "contains", "consists of")),
    "RELATED_TO": ("Related to", ("is related to", "is associated with")),
}
_VERBS = {word: key for key, (_, terms) in _PREDICATES.items() for word in terms}
_VERB_STARTS = {word.split()[0] for word in _VERBS}
_FACT = re.compile(
    r"(?:^|(?<=[.!?;]))[ \t•-]*(?:\d+[.)]\s*)?([\w][\w /()-]{0,56}?)\s+("
    + "|".join(map(re.escape, _VERBS)) + r")\s+([^.!?;\n]{2,100})(?=[.!;\n](?:\s|$)|$)", re.I | re.M)
_UNCERTAIN = re.compile(
    r"\b(?:never|not|neither|no|without|possibly|sometimes|may|might|could|can|if|unless|when|whether|"
    r"does|do|why|how|what|this|it|they|which|these|that|each|there)\b", re.I)
_STEP = re.compile(r"^\s*step\s+(\d{1,3})\s*[:.)-]\s*(.{2,90})$", re.I | re.M)
_WORD = re.compile(r"\b[a-zA-Z]{5,28}\b")
_STOP = set("""about after again against along among around already before being below between cause causes
change chapter current depends definition different document during every example figure first following
found given having hence however important include includes larger large learn means might never
notes often other paper previous process project rather related release requires result second section
should shows since source steps supports table their these there through those under using where which while
would without within works based called method modelled number values various value common""".split())


def _shared_topics(rows):
    """Relate recurring terms only as co-mentions. Never infer direction from proximity."""
    contexts = {}
    counts = defaultdict(set)
    for index, row in enumerate(rows[:1500]):
        if (row.get("metadata") or {}).get("chunk_type", "text") != "text":
            continue
        for sentence in re.split(r"[.!?;\n]+", row.get("content", "")):
            snippet = sentence.strip()
            if not 12 <= len(snippet) <= 200 or _FACT.search(snippet):
                continue
            words = {w.casefold() for w in _WORD.findall(snippet)} - _STOP
            if len(words) < 2 or len(words) > 20:
                continue
            contexts.setdefault(snippet, (index, words))
            for word in words:
                counts[word].add(index)
    pairs = defaultdict(list)
    for snippet, (index, words) in contexts.items():
        recurring = sorted(w for w in words if len(counts[w]) >= 2)
        if not 2 <= len(recurring) <= 8:
            continue
        for i, left in enumerate(recurring):
            for right in recurring[i+1:]:
                pairs[left, right].append((index, snippet))
    result = defaultdict(list)
    for pair, excerpts in sorted(pairs.items(), key=lambda entry: -len(entry[1])):
        if len({i for i, _ in excerpts}) < 2:
            continue
        index, snippet = min(excerpts, key=lambda item: len(item[1]))
        result[index].append((*pair, snippet))
        if sum(map(len, result.values())) >= 24:
            break
    return result


def _table_fields(rows):
    """Read repeated labelled columns or the header row of coordinate-based XLSX."""
    headers = {}
    occurrences = defaultdict(set)
    for index, row in enumerate(rows):
        meta = row.get("metadata") or {}
        if meta.get("chunk_type") != "table":
            continue
        text = row.get("content", "")
        sheet = meta.get("sheet_name") or meta.get("page")
        names = set()
        for col, number, value in _CELL.findall(text):
            key = (sheet, col)
            if number == "1" and value.strip() and len(value.strip()) <= 45:
                headers[key] = value.strip()
            elif key in headers:
                names.add(headers[key])
        for match in _FIELD.finditer(text):
            name = " ".join(match[1].split())
            if not re.fullmatch(r"[A-Z]{1,3}\d+", name) and len(name.split()) <= 6:
                names.add(name)
        for name in sorted(names)[:16]:
            if any(ch.isalpha() for ch in name):
                occurrences[(sheet, name)].add(index)
    result = defaultdict(list)
    for (sheet, name), indices in occurrences.items():
        if len(indices) >= 2:
            for index in indices:
                result[index].append((name, len(indices)))
    return result


def _extract_source(chunks):
    nodes = []
    edges = []
    seen_node_ids = set()
    seen_edges = set()
    table_counts = defaultdict(int)
    previous_table = {}

    def add_node(nid: str, label: str, ntype: str, page: Optional[int], doc: str, details: str):
        if nid not in seen_node_ids:
            seen_node_ids.add(nid)
            nodes.append({
                "id": nid,
                "label": label,
                "type": ntype,
                "page": page,
                "document": doc,
                "details": details,
            })

    def add_edge(src: str, tgt: str, rel: str, label: str, evidence=None):
        key = (src, tgt, rel)
        if src != tgt and key not in seen_edges and src in seen_node_ids and tgt in seen_node_ids:
            seen_edges.add(key)
            edges.append({
                "source": src,
                "target": tgt,
                "relationship": rel,
                "label": label,
                **({"evidence": evidence} if evidence else {}),
            })

    # Regex patterns
    comp_pat = re.compile(
        r'\b(?:(?:Primary|Secondary|Auxiliary|Drive|Hydraulic|Relief|Centrifugal|Induction|Variable\s+Displacement)?\s*'
        r'(?:Motor|Pump|Valve|Sensor|Relay|Inverter|Controller|Actuator|Switch|Transmitter|Filter|Fan|Heater|Cylinder|Turbine|Generator|Compressor|Transformer|Condenser|Exchanger|Breaker)\s+[A-Za-z0-9\-\.]+'
        r'|[A-Z]{1,3}-\d{2,4}[A-Z]?)\b',
        re.IGNORECASE
    )
    standards_pat = re.compile(
        r'\b(ASME(?:\s+[A-Za-z0-9\s]+)?|ASTM\s+[A-Z0-9]+|ISO\s+\d+|IEC\s+\d+|API\s+\d+|IEEE\s+\d+|SOP-\d+)\b',
        re.IGNORECASE
    )
    spec_pat = re.compile(
        r'(\b[A-Za-z\s]{3,20}?)\s*(?:is|=|:)?\s*([+-]?\d+(?:\.\d+)?\s*(?:°[CF]|bar|psi|kPa|MPa|V|mV|kV|A|mA|kW|W|MW|rpm|Hz|mm|kg|%))',
        re.IGNORECASE
    )
    warn_pat = re.compile(
        r'(?:WARNING|CAUTION|DANGER|SAFETY NOTE)[:\s]+([^\.\n]+(?:\.[^\.\n]+)?)',
        re.IGNORECASE
    )
    proc_pat = re.compile(
        r'(?:Procedure|Step|Maintenance|SOP)[:\s]+([^\.\n]+)',
        re.IGNORECASE
    )

    rows = sorted(chunks, key=_source_order)
    fields = _table_fields(rows)
    topics = _shared_topics(rows)
    for row_index, chunk in enumerate(rows):
        content = chunk.get("content", "")
        meta = chunk.get("metadata", {})
        doc = ntpath.basename(meta.get("source") or meta.get("document_name") or "")
        page_raw = meta.get("page")
        page = page_raw + 1 if isinstance(page_raw, int) and page_raw >= 0 else None
        first_new = len(nodes)
        ct = meta.get("chunk_type", "text")

        current_comps = []
        mentions = []

        def owner(position):
            # Avoid assigning every rating to every device in a paragraph.
            for start, component in reversed(mentions):
                if start <= position:
                    return [component]
            return current_comps if len(current_comps) == 1 else []

        # Only turn explicit short statements into directed concept links.
        if ct == "text":
            for match in _FACT.finditer(content):
                subject, predicate, obj = (" ".join(part.split()) for part in match.groups())
                if len(subject.split()) > 6 or _UNCERTAIN.search(subject) or re.search(
                        r"\b(?:unless|if|except|instead of|not|never)\b", obj, re.I):
                    continue
                # Avoid turning garbled OCR fragments into asserted definitions.
                if re.search(r"\b(?:[a-z]\s+){2,}[a-z]\b", obj):
                    continue
                relation = _VERBS[predicate.casefold()]
                definition = relation == "DEFINED_AS"
                left = "concept-" + subject.casefold()
                right = ("definition-" if definition else "concept-") + obj.casefold()
                if left == right:
                    continue
                evidence = match[0].strip()
                add_node(left, subject, "concept", page, doc, evidence)
                add_node(right, obj, "definition" if definition else "concept", page, doc, evidence)
                add_edge(left, right, relation, _PREDICATES[relation][0], evidence)

            for word, other, snippet in topics[row_index]:
                for term in (word, other):
                    add_node("concept-" + term, term, "concept", page, doc, snippet)
                add_edge("concept-" + word, "concept-" + other, "CO_OCCURS",
                         "Mentioned together", snippet)

            previous_step = None
            for step in _STEP.finditer(content):
                number = int(step[1])
                label = step[0].strip()
                step_id = f"step-{row_index}-{step.start()}"
                add_node(step_id, label, "procedure", page, doc, label)
                if previous_step and number == previous_step[0] + 1:
                    add_edge(previous_step[1], step_id, "PRECEDES", "Precedes",
                             previous_step[2] + "\n" + label)
                previous_step = (number, step_id, label)

        # Find components
        for m in comp_pat.finditer(content):
            comp_name = m.group(0).strip()
            first_word, _, second_word = comp_name.partition(" ")
            if second_word.lower() in _VERB_STARTS or second_word.lower() in {
                "depends", "requires", "means", "stands", "pressure", "voltage", "inspection", "speed",
                "between", "out", "the", "to", "and", "of", "for", "in", "on", "by", "from",
                "with", "is", "are", "can", "will", "a", "an", "through", "into", "over", "under", "all", "its", "modes"
            }:
                continue
            cid = f"comp-{re.sub(r'[^a-zA-Z0-9]', '-', comp_name.lower())}"
            add_node(cid, comp_name, "component", page, doc, f"Technical component referenced on page {page}" if page else "Technical component in this source")
            mentions.append((m.start(), cid))
            if cid not in current_comps:
                current_comps.append(cid)

        # Co-occurrence connection between components in the same chunk
        if len(current_comps) >= 2:
            for idx_c in range(len(current_comps) - 1):
                add_edge(current_comps[idx_c], current_comps[idx_c + 1], "CO_OCCURS", "Mentioned together")

        # Find engineering standards
        for m in standards_pat.finditer(content):
            std_name = m.group(0).strip()
            sid = f"std-{re.sub(r'[^a-zA-Z0-9]', '-', std_name.lower())}"
            add_node(sid, std_name, "standard", page, doc, f"Regulatory engineering standard: {std_name}")
            for cid in owner(m.start()):
                add_edge(cid, sid, "GOVERNED_BY", "Compliance Standard")

        # Table sections link only within the same document and sheet/page.
        if ct == "table":
            section = (meta.get("sheet_name"), page)
            table_counts[section] += 1
            ordinal = table_counts[section]
            title = meta.get("table_title") or "Table"
            if meta.get("row_start") and meta.get("row_end"):
                label = f"Rows {meta['row_start']}–{meta['row_end']}"
            else:
                label = f"{ordinal} · {title}"
            tid = f"table-{len(nodes)}"
            add_node(tid, label, "table", page, doc, content[:300])
            for name, count in fields[row_index][:6]:
                field = f"field-{section!r}-{name}"
                add_node(field, name, "field", page, doc, f"Column shared by {count} table sections here.")
                add_edge(tid, field, "HAS_FIELD", "Has column", name)
            order = _source_order(chunk)
            previous = previous_table.get(section)
            if previous and previous[0] < order:
                add_edge(previous[1], tid, "NEXT_TABLE", "Next table in source order")
            previous_table[section] = (order, tid)
            for cid in current_comps:
                add_edge(cid, tid, "SHOWN_IN", "Referenced in table")

        # If figure chunk
        if ct == "figure":
            fig_id = meta.get("figure_id") or (f"Figure (Page {page})" if page else "Figure")
            fid = f"fig-{page}-{len(nodes)}"
            add_node(fid, fig_id, "figure", page, doc, content[:200])
            for cid in current_comps:
                add_edge(cid, fid, "SHOWN_IN", "Diagram Schematic")

        # Find specifications
        for m in spec_pat.finditer(content):
            spec_name = m.group(1).strip().title()
            spec_val = m.group(2).strip()
            if len(spec_name) < 25:
                sid = f"spec-{spec_name.casefold()}-{spec_val.casefold()}"
                add_node(sid, f"{spec_name}: {spec_val}", "specification", page, doc, f"Measurement spec: {spec_val}")
                for cid in owner(m.start(2)):
                    add_edge(cid, sid, "HAS_SPEC", "Rated value", m[0].strip())

        # Find warnings
        for m in warn_pat.finditer(content):
            warn_text = m.group(1).strip()
            wid = f"warn-{page}-{len(nodes)}"
            label = "CAUTION: " + (warn_text[:35] + "..." if len(warn_text) > 35 else warn_text)
            add_node(wid, label, "warning", page, doc, warn_text)
            for cid in owner(m.start()):
                add_edge(cid, wid, "HAS_WARNING", "Safety Alert")

        # Find procedures
        for m in proc_pat.finditer(content):
            if re.match(r"step\s+\d+\s*[:.)-]", m[0], re.I):
                continue
            proc_text = m.group(1).strip()
            pid = f"proc-{page}-{len(nodes)}"
            label = "SOP: " + (proc_text[:30] + "..." if len(proc_text) > 30 else proc_text)
            add_node(pid, label, "procedure", page, doc, proc_text)
            for cid in owner(m.start()):
                add_edge(cid, pid, "MAINTENANCE", "Procedure")

        # These edges express provenance, never an inferred technical dependency.
        new_nodes = nodes[first_new:]
        if not new_nodes or not doc:
            continue
        add_node("document", doc, "Document", None, doc, "Indexed source document")
        parent = "document"
        location = doc
        sheet = meta.get("sheet_name")
        if sheet or page:
            is_sheet = bool(sheet) or doc.lower().endswith(".xlsx")
            location = f"Sheet {sheet or page}" if is_sheet else f"Page {page}"
            parent = f"location-{location}"
            add_node(parent, location, "Sheet" if is_sheet else "Page", page, doc, f"{location} · {doc}")
            add_edge("document", parent, "CONTAINS", "Contains sheet" if is_sheet else "Contains page")
        for node in new_nodes:
            node["source_anchor"] = meta.get("source_anchor") or location
            add_edge(parent, node["id"], "CONTAINS", "Contains")

    return {"nodes": nodes, "edges": edges}


async def generate_knowledge_graph(document_name: Optional[str] = None) -> Dict[str, Any]:
    """
    Generate or retrieve knowledge graph for a specific document or entire library.
    Caches graph for low-latency visual interaction.
    """
    if document_name and not is_document_allowed_in_current_mode(document_name):
        return {"nodes": [], "edges": []}
    cache = _GRAPH_CACHE
    cache_key = (get_privacy_mode(), document_name)
    if cache_key in cache:
        return cache[cache_key]

    # The database screens single files and filters entire restricted files from maps.
    restricted = False
    if document_name:
        chunks = await read_map_chunks(document_name)
    else:
        # Get all chunks across all documents
        chunks_dict = await asyncio.to_thread(db_manager.get_all_with_embeddings, include_embeddings=False)
        restricted = chunks_dict.get("restricted", False)
        metadatas = chunks_dict.get("metadatas", [])
        documents = chunks_dict.get("documents", [])
        ids = chunks_dict.get("ids", [])
        chunks = [
            {"id": ids[i], "content": documents[i], "metadata": metadatas[i]}
            for i in range(len(ids))
        ]

    # No indexed content — return an empty graph instead of placeholder data.
    if not chunks:
        return {"nodes": [], "edges": [], "restricted": restricted}

    # Step 1: Heuristic extraction
    graph = await asyncio.to_thread(_extract_entities_heuristically, chunks)

    # If heuristic found too few nodes (< 5), enrich with LLM extraction on first chunks
    source_names = {ntpath.basename(meta.get("source") or meta.get("document_name") or "")
                    for row in chunks if (meta := row.get("metadata"))}
    technical_nodes = sum(node["type"] not in ("Document", "Sheet", "Page") for node in graph["nodes"])
    if technical_nodes < 6 and chunks and len(source_names) <= 1 and not any(
            edge["relationship"] in _PREDICATES for edge in graph["edges"]):
        try:
            llm = create_llm_instance()
            sample_text = "\n\n".join(c.get("content", "")[:1000] for c in chunks[:4])
            prompt = (
                "You are an engineering knowledge graph builder. Analyze this technical manual content:\n\n"
                f"{sample_text}\n\n"
                "Extract:\n"
                "1. Components (motors, valves, sensors, pumps, controllers, etc.)\n"
                "2. Specifications (voltage, temperature, pressure, flow rate, tolerances)\n"
                "3. Safety warnings or cautions\n"
                "4. Figures, schematics, or wiring diagrams\n"
                "5. Maintenance or operation procedures\n\n"
                "Return a strict JSON object:\n"
                "{\n"
                '  "nodes": [\n'
                '    {"id": "comp-1", "label": "Drive Motor M1", "type": "component", "details": "Description", "page": 1},\n'
                '    {"id": "spec-1", "label": "400V AC", "type": "specification", "details": "Rated voltage", "page": 1}\n'
                "  ],\n"
                '  "edges": [\n'
                '    {"source": "comp-1", "target": "spec-1", "relationship": "HAS_SPEC", "label": "Rated Voltage"}\n'
                "  ]\n"
                "}\n"
                "Only valid JSON."
            )
            res = await asyncio.wait_for(llm.ainvoke(prompt), timeout=_ENRICHMENT_TIMEOUT_SECONDS)
            raw = res.content if hasattr(res, "content") else str(res)
            raw = raw.strip()
            if raw.startswith("```"):
                raw = re.sub(r"^```(?:json)?\s*", "", raw)
                raw = re.sub(r"\s*```$", "", raw)
            match = re.search(r"\{.*\}", raw, re.DOTALL)
            if match:
                llm_graph = json.loads(match.group(0))
                if isinstance(llm_graph, dict) and "nodes" in llm_graph:
                    # Merge nodes and edges
                    existing_ids = {n["id"] for n in graph["nodes"]}
                    for n in llm_graph.get("nodes", []):
                        if (isinstance(n, dict) and isinstance(n.get("id"), str) and n["id"] not in existing_ids
                                and isinstance(n.get("label"), str) and n["label"].strip()
                                and n["label"].casefold() in sample_text.casefold()
                                and n.get("type") in {"component", "specification", "warning", "figure", "procedure"}):
                            n = {key: n[key] for key in ("id", "label", "type")}
                            n["document"] = document_name or next(iter(source_names), "")
                            n["details"] = next((line[:300] for line in sample_text.splitlines()
                                                if n["label"].casefold() in line.casefold()), n["label"])
                            existing_ids.add(n["id"])
                            graph["nodes"].append(n)
                    # A generated link is not proof of a dependency. Only surface
                    # co-mentions verified against a single line of the source.
                    by_id = {n["id"]: n["label"].casefold() for n in graph["nodes"]}
                    seen = {frozenset((e["source"], e["target"])) for e in graph["edges"]}
                    for e in llm_graph.get("edges", []):
                        src, dst = e.get("source"), e.get("target")
                        pair = frozenset((src, dst))
                        if src == dst or pair in seen or not pair.issubset(existing_ids):
                            continue
                        if any(by_id[src] in line and by_id[dst] in line for line in sample_text.casefold().splitlines()):
                            graph["edges"].append({"source": src, "target": dst, "relationship": "CO_OCCURS",
                                                   "label": "Mentioned together"})
                            seen.add(pair)
        except Exception as e:
            logger.warning(f"LLM graph extraction fallback error: {e}")

    if document_name and not graph.get("nodes"):
        graph = await asyncio.to_thread(passage_graph, document_name, chunks)

    if document_name:
        # Generated entities must inherit the actual source, even if the
        # extractor omits it or supplies a different filename.
        for node in graph["nodes"]:
            node["document"] = document_name
    graph["structure_count"] = sum(edge.get("relationship") in ("CONTAINS", "NEXT_TABLE")
                                   for edge in graph["edges"])
    graph["restricted"] = restricted
    cache[cache_key] = graph
    return graph
