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
