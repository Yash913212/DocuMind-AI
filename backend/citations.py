"""Match generated citations to exact retrieved evidence locations."""
import re

LOCATION = re.compile(
    r"\b(?:page\s+\d+|passage\s+\d+|data row\s+\d+|slide\s+\d+|paragraph\s+\d+|"
    r"table\s+\d+(?:\.\d+)*|sheet\s+[^\n,]+,\s*rows\s+\d+\s*[-–]\s*\d+)\b",
    re.IGNORECASE,
)
CITATION = re.compile(r"\[\d+(?:\s*,\s*\d+)*\]")


def normalize_location(value):
    return re.sub(r"\s+", " ", str(value).replace("–", "-")).strip().casefold()


def source_locations(source):
    text = " ".join(str(source.get(key) or "") for key in ("page", "source_anchor", "table_title"))
    locations = {normalize_location(match.group()) for match in LOCATION.finditer(text)}
    if source.get("page_number"):
        locations.add(f"page {source['page_number']}")
    return locations


def verify_answer_citations(answer, sources):
    """Return unsupported references, including a location paired with the wrong file."""
    available = set().union(*(source_locations(source) for source in sources))
    unsupported = []
    for match in LOCATION.finditer(answer):
        location = normalize_location(match.group())
        candidates = sources
        filename = re.match(r"\s*\(([^()]+)\)", answer[match.end():])
        if filename:
            named = filename.group(1).casefold()
            candidates = [s for s in sources if str(s.get("document", "")).casefold() == named]
        if location not in available or not any(location in source_locations(s) for s in candidates):
            unsupported.append(match.group())
    return unsupported


def citation_issues(answer, sources):
    issues = verify_answer_citations(answer, sources)
    cited = [int(value) for group in CITATION.findall(answer) for value in re.findall(r"\d+", group)]
    valid_ids = {source.get("id", index + 1) for index, source in enumerate(sources)}
    issues.extend(f"[{value}]" for value in cited if value not in valid_ids)
    if sources and not cited and not LOCATION.search(answer):
        issues.append("Missing source citation")
    if any("text" in source for source in sources):
        from backend.evidence import check_evidence
        issues.extend("Unsupported measurement: " + value for value in check_evidence(answer, sources)["unsupported"])
    return issues


async def clean_answer_stream(stream, sources):
    """Collapse echoed source headers to [n] without hiding unrecognized claims.

    Only buffer lines beginning with a possible citation. Never infer a missing
    reference, discard a normal answer line or repair an invalid source ID.
    """
    from backend.quantities import HEADER

    lookup = {str(s["id"]): s for s in sources if "id" in s}
    pending = ""
    at_start = True
    echo = None

    def clean(line):
        nonlocal echo
        stripped = line.strip()
        if echo and stripped and stripped == echo:
            echo = None
            return ""
        echo = None
        match = re.fullmatch(r"(?:Source:\s*)?\[(\d+)\]\s+(.+)", stripped, re.I)
        if match and (source := lookup.get(match[1])):
            filename = source.get("document")
            if filename and (match[2] == filename or
                             (HEADER.fullmatch(stripped) and stripped.endswith(f"({filename})")
                              and not verify_answer_citations(stripped, [source]))):
                text = (source.get("text") or "").strip()
                echo = text.splitlines()[0].strip() if text else None
                return f"[{match[1]}]" + ("\n" if line.endswith("\n") else "")
        return line

    async for chunk in stream:
        for part in chunk.splitlines(keepends=True):
            if at_start and (echo or pending or part.lstrip().startswith(("[", "S")) or part.isspace()):
                pending += part
                if part.endswith("\n") or len(pending) > 500:
                    yield clean(pending)
                    pending = ""
            else:
                yield part
            at_start = part.endswith("\n") or bool(pending)
    if pending:
        yield clean(pending)
