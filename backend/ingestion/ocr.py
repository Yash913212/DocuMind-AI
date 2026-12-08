"""Request-scoped, offline multilingual OCR configuration and coverage reporting."""
from contextvars import ContextVar
from pathlib import Path
import re
import shutil

from backend.config import OCR_DEFAULT_LANGUAGES, OCR_MODEL_DIR, TESSERACT_CMD

_languages = ContextVar("ocr_languages", default=None)
_warnings = ContextVar("ocr_warnings", default=None)


def tesseract_command():
    candidates = [TESSERACT_CMD, shutil.which("tesseract"),
                  r"C:\Program Files\Tesseract-OCR\tesseract.exe",
                  "/opt/homebrew/bin/tesseract"]
    return next((str(c) for c in candidates if c and (Path(c).is_file() or shutil.which(c))), None)


def installed_models():
    root = Path(OCR_MODEL_DIR)
    return sorted(p.relative_to(root).with_suffix("").as_posix() for p in root.rglob("*.traineddata")) if root.is_dir() else []


def normalize_languages(value):
    value = (value or "auto").strip()
    if value == "auto":
        return ()
    parts = tuple(dict.fromkeys(value.split("+")))
    if len(parts) > 5 or any(not re.fullmatch(r"(?:script/)?[A-Za-z][A-Za-z_]{1,40}", p) or p == "osd" for p in parts):
        raise ValueError("Choose Auto or up to five installed OCR languages.")
    return parts


def begin_ocr_request(value=None):
    languages = normalize_languages(value or OCR_DEFAULT_LANGUAGES)
    _languages.set(languages)
    _warnings.set([])
    return languages


def requested_languages():
    value = _languages.get()
    return normalize_languages(OCR_DEFAULT_LANGUAGES) if value is None else value


def warn(message):
    warnings = _warnings.get()
    if warnings is not None and message not in warnings:
        warnings.append(message)


def extraction_warnings():
    return list(_warnings.get() or [])


def validate_requested_models(languages):
    if not languages:
        return
    missing = set(languages) - set(installed_models())
    if not tesseract_command() or missing:
        raise ValueError("OCR language models are not installed. Run scripts/setup-ocr.py --all-scripts and install Tesseract on the server.")


def ocr_capabilities():
    models = installed_models()
    return {"available": bool(tesseract_command() and {"eng", "tel", "osd"}.issubset(models)),
            "default": OCR_DEFAULT_LANGUAGES, "models": [m for m in models if m != "osd"],
            "local_only": True}


def ocr_options():
    """Register a local adapter without enabling arbitrary external plugins."""
    from backend.ingestion.ocr_engine import LocalOcrOptions, LocalOcrModel
    from docling.models.factories import get_ocr_factory
    command = tesseract_command()
    languages = requested_languages()
    if not command or not {"eng", "tel", "osd"}.issubset(installed_models()):
        raise ValueError("Multilingual OCR is not ready. Install Tesseract and run scripts/setup-ocr.py --all-scripts on the server. Models are never downloaded during an upload.")
    validate_requested_models(languages)
    # Match the pipeline's keyword call: lru_cache distinguishes omitted defaults.
    factory = get_ocr_factory(allow_external_plugins=False)
    if LocalOcrOptions not in factory.classes:
        factory.register(LocalOcrModel, plugin_name="documind", plugin_module_name="backend.ingestion.ocr_engine")
    return LocalOcrOptions(lang=list(languages), tesseract_cmd=command, path=str(Path(OCR_MODEL_DIR).resolve()))
