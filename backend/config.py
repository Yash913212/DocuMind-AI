"""
Centralized configuration for the Multimodal RAG system.
All settings are loaded from environment variables with sensible defaults.
"""

import os
from contextvars import ContextVar
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv

load_dotenv()

# Leave cores available for scrolling and rendering on a local review laptop.
# Respect existing deployment settings before native inference libraries load.
_worker_threads = str(max(1, min(4, (os.cpu_count() or 2) // 2)))
for _pool in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "RAYON_NUM_THREADS"):
    os.environ.setdefault(_pool, _worker_threads)

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _resolve_data_dir() -> str:
    """Resolve DATA_DIR relative to the project root for cross-platform consistency."""
    raw = os.environ.get("DATA_DIR", "").strip()
    if not raw:
        return str(PROJECT_ROOT / "data")
    path = Path(raw)
    if not path.is_absolute():
        path = (PROJECT_ROOT / path).resolve()
    return str(path)


def ensure_data_directories(data_dir: Optional[str] = None) -> None:
    """Ensure the data directory and runtime image subdirectories exist."""
    base = data_dir or DATA_DIR
    os.makedirs(base, exist_ok=True)
    os.makedirs(os.path.join(base, "page_images"), exist_ok=True)
    os.makedirs(os.path.join(base, "extracted_images"), exist_ok=True)


# ── Directory Paths ──
DATA_DIR = _resolve_data_dir()
OCR_MODEL_DIR = os.environ.get("OCR_MODEL_DIR", str(PROJECT_ROOT / "data" / "ocr_models"))
TESSERACT_CMD = os.environ.get("TESSERACT_CMD", "")
OCR_DEFAULT_LANGUAGES = os.environ.get("OCR_DEFAULT_LANGUAGES", "auto")
PAGE_IMAGES_DIR = os.path.join(DATA_DIR, "page_images")
EXTRACTED_IMAGES_DIR = os.path.join(DATA_DIR, "extracted_images")

ensure_data_directories()

# ── Upload Limits ──
MAX_UPLOAD_MB = int(os.environ.get("MAX_UPLOAD_MB", "50"))

# ── Chunking ──
CHUNK_SIZE = int(os.environ.get("CHUNK_SIZE", "500"))
CHUNK_OVERLAP = int(os.environ.get("CHUNK_OVERLAP", "50"))

# ── Retrieval ──
RETRIEVAL_K = int(os.environ.get("TOP_K", "8"))
RERANK_TOP_K = int(os.environ.get("RERANK_TOP_K", "8"))

# ── Feature Flags ──
ENABLE_VISUAL_RETRIEVAL = os.environ.get("ENABLE_VISUAL_RETRIEVAL", "true").lower() == "true"
ENABLE_TABLE_RETRIEVAL = os.environ.get("ENABLE_TABLE_RETRIEVAL", "true").lower() == "true"
ENABLE_DIAGRAM_ANALYSIS = os.environ.get("ENABLE_DIAGRAM_ANALYSIS", "true").lower() == "true"
ENABLE_TECHNICAL_MODE = os.environ.get("ENABLE_TECHNICAL_MODE", "true").lower() == "true"

# ── API Keys ──
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY", "")
HF_TOKEN = os.environ.get("HF_TOKEN", "")

# ── Model Configuration ──
EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
VISION_MODEL = os.environ.get("VISION_MODEL", "moondream:latest")
VISUAL_EMBEDDING_MODEL = os.environ.get("VISUAL_EMBEDDING_MODEL", "clip-ViT-B-32")
LLM_PRIMARY = os.environ.get("LLM_PRIMARY", "llama3.2:3b")
LLM_FALLBACK_1 = os.environ.get("LLM_FALLBACK_1", "openai/gpt-oss-120b")
LLM_FALLBACK_2 = os.environ.get("LLM_FALLBACK_2", "openai/gpt-oss-20b")
USE_ONLY_OLLAMA = os.environ.get("USE_ONLY_OLLAMA", "false").lower() == "true"

# ── Cross-Encoder Reranker ──
ENABLE_CROSS_ENCODER = os.environ.get("ENABLE_CROSS_ENCODER", "true").lower() == "true"
CROSS_ENCODER_MODEL = os.environ.get("CROSS_ENCODER_MODEL", "BAAI/bge-reranker-base")
CROSS_ENCODER_TOP_N = int(os.environ.get("CROSS_ENCODER_TOP_N", "25"))

# ── Vector Store Configuration (ChromaDB vs pgvector / Supabase) ──
# "supabase" = Supabase pgvector cloud, "pgvector" = PostgreSQL with pgvector, "chroma" = local ChromaDB
VECTOR_STORE_BACKEND = os.environ.get("VECTOR_STORE_BACKEND", "supabase").lower()

# Supabase pgvector parameters
SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
SUPABASE_KEY = os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_KEY", "")

# pgvector parameters
PGVECTOR_HOST = os.environ.get("PGVECTOR_HOST", "localhost")
PGVECTOR_PORT = int(os.environ.get("PGVECTOR_PORT", "5432"))
PGVECTOR_USER = os.environ.get("PGVECTOR_USER", "postgres")
PGVECTOR_PASSWORD = os.environ.get("PGVECTOR_PASSWORD", "postgres")
PGVECTOR_DB = os.environ.get("PGVECTOR_DB", "documind")
PGVECTOR_TABLE = os.environ.get("PGVECTOR_TABLE", "documents")
PGVECTOR_URL = os.environ.get(
    "PGVECTOR_URL",
    f"postgresql://{PGVECTOR_USER}:{PGVECTOR_PASSWORD}@{PGVECTOR_HOST}:{PGVECTOR_PORT}/{PGVECTOR_DB}",
)

# ── ChromaDB Configuration ──
CHROMA_DB_DIR = os.path.join(DATA_DIR, "chroma_db")

# ── Model Keep Alive ──
_keep_alive = os.environ.get("MODEL_KEEP_ALIVE", "0")
try:
    MODEL_KEEP_ALIVE = int(_keep_alive)
except ValueError:
    MODEL_KEEP_ALIVE = _keep_alive

# ── CORS ──
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:3100,http://127.0.0.1:3100",
    ).split(",")
    if o.strip()
]

