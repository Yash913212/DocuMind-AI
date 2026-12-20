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


def extract_direct_field(query, sources):
    """Answer short field lookups only when both wording and source scope agree."""
    question = label_key(query).rstrip("? ")
    # Normalize common question forms to the same label used by a data sheet.
    rules = [
        (r"(?:which|what) (.+?) is (?:the )?(.+?) made of", r"\2 \1"),
        (r"(?:which|what) (.+?) is used for (?:the )?(.+)", r"\2 \1"),
        (r"(?:which|what) (.+?) (?:indicates|handles) (?:the )?(.+)", r"\2 \1"),
        (r"(?:which|what) is (?:the )?(.+)", r"\1"),
    ]
    label = ""
    for pattern, template in rules:
        match = re.fullmatch(pattern, question)
        if match:
            label = match.expand(template)
            break
    usage = re.fullmatch(r"(?:which|what) (.+?) does (?:the )?(.+?) use", question)
    duration = re.fullmatch(r"how long (must|should) (.+?) be (.+)", question)
    if not (usage or duration or label):
        return None

    found = {}
    for source in sources:
        lines = canonical(source.get("text") or "").splitlines()
        field = label
        if usage:
            title = label_key(lines[0].split(",")[0]) if lines else ""
            filename = label_key(source.get("document", "").rsplit(".", 1)[0].replace("-", " ").replace("_", " "))
            if usage[2] != title and not (filename == usage[2] or filename.endswith(" " + usage[2])):
                continue
            field = usage[1]
        for line in lines:
            line = line.strip().removesuffix(".")
            if duration:
                prefix = f"{duration[2]} {duration[1]} be {duration[3]} for "
                if not label_key(line).startswith(prefix):
                    continue
                value = " ".join(line.split()[len(prefix.split()):])
            else:
                match = re.fullmatch(r"(?:the )?(.+?)(?:\s+is\s+|\s*[:=]\s*)(.+)", line, re.I)
                if not match:
                    continue
                name, value = match.groups()
                if label_key(name) != field and not (usage and label_key(name) == field + " type"):
                    continue
            # Reject ranges, compound answers and qualified values. Keep the
            # original symbols/case, including mW vs MW.
            quantity = QUANTITY.fullmatch(value)
            if not (quantity and quantity["unit"]) and (
                    duration or not re.fullmatch(r"[^\W\d_][\w-]{0,38}", value)):
                return None
            found.setdefault(value, source["id"])
    if len(found) == 1:
        value, ref = next(iter(found.items()))
        return f"{value} [{ref}]"
    return None

def count_change(query, sources):
    """Subtract comparable, explicitly labelled whole counts in one document."""
    question = re.fullmatch(
        r"how many (more|fewer) ([a-z][\w -]{0,38}?) (?:can|does|did) (?:the )?"
        r"(current|new|latest) ([\w-]+) (support|include|contain|handle|allow|process)"
        r" (?:compared (?:with|to)|than) (?:the )?(previous|old|prior) \4\??",
        " ".join(query.split()), re.I)
    if not question:
        return None
    _, noun, current, item, verb, previous = (s.casefold() for s in question.groups())
    pattern = re.compile(
        rf"(?:the )?({current}|{previous}) {re.escape(item)} {verb}(?:s|ed|d|es)? "
        rf"(\d{{1,12}}) {re.escape(noun)}[.!]?", re.I)
    values = {current: {}, previous: {}}
    documents = set()
    for source in sources:
        for sentence in re.split(r"(?<=[.!?])\s+|[\r\n]+", source.get("text") or ""):
            match = pattern.fullmatch(" ".join(sentence.split()))
            if match:
                documents.add(source.get("document"))
                values[match[1].casefold()][int(match[2])] = source["id"]
    if len(documents) != 1 or any(len(group) != 1 for group in values.values()):
        return None
    (new, new_ref), = values[current].items()
    (old, old_ref), = values[previous].items()
    difference = new - old
    change = (f"{abs(difference)} {'more' if difference > 0 else 'fewer'} {noun}"
              if difference else f"No change in {noun}")
    return f"{change}. {current.capitalize()} {item} {new} [{new_ref}], {previous} {item} {old} [{old_ref}]."
