"""
backend/privacy_manager.py
Manages privacy-mode isolation between Public (Normal) and Private (Local-Only) documents.
Ensures that when the system operates in Private Mode, public mode files are strictly excluded
from document listings, searches, retrievals, and RAG groundings.
"""

import json
import logging
import os
import tempfile
import threading
from typing import Dict, List, Optional

from backend.config import DATA_DIR, get_privacy_mode

logger = logging.getLogger(__name__)

PRIVACY_MANIFEST_FILE = os.path.join(DATA_DIR, ".file_privacy.json")


_manifest_lock = threading.RLock()


def ensure_privacy_manifest() -> str:
    """Ensure the data directory and .file_privacy.json exist without overwriting existing settings."""
    manifest_path = PRIVACY_MANIFEST_FILE
    manifest_dir = os.path.dirname(os.path.abspath(manifest_path))
    with _manifest_lock:
        os.makedirs(manifest_dir, exist_ok=True)
        if not os.path.exists(manifest_path):
            try:
                with open(manifest_path, "x", encoding="utf-8") as f:
                    json.dump({}, f, indent=2)
                    f.write("\n")
            except FileExistsError:
                pass
    return manifest_path


def _load_manifest() -> Dict[str, str]:
    """Load the file-to-privacy-mode mapping, initializing the default manifest if missing."""
    manifest_path = ensure_privacy_manifest()
    try:
        with open(manifest_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            if isinstance(data, dict) and all(mode in ("private", "normal") for mode in data.values()):
                return data
            raise ValueError("Invalid document classifications")
    except (OSError, ValueError) as exc:
        raise RuntimeError("Document classifications could not be read safely.") from exc


def _save_manifest(manifest: Dict[str, str]) -> None:
    """Save the file-to-privacy-mode mapping."""
    manifest_path = PRIVACY_MANIFEST_FILE
    manifest_dir = os.path.dirname(os.path.abspath(manifest_path))
    os.makedirs(manifest_dir, exist_ok=True)
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=manifest_dir, delete=False) as tmp:
            tmp_path = tmp.name
            json.dump(manifest, tmp, indent=2)
            tmp.write("\n")
            tmp.flush()
            os.fsync(tmp.fileno())
        os.replace(tmp_path, manifest_path)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)


def get_file_privacy(filename: str) -> str:
    """Get the privacy mode of a document ('private' or 'normal')."""
    base_name = os.path.basename(filename)
    manifest = _load_manifest()
    return manifest.get(base_name, "unknown")


def set_file_privacy(filename: str, mode: str) -> str:
    """Assign a privacy mode ('private' or 'normal') to a document."""
    if mode not in ("private", "normal"):
        raise ValueError("Invalid document privacy mode.")
    base_name = os.path.basename(filename)
    with _manifest_lock:
        manifest = _load_manifest()
        if base_name in manifest and manifest[base_name] != mode:
            raise ValueError("Documents are locked to their upload mode and cannot be moved between modes.")
        manifest[base_name] = mode
        _save_manifest(manifest)
    logger.info(f"Assigned privacy mode '{mode}' to document '{base_name}'")
    return mode


def delete_file_privacy(filename: str) -> None:
    """Remove a document from the privacy manifest."""
    base_name = os.path.basename(filename)
    with _manifest_lock:
        manifest = _load_manifest()
        if base_name in manifest:
            del manifest[base_name]
            _save_manifest(manifest)


def get_documents_for_mode(mode: Optional[str] = None) -> List[str]:
    """Return all document filenames belonging to the specified mode ('private' or 'normal')."""
    if mode is None:
        mode = get_privacy_mode()
    manifest = _load_manifest()
    return [fname for fname, fmode in manifest.items() if fmode == mode]


def is_document_allowed_in_current_mode(filename: str, current_mode: Optional[str] = None) -> bool:
    """Check if a document is accessible in the active mode.
    
    In 'private' mode: ONLY files marked 'private' are allowed. Public files are excluded!
    In 'normal' mode: ONLY files marked 'normal' (public) are allowed.
    """
    if current_mode is None:
        current_mode = get_privacy_mode()
    file_mode = get_file_privacy(filename)
    return file_mode == current_mode