# ── PDF Processing Settings ──
PAGE_IMAGE_DPI = int(os.environ.get("PAGE_IMAGE_DPI", "150"))
MAX_IMAGE_DIMENSION = int(os.environ.get("MAX_IMAGE_DIMENSION", "1024"))

# ── Docling Document Loader Settings ──
DOCLING_DO_OCR = os.environ.get("DOCLING_DO_OCR", "true").lower() == "true"
DOCLING_MAX_TOKENS = int(os.environ.get("DOCLING_MAX_TOKENS", "150"))

# ── Privacy Mode (runtime toggle & request-scoped ContextVar) ──
# "normal" = full cloud + local, "private" = local-only

_current_mode = os.environ.get("DEFAULT_MODE", "normal")
_original_hf_hub_offline = os.environ.get("HF_HUB_OFFLINE")
_original_transformers_offline = os.environ.get("TRANSFORMERS_OFFLINE")

# Request-scoped context allows concurrent requests with differing modes without cross-talk
_request_privacy_mode: ContextVar[Optional[str]] = ContextVar("request_privacy_mode", default=None)


def _apply_model_network_policy(mode: str):
    """Prevent Hugging Face model downloads while Private Mode is active."""
    if mode == "private":
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"
    else:
        if _original_hf_hub_offline is None:
            os.environ.pop("HF_HUB_OFFLINE", None)
        else:
            os.environ["HF_HUB_OFFLINE"] = _original_hf_hub_offline
        if _original_transformers_offline is None:
            os.environ.pop("TRANSFORMERS_OFFLINE", None)
        else:
            os.environ["TRANSFORMERS_OFFLINE"] = _original_transformers_offline
    try:
        import huggingface_hub.constants as hf_constants
        hf_constants.HF_HUB_OFFLINE = mode == "private" or _original_hf_hub_offline == "1"
    except Exception:
        pass


_apply_model_network_policy(_current_mode)


def set_request_privacy_mode(mode: Optional[str]):
    """Set privacy mode scoped strictly to the current asynchronous task/request."""
    if mode is not None and mode not in ("normal", "private"):
        raise ValueError(f"Invalid mode: {mode}. Must be 'normal' or 'private'.")
    _request_privacy_mode.set(mode)


def get_privacy_mode() -> str:
    """Get current privacy mode: checks request-local context first, then server default."""
    req_mode = _request_privacy_mode.get()
    if req_mode is not None:
        return req_mode
    return _current_mode


def set_privacy_mode(mode: str):
    """Set server-level privacy mode at runtime."""
    global _current_mode
    if mode not in ("normal", "private"):
        raise ValueError(f"Invalid mode: {mode}. Must be 'normal' or 'private'.")
    _current_mode = mode
    _apply_model_network_policy(mode)


def is_private_mode() -> bool:
    """Check if private mode is active for current execution context."""
    return get_privacy_mode() == "private"
