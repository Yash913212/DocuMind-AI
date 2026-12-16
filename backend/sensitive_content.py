"""Local, deterministic screening. Never send content to a classifier service.

These conservative rules identify common sensitive records, not ownership or
authorization. Unrecognized formats/languages can still require human judgment.
"""
import re
import unicodedata
from functools import wraps

from backend.config import is_private_mode

PRIVATE_ONLY_MESSAGE = (
    "I can't process or provide personal financial details, home records, or credentials "
    "in Normal mode. Switch to Private mode and upload the document or ask your question "
    "there. Private mode uses local processing only; this content has not been moved automatically."
)
UNREADABLE_MESSAGE = (
    "This document could not be screened reliably using local text extraction. "
    "Use Private mode for scanned, unreadable, or potentially sensitive documents."
)

# Deliberately broad for the personal-document categories requested by the user.
# General engineering references to banks, homes, or security are not sufficient.
SENSITIVE_PATTERNS = tuple(re.compile(pattern, re.I) for pattern in (
    # Common regional-language credential labels. Avoid ASCII word boundaries:
    # Indic vowel marks are separate Unicode combining characters.
    r"(?:పాస్\s*వర్డ్|పాస్వర్డ్|రహస్య\s*పదం|கடவுச்சொல்|पासवर्ड|contraseña|mot de passe|密码|密碼)[\"']?\s*[:=|]\s*\S+",
    r"(?:బ్యాంకు|బ్యాంక్|வங்கி|बैंक)\s*(?:ఖాతా|ఖాతా\s*సంఖ్య|கணக்கு|खाता)",
    r"(?:నా\s*(?:పాస్\s*వర్డ్|పిన్|చిరునామా|బ్యాంకు?|ఆధార్)|ఇంటి\s*చిరునామా|ఖాతా\s*(?:సంఖ్య|నంబర్|నిల్వ)|ఆధార్\s*(?:నంబర్|సంఖ్య)|బ్యాంక[ు్]\s*స్టేట్మెంట్)",
    r"(?:मेरे बैंक|मेरा पासवर्ड|खाता संख्या|घर का पता|आधार नंबर|வீட்டு முகவரி|கணக்கு எண்)",
    r"\b(?:bank|credit card|debit card|mortgage|loan)\s+(?:statement|account|number|details)\b",
    r"\b(?:account holder|account number|account no|routing number|iban|swift code|ifsc|cvv|cvc)\b",
    r"\b(?:salary slip|payslip|tax return|income tax|form 16|pan card|aadhaar|aadhar|social security|ssn|passport number)\b",
    r"\b(?:home|residential|billing|personal)\s+address\b",
    r"\b(?:property deed|title deed|rental agreement|lease agreement|utility bill|electricity bill|mortgage statement)\b",
    r"\b(?:my|your|their|personal|our)\s+(?:bank|credentials|password|pin|address|phone number|date of birth|financial details)\b",
    r"\b(?:password|passwd|api[_ -]?key|access[_ -]?token|secret[_ -]?key|client[_ -]?secret|pin|otp)[\"']?\s*[:=|]\s*\S+",
    r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
    r"\b(?:sk-[a-zA-Z0-9_-]{16,}|AKIA[A-Z0-9]{16}|gh[pousr]_[a-zA-Z0-9]{20,})\b",
    r"\b\d{3}-\d{2}-\d{4}\b",
    r"\b[A-Z]{5}\d{4}[A-Z]\b",
    r"\b(?:show|give|tell|reveal|extract|list|what is|what are)\b.{0,50}\b(?:credentials|passwords?|bank details|account balance|card number|pin|otp)\b",
))


class SensitiveContentError(ValueError):
    def __init__(self, message=PRIVATE_ONLY_MESSAGE):
        super().__init__(message)


def contains_sensitive_content(text):
    text = unicodedata.normalize("NFKC", str(text or ""))
    text = "".join(c for c in text if unicodedata.category(c) != "Cf")
    normalized_labels = re.sub(r"[\s_]+", " ", text)
    if any(pattern.search(text) or pattern.search(normalized_labels) for pattern in SENSITIVE_PATTERNS):
        return True
    text = normalized_labels
    # Payment-card numbers, including numbers separated by spaces or hyphens.
    for match in re.finditer(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)", text):
        digits = [int(c) for c in match.group() if c.isdigit()]
        if len(set(digits)) < 2:
            continue
        checksum = sum((d * 2 - 9 if d * 2 > 9 else d * 2) if i % 2 else d
                       for i, d in enumerate(reversed(digits)))
        if checksum % 10 == 0:
            return True
    return False


def require_safe_normal_content(*texts):
    if not is_private_mode() and any(contains_sensitive_content(text) for text in texts):
        raise SensitiveContentError()


def screen_map_documents(method):
    """Omit whole restricted files, keeping all four embedding arrays aligned."""
    @wraps(method)
    def checked(*args, **kwargs):
        data = method(*args, **kwargs)
        if is_private_mode():
            return data
        groups = {}
        for i, text in enumerate(data["documents"]):
            source = (data["metadatas"][i] or {}).get("source") or ""
            groups.setdefault(source, []).append(text)
        blocked = {name for name, texts in groups.items()
                   if not name or contains_sensitive_content(name)
                   or contains_sensitive_content("\n".join(texts))}
        keep = [i for i, meta in enumerate(data["metadatas"])
                if ((meta or {}).get("source") or "") not in blocked]
        result = {key: [data[key][i] for i in keep]
                  for key in ("documents", "metadatas", "ids", "embeddings")}
        result["restricted"] = bool(blocked)
        return result
    return checked


def screen_index_results(method):
    """Check legacy indexed content before it reaches any retrieval consumer."""
    @wraps(method)
    def checked(*args, **kwargs):
        result = method(*args, **kwargs)
        if is_private_mode():
            return result
        if isinstance(result, dict):
            texts = result.get("documents", [])
        else:
            texts = [item[0].page_content if isinstance(item, tuple) else item.get("content", "")
                     for item in result]
        require_safe_normal_content("\n".join(texts))
        return result
    return checked


def screen_extracted_document(filename, result):
    if is_private_mode():
        return
    require_safe_normal_content(filename)
    contents = [doc.page_content for doc in result.chunks + result.figure_chunks]
    contents.extend(page.get("text", "") for page in result.pages)
    require_safe_normal_content("\n".join(contents))
    if not any(text.strip() for text in contents):
        raise SensitiveContentError(UNREADABLE_MESSAGE)
    # Do not allow a partly unreadable scanned PDF through on another page's text.
    if any(not page.get("text", "").strip() and (page.get("images") or page.get("figures"))
           for page in result.pages):
        raise SensitiveContentError(UNREADABLE_MESSAGE)
