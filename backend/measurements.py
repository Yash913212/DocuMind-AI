"""Extract unambiguous, explicitly labelled measurements from visible evidence."""
import re
import unicodedata
from backend.quantities import canonical, QUANTITY, label_key


def measurement_label(query):
    query = unicodedata.normalize("NFC", query.strip()).rstrip("? ").casefold()
    match = re.fullmatch(r"(?:for .+?,\s*)?(?:what is|what's) (?:the )?(.+)", query)
    if not match:
        match = re.fullmatch(r"(.+?)\s+(?:ఎంత|ఎన్ని)", query)
    return match[1].strip() if match else ""


def measurement_candidates(query, sources):
    """Track all matching field rows, including ranges and qualified values."""
    label = measurement_label(query)
    if not label:
        return {}
    # Respect a document qualifier only when it is present as a heading.
    # Never use a similarly labelled row from another revision.
    prefix = re.fullmatch(r"for (.+?),\s*(?:what is|what's) .+", label_key(query))
    suffix = re.fullmatch(r"(.+?) (?:of|for) (.+)", label)
    matches = {}
    for source in sources:
        text = canonical(source.get("text") or "")
        heading = label_key(text.split("\n", 1)[0].replace(",", " ")).rstrip(".")
        def scoped(qualifier):
            qualifier = label_key(qualifier.replace(",", " "))
            return heading == qualifier or heading.startswith(qualifier + " revision ")
        if prefix and not scoped(prefix[1]):
            continue
        field = suffix[1] if suffix and scoped(suffix[2]) else label
        for line in re.split(r"[\r\n]+|(?<=\.)\s+", text):
            line = line.strip(" \t•").removesuffix(".")
            pair = re.fullmatch(r"(?:the )?(.+?)(?:\s+is\s+|\s*[:=|]\s*|\s+)([+±.\d-].*)", line, re.I)
            if not pair:
                continue
            name, value = pair.groups()
            name = label_key(name)
            if name != field:
                ending = "లో " + name
                if not field.endswith(ending) or field[:-len(ending)] not in text.splitlines():
                    continue
            matches.setdefault(value, source["id"])
    return matches


def extract_measurement(query, sources):
    matches = measurement_candidates(query, sources)
    if len(matches) == 1:
        value, number = next(iter(matches.items()))
        quantity = QUANTITY.fullmatch(value)
        if quantity and quantity["unit"]:
            return f"{value} [{number}]"
    return None
