"""Extract unambiguous, explicitly labelled measurements from visible evidence."""
import re
import unicodedata


def measurement_label(query):
    query = unicodedata.normalize("NFC", query.strip()).rstrip("? ").casefold()
    match = re.fullmatch(r"(?:what is|what's) (?:the )?(.+)", query)
    if not match:
        match = re.fullmatch(r"(.+?)\s+(?:ఎంత|ఎన్ని)", query)
    return match[1].strip() if match else ""


def extract_measurement(query, sources):
    """Keep the original number and unit. Defer ambiguous cases to reasoning."""
    label = measurement_label(query)
    if not label:
        return None
    matches = {}
    for source in sources:
        text = unicodedata.normalize("NFC", source["text"])
        for line in re.split(r"[\r\n]+|(?<=\.)\s+", text):
            line = line.strip(" \t•").removesuffix(".")
            pair = re.fullmatch(
                r"(?:the )?(.+?)(?:\s+is\s+|\s*[:=]\s*|\s+)"
                r"([-+]?\d+(?:[.,]\d+)?\s*(?:[a-z°%µΩ/]+(?:\s+[AD]C)?|[\u0c00-\u0c7f]+))",
                line, re.I)
            if not pair:
                continue
            name, value = pair.groups()
            name = name.casefold()
            # A Telugu location ending in లో can qualify a field under a heading.
            # Require the complete heading to be present in this same excerpt.
            if name != label:
                suffix = "లో " + name
                if not label.endswith(suffix) or label[:-len(suffix)] not in text.splitlines():
                    continue
            matches.setdefault(value, source["id"])
    if len(matches) == 1:
        value, number = next(iter(matches.items()))
        return f"{value} [{number}]"
    return None
