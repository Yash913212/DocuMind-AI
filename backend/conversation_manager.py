"""
backend/conversation_manager.py
Persists document-centric conversation histories to local storage.
Allows users to click any document in the Document Library or Chat selector
and immediately resume/view all past questions, answers, and interactions
asked specifically for that document.
"""

import json
import logging
import os
import tempfile
import threading
from typing import Any, Dict, List, Optional

from backend.config import DATA_DIR
from backend.privacy_manager import get_file_privacy
from backend.storage_errors import StorageOperationError

logger = logging.getLogger(__name__)

CONVERSATIONS_FILE = os.path.join(DATA_DIR, ".document_conversations.json")

_conversations_lock = threading.RLock()


def ensure_conversations_file() -> str:
    """Ensure the data directory and .document_conversations.json exist without overwriting existing history."""
    conv_path = CONVERSATIONS_FILE
    conv_dir = os.path.dirname(os.path.abspath(conv_path))
    with _conversations_lock:
        os.makedirs(conv_dir, exist_ok=True)
        if not os.path.exists(conv_path):
            try:
                with open(conv_path, "x", encoding="utf-8") as f:
                    json.dump({}, f, indent=2)
                    f.write("\n")
            except FileExistsError:
                pass
    return conv_path


def _load_conversations() -> Dict[str, List[Dict[str, Any]]]:
    """Load the document-to-conversations mapping, initializing the file if missing."""
    conv_path = ensure_conversations_file()
    with _conversations_lock:
        try:
            with open(conv_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict) and all(
                    isinstance(sessions, list) and all(isinstance(session, dict) for session in sessions)
                    for sessions in data.values()
                ):
                    return data
                raise ValueError("Invalid conversation structure")
        except (OSError, ValueError) as e:
            raise StorageOperationError(
                "Conversation history could not be read. The existing file has been preserved; restore it before saving again."
            ) from e


def _save_conversations(data: Dict[str, List[Dict[str, Any]]]) -> None:
    """Atomically save the document-to-conversations mapping."""
    conv_path = CONVERSATIONS_FILE
    conv_dir = os.path.dirname(os.path.abspath(conv_path))
    tmp_path = None
    with _conversations_lock:
        os.makedirs(conv_dir, exist_ok=True)
        try:
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=conv_dir, delete=False) as tmp:
                tmp_path = tmp.name
                json.dump(data, tmp, indent=2)
                tmp.write("\n")
                tmp.flush()
                os.fsync(tmp.fileno())
            os.replace(tmp_path, conv_path)
        except Exception as e:
            logger.error(f"Error saving document conversations: {e}")
            raise StorageOperationError("Conversation history could not be saved. Check storage and retry.") from e
        finally:
            if tmp_path and os.path.exists(tmp_path):
                os.unlink(tmp_path)


def get_conversations_for_document(
    document_name: str,
    privacy_mode: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Retrieve all conversation sessions recorded for a specific document."""
    base_name = os.path.basename(document_name)
    all_convs = _load_conversations()
    doc_convs = all_convs.get(base_name, [])

    if privacy_mode:
        return [c for c in doc_convs if (c.get("privacy_mode") or "normal") == privacy_mode]
    return doc_convs


def delete_document_conversations(document_name: str) -> None:
    """Remove only the deleted document's sessions, preserving the other workspace."""
    with _conversations_lock:
        conversations = _load_conversations()
        conversations.pop(os.path.basename(document_name), None)
        _save_conversations(conversations)


def delete_workspace_conversations(mode: str, allowed_documents, session_id=None) -> int:
    """Delete only active-workspace sessions, including their persisted copy."""
    removed = 0
    with _conversations_lock:
        conversations = _load_conversations()
        for name in allowed_documents:
            sessions = conversations.get(name, [])
            kept = [session for session in sessions if not (
                (session.get("privacy_mode") or "normal") == mode
                and (session_id is None or session.get("id") == session_id))]
            removed += len(sessions) - len(kept)
            if kept:
                conversations[name] = kept
            else:
                conversations.pop(name, None)
        if removed:
            _save_conversations(conversations)
    return removed


def save_document_conversation(
    document_name: str,
    session: Dict[str, Any],
) -> None:
    """Save or update a conversation session tied to a specific document."""
    if not document_name or document_name == "ALL":
        return

    session_id = session.get("id")
    if not session_id:
        return

    base_name = os.path.basename(document_name)
    with _conversations_lock:
        all_convs = _load_conversations()
        if base_name not in all_convs:
            all_convs[base_name] = []

        # Check if session already exists
        existing_idx = next(
            (i for i, s in enumerate(all_convs[base_name]) if s.get("id") == session_id and (s.get("privacy_mode") or "normal") == (session.get("privacy_mode") or get_file_privacy(base_name))),
            None,
        )
        existing_session = all_convs[base_name][existing_idx] if existing_idx is not None else None
        incoming_msgs = session.get("messages", [])

        final_msgs = incoming_msgs
        if existing_session and len(incoming_msgs) < len(existing_session.get("messages", [])):
            existing_msgs = existing_session.get("messages", [])
            final_msgs = list(existing_msgs)
            for im in incoming_msgs:
                if not any(em.get("content") == im.get("content") and em.get("role") == im.get("role") for em in existing_msgs):
                    final_msgs.append(im)

        doc_privacy = get_file_privacy(base_name)
        resolved_privacy = session.get("privacy_mode") or doc_privacy or "normal"
        session_data = {
            "id": session_id,
            "title": session.get("title", f"Chat with {base_name}"),
            "document": base_name,
            "privacy_mode": resolved_privacy,
            "updatedAt": session.get("updatedAt"),
            "messages": final_msgs,
            "user_query_count": len([m for m in final_msgs if m.get("role") == "user"]),
        }

        if existing_idx is not None:
            all_convs[base_name][existing_idx] = session_data
        else:
            all_convs[base_name].insert(0, session_data)

        _save_conversations(all_convs)
        logger.info(f"Saved conversation '{session_id}' for document '{base_name}' ({len(final_msgs)} messages)")


def get_document_conversation_stats(mode) -> Dict[str, Dict[str, Any]]:
    """Get conversation counts and latest query for all documents."""
    all_convs = _load_conversations()
    stats = {}
    for doc_name, sessions in all_convs.items():
        sessions = [s for s in sessions if (s.get("privacy_mode") or "normal") == mode]
        total_queries = sum(s.get("user_query_count", 0) for s in sessions)
        latest_session = sessions[0] if sessions else None
        last_query = None
        if latest_session and latest_session.get("messages"):
            user_msgs = [m for m in latest_session["messages"] if m.get("role") == "user"]
            if user_msgs:
                last_query = user_msgs[-1].get("content")

        stats[doc_name] = {
            "session_count": len(sessions),
            "total_queries": total_queries,
            "last_active": latest_session.get("updatedAt") if latest_session else None,
            "last_query": last_query,
        }
    return stats
