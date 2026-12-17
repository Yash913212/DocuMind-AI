"""Conservative literal quantity recognition, with case-sensitive engineering symbols."""
import re
import unicodedata

NUMBER = r"(?:[+±-][ \t]*)?(?:\d+(?:[.,]\d+)?|\.\d+)(?:[eE][+-]?\d+)?"
# Match whole units. In particular m and M must never be folded into one prefix.
UNIT = (
    r"(?:°\s*[CFK]|[fpnuµμmcdkMGT]?(?:Wh|W|Hz|Pa|V(?:\s*(?:AC|DC))?|A[h]?|F|Ω|J|N|H|m[²³]?|s|g|L|B|bit|K|C)"
    r"|bar|psi|rpm|dB|kWh|%|ppm|lux|ft|inches|inch|lb|oz|[hSl]|min|rad|deg"
    r"|(?:days?|hours?|seconds?|minutes?|months?|years?|weeks?|volts?|watts?|liters?|litres?|degrees?)"
    r"|బార్|వోల్టులు|లీటర్లు|డిగ్రీలు|రోజులు|గంటలు|నిమిషాలు|సెకన్లు|మీటర్లు|వాట్లు|కిలోలు)"
)
SYMBOL = rf"{UNIT}(?:/(?:{UNIT}))?(?![\w\u0c00-\u0c7f])"
QUANTITY = re.compile(rf"(?<!\d)(?P<number>{NUMBER})(?:[ \t]*(?P<unit>{SYMBOL}))?")
HEADER = re.compile(r"(?im)^[ \t]*(?:Source:[ \t]*)?\[\d+\][ \t]*[^\w\n]*\b(?:text|table|figure|diagram|visual page) +— +[^\n]+$")
REFERENCE = re.compile(r"\[\d+(?:\s*,\s*\d+)*\]")


def canonical(text):
    return unicodedata.normalize("NFC", text or "").replace("−", "-").replace("+/-", "±")


def literals(text, query="", *, units_only=False):
    text = canonical(text)
    for code in re.findall(r"\b[A-Za-z]+-\d+\b", query):
        text = re.sub(r"\b" + re.escape(code) + r"\b", "", text, flags=re.I)
    text = REFERENCE.sub("", HEADER.sub("", text))
    return [re.sub(r"\s+", "", m.group()).replace("μ", "µ")
            for m in QUANTITY.finditer(text) if not units_only or m["unit"]]


def label_key(text):
    return " ".join(canonical(text).casefold().split())


def passage_key(text):
    # Keep ordinary prose case-insensitive, but preserve symbols within quantities.
    unit_headers = re.findall(rf"[\[(]\s*({SYMBOL})\s*[\])]", text)
    return label_key(text), tuple(literals(text)), tuple(unit_headers)
