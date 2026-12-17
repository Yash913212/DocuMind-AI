"""Check numerical claims against the excerpts actually cited by each sentence."""
import re
from backend.citations import CITATION, LOCATION, source_locations, normalize_location
from backend.quantities import HEADER, literals
from backend.measurements import measurement_candidates


def check_evidence(answer, sources, query=""):
    fields = measurement_candidates(query, sources)
    index = {s.get("id", i): s for i, s in enumerate(sources, 1)}
    text = HEADER.sub(lambda m: CITATION.search(m[0])[0], answer)
    # Attach a trailing reference on its own line to the preceding sentence.
    text = re.sub(r"([.!?])\s+(?:Source:\s*)?(\[\d+(?:\s*,\s*\d+)*\])(?=[ \t]*(?:\n|$))",
                  r" \2\1", text, flags=re.I)
    checked, missed = [], []
    for sentence in re.split(r"\n+|(?<=[.!?])\s+(?!\[)", text):
        refs = {int(n) for group in CITATION.findall(sentence) for n in re.findall(r"\d+", group)}
        if not refs:
            for location in LOCATION.findall(sentence):
                candidates = [i for i, src in index.items() if normalize_location(location) in source_locations(src)]
                if len(candidates) == 1:
                    refs.add(candidates[0])
        numbers = literals(LOCATION.sub("", sentence), query, units_only=True)
        for value in numbers:
            found = [i for i in sorted(refs) if i in index and
                     value in literals(index[i].get("text", ""), units_only=True)]
            if len(fields) == 1 and value not in literals(next(iter(fields)), units_only=True):
                found = []
            if found:
                checked.append({"value": value, "sources": found})
            else:
                missed.append(value)
    status = ("conflict" if len(fields) > 1 else "unsupported" if missed else
              "matched" if checked else "unavailable" if not sources else "references")
    return {"status": status, "matched": checked, "unsupported": missed,
            "conflicts": [{"value": v[:100], "source": i} for v, i in list(fields.items())[:8]] if len(fields) > 1 else []}
