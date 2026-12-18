"""
Unified Vector Database Management for DocuMind AI.

Supports:
- Supabase pgvector (Direct cloud PostgreSQL with HNSW indexing and visual Table Editor)
- Local PostgreSQL pgvector
- ChromaDB (Local filesystem fallback)
"""

import logging
import math
import json
import os
import shutil
import uuid
import threading
from functools import wraps
from typing import TYPE_CHECKING, Any, Dict, List, Optional, Tuple

from langchain_core.documents import Document

from backend.config import (
    DATA_DIR,
    EMBEDDING_MODEL,
    CHROMA_DB_DIR,
    VECTOR_STORE_BACKEND,
    SUPABASE_URL,
    SUPABASE_KEY,
    is_private_mode,
)
if TYPE_CHECKING:
    from langchain_chroma import Chroma
    from backend.vectorstore.pgvector_store import PGVectorStore
    from backend.vectorstore.supabase_store import SupabaseVectorStore
from backend.sensitive_content import require_safe_normal_content, screen_index_results, screen_map_documents
from backend.storage_errors import StorageOperationError

logger = logging.getLogger(__name__)


_index_lock = threading.RLock()


def distance_relevance(distance: float) -> float:
    """Bound Chroma distance rankings without treating them as probabilities."""
    distance = float(distance)
    return 1.0 / (1.0 + max(0.0, distance)) if math.isfinite(distance) else 0.0


def synchronized_index(method):
    """Keep readers out of a revision publication within this server process."""
    @wraps(method)
    def locked(*args, **kwargs):
        with _index_lock:
            return method(*args, **kwargs)
    return locked


class DatabaseManager:
    """
    Manages vector storage interactions for the RAG system.
    Routes between Supabase pgvector, local PostgreSQL pgvector, and ChromaDB.
    """

    def __init__(self):
        self.vectorstore: Optional[Chroma] = None
        self.supabase: Optional[SupabaseVectorStore] = None
        self.pgvector: Optional[PGVectorStore] = None
        self.embedding = None
        self.active_backend: str = "chroma"
        self._initialized = False
        self._normal_store_attempted = False

    @synchronized_index
    def initialize(self):
        """Initialize embedding model and the active vector store."""
        if self._initialized:
            return

        from langchain_huggingface import HuggingFaceEmbeddings

        logger.info(f"Initializing embedding model: {EMBEDDING_MODEL} (device: cpu)...")
        self.embedding = HuggingFaceEmbeddings(
            model_name=EMBEDDING_MODEL,
            model_kwargs={'device': 'cpu', 'local_files_only': is_private_mode() or os.environ.get("HF_HUB_OFFLINE") == "1"},
        )

        if not is_private_mode():
            self._initialize_normal_store()

        # Only connect local ChromaDB when it is the active backend or Private Mode needs it.
        if self.active_backend == "chroma" or is_private_mode():
            self._ensure_local_chroma()

        self._initialized = True
        logger.info(f"Vector Database Manager ready (Backend: {self.active_backend.upper()}).")

    def _ensure_local_chroma(self):
        if self.vectorstore is not None:
            return self.vectorstore
        from langchain_chroma import Chroma
        os.makedirs(CHROMA_DB_DIR, exist_ok=True)
        logger.info(f"Connecting to ChromaDB store at {CHROMA_DB_DIR}...")
        self.vectorstore = Chroma(
            collection_name="documents",
            embedding_function=self.embedding,
            persist_directory=CHROMA_DB_DIR,
            relevance_score_fn=distance_relevance,
        )
        return self.vectorstore

    def _initialize_normal_store(self):
        connected = False

        # 1. Prioritize Supabase pgvector if credentials are configured
        if VECTOR_STORE_BACKEND in ("supabase", "pgvector") and SUPABASE_URL and SUPABASE_KEY:
            logger.info("Initializing Supabase pgvector cloud connection...")
            from backend.vectorstore.supabase_store import SupabaseVectorStore
            self.supabase = SupabaseVectorStore()
            connected = self.supabase.initialize(embedding_function=self.embedding)
            if connected:
                self.active_backend = "supabase"
                logger.info(">>> Active Vector Engine: Supabase pgvector (Cloud HNSW Index) <<<")

        # 2. Try direct PostgreSQL pgvector if Supabase is not active
        if not connected and VECTOR_STORE_BACKEND == "pgvector":
            logger.info("Attempting local PostgreSQL pgvector store initialization...")
            from backend.vectorstore.pgvector_store import PGVectorStore
            self.pgvector = PGVectorStore()
            connected = self.pgvector.initialize(embedding_function=self.embedding)
            if connected:
                self.active_backend = "pgvector"
                logger.info(">>> Active Vector Engine: pgvector (PostgreSQL with HNSW indexing) <<<")

        # 3. Fallback to ChromaDB
        if not connected:
            self.active_backend = "chroma"
            logger.info(">>> Active Vector Engine: ChromaDB (Local fallback) <<<")

        self._normal_store_attempted = True

    def _ensure_initialized(self):
        if not self._initialized:
            self.initialize()

    def _get_active_store(self):
        self._ensure_initialized()
        # Private documents are always stored and queried in local ChromaDB.
        # The privacy manifest controls visibility; this check controls egress.
        if is_private_mode():
            return None
        if not self._normal_store_attempted:
            self._initialize_normal_store()
        if self.active_backend == "supabase" and self.supabase and self.supabase.is_connected:
            return self.supabase
        if self.active_backend == "pgvector" and self.pgvector and self.pgvector.is_connected:
            return self.pgvector
        return None

    @synchronized_index
    def prepare_document_privacy_change(self, document_name: str, target_mode: str) -> None:
        """Remove newly private data from the active remote store or sync public data."""
        if target_mode == "private" and VECTOR_STORE_BACKEND == "supabase" and SUPABASE_URL and SUPABASE_KEY:
            if not self.supabase or not self.supabase.is_connected:
                raise RuntimeError("Supabase is configured but unavailable; switch the document to Private Mode after the remote store reconnects.")
        remote_store = self.supabase if self.active_backend == "supabase" else self.pgvector if self.active_backend == "pgvector" else None
        if not remote_store or not remote_store.is_connected:
            if target_mode == "private" and VECTOR_STORE_BACKEND == "pgvector":
                raise RuntimeError("The remote index is unavailable. Its deletion must be confirmed before changing privacy.")
            return
        if target_mode == "private":
            if self.active_backend == "supabase":
                self.supabase.purge_document_for_privacy(document_name)
            else:
                self.pgvector.purge_document_for_privacy(document_name)
            return

        # Re-publish only the selected document when it is explicitly made public.
        if self.vectorstore is None:
            return
        result = self.vectorstore.get(include=["metadatas", "documents"])
        ids = []
        metadatas = []
        contents = []
        for i, meta in enumerate(result.get("metadatas", [])):
            if meta and (meta.get("document_name") == document_name or os.path.basename(meta.get("source", "")) == document_name):
                ids.append(result["ids"][i])
                contents.append(result["documents"][i])
                metadatas.append(meta)
        if not ids:
            return
        documents = [Document(page_content=contents[i], metadata=metadatas[i] or {}) for i in range(len(ids))]
        remote_store.add_documents(documents, ids=ids)

    @staticmethod
    def _visible_metadata(metadata: Optional[Dict]) -> bool:
        from backend.privacy_manager import is_document_allowed_in_current_mode
        metadata = metadata or {}
        return is_document_allowed_in_current_mode(os.path.basename(metadata.get("source", "")))

    @staticmethod
    def _local_metadata(metadata):
        """Chroma's native store accepts scalar values. Omit absent fields."""
        return {
            key: json.dumps(value, ensure_ascii=False) if isinstance(value, (list, dict)) else value
            for key, value in metadata.items() if value is not None
        }

    @synchronized_index
    def add_documents(self, documents: List[Document], ids: Optional[List[str]] = None) -> List[str]:
        """Add documents to the vectorstore with embeddings."""
        require_safe_normal_content("\n".join(doc.page_content for doc in documents))
        if ids is None:
            ids = [str(uuid.uuid4()) for _ in documents]

        active_store = self._get_active_store()
        if active_store:
            try:
                active_store.add_documents(documents, ids=ids)
                if self.vectorstore is None:
                    return ids
            except Exception as e:
                logger.warning(f"Writing to {self.active_backend} failed: {e}. Writing to ChromaDB fallback.")

        local_store = self._ensure_local_chroma()
        local_docs = [Document(page_content=d.page_content, metadata=self._local_metadata(d.metadata)) for d in documents]
        local_store.add_documents(local_docs, ids=ids)
        return ids

    def stage_private_batch(self, spool, source, documents, ids):
        """Embed locally while parsing. The searchable collection is untouched until publication."""
        texts = [doc.page_content for doc in documents]
        require_safe_normal_content("\n".join(texts))
        record = dict(ids=ids, documents=texts, embeddings=self.embedding.embed_documents(texts),
                      metadatas=[self._local_metadata({**doc.metadata, "source": source}) for doc in documents])
        spool.write(json.dumps(record) + "\n")

    def publish_private_upload(self, spool, staged_path, destination):
        """Preserve the existing private upload entry point."""
        return self.publish_upload(spool, staged_path, destination)

    @synchronized_index
    def publish_upload(self, spool, staged_path, destination):
        """Publish a complete revision, compensating failed file or index writes."""
        name = os.path.basename(destination)
        remote = self._get_active_store()
        configured_remote = VECTOR_STORE_BACKEND == "pgvector" or (
            VECTOR_STORE_BACKEND == "supabase" and SUPABASE_URL and SUPABASE_KEY
        )
        if not is_private_mode() and configured_remote and remote is None:
            raise RuntimeError("The configured remote index is unavailable. Reconnect it before publishing a revision.")

        collection = None
        if self.vectorstore is not None:
            collection = self.vectorstore._collection
        elif remote is None:
            collection = self._ensure_local_chroma()._collection

        old = {"ids": []}
        if collection is not None:
            inventory = collection.get(include=["metadatas"])
            old_ids = [
                record_id for record_id, meta in zip(inventory["ids"], inventory["metadatas"])
                if meta and (os.path.basename(meta.get("source", "")) == name
                             or meta.get("document_name") == name)
            ]
            if old_ids:
                previous = collection.get(ids=old_ids, include=["metadatas", "documents", "embeddings"])
                old = {key: previous[key] for key in ("ids", "metadatas", "documents", "embeddings")}

        remote_old = remote.get_document_chunks(name, strict=True) if remote else []
        backup = staged_path + ".previous"
        if os.path.exists(destination):
            try:
                os.link(destination, backup)
            except OSError:
                shutil.copy2(destination, backup)
        added = []
        replaced = False
        spool.seek(0)
        try:
            for line in spool:
                batch = json.loads(line)
                added.extend(batch["ids"])
                if collection is not None:
                    collection.add(**batch)
                if remote:
                    documents = [
                        Document(page_content=text, metadata=meta)
                        for text, meta in zip(batch["documents"], batch["metadatas"])
                    ]
                    remote.add_documents(documents, ids=batch["ids"], embeddings=batch["embeddings"])
            os.replace(staged_path, destination)
            replaced = True
            if remote_old:
                remote.delete_ids([chunk["id"] for chunk in remote_old])
            if collection is not None and old["ids"]:
                collection.delete(ids=old["ids"])
        except Exception:
            if replaced and os.path.exists(backup):
                os.replace(backup, destination)
            elif replaced:
                os.remove(destination)
            if collection is not None:
                if old["ids"]:
                    collection.upsert(**old)
                if added:
                    collection.delete(ids=added)
            if remote:
                if remote_old:
                    remote.add_documents(
                        [Document(page_content=c["content"], metadata=c["metadata"]) for c in remote_old],
                        ids=[c["id"] for c in remote_old],
                    )
                if added:
                    remote.delete_ids(added)
            raise
        finally:
            if os.path.exists(backup):
                os.remove(backup)

    @screen_index_results
    @synchronized_index
    def similarity_search(
        self,
        query: str,
        k: int = 5,
        filter_dict: Optional[Dict] = None,
    ) -> List[Tuple[Document, float]]:
        """Search for similar documents with relevance scores."""
        active_store = self._get_active_store()
        if active_store:
            try:
                results = active_store.similarity_search(query, k=k, filter_dict=filter_dict)
                if results:
                    return [(doc, score) for doc, score in results if self._visible_metadata(doc.metadata)]
            except Exception as e:
                logger.warning(f"{self.active_backend} search error: {e}. Falling back to ChromaDB.")

        if is_private_mode():
            from backend.privacy_manager import get_documents_for_mode
            allowed = get_documents_for_mode("private")
            criteria = dict(filter_dict or {})
            selected = criteria.pop("source", None)
            if selected:
                allowed = [name for name in allowed if name == os.path.basename(selected)]
            if not allowed:
                return []
            # Older plain-text records have only a source path. Match both formats
            # before nearest-neighbor ranking so other workspaces cannot crowd out hits.
            paths = set()
            for name in allowed:
                path = os.path.join(DATA_DIR, name)
                paths.update((path, os.path.normpath(path), os.path.abspath(path), name))
            scope = {"$or": [{"document_name": {"$in": allowed}}, {"source": {"$in": sorted(paths)}}]}
            filter_dict = {"$and": [scope, criteria]} if criteria else scope

        if self.vectorstore is None and not is_private_mode() and active_store is not None:
            return []

        if not is_private_mode() and filter_dict and "source" in filter_dict:
            criteria = dict(filter_dict)
            src_val = criteria.pop("source")
            base = os.path.basename(src_val)
            paths = {
                src_val,
                os.path.normpath(src_val),
                os.path.abspath(src_val),
                os.path.join(".", "data", base),
                os.path.join("./data", base),
                base,
            }
            scope = {"$or": [{"document_name": base}, {"source": {"$in": sorted(paths)}}]}
            filter_dict = {"$and": [scope, criteria]} if criteria else scope

        local_store = self._ensure_local_chroma()
        kwargs = {"k": k}
        if filter_dict:
            kwargs["filter"] = filter_dict
        results = local_store.similarity_search_with_relevance_scores(query, **kwargs)
        return [(doc, score) for doc, score in results if self._visible_metadata(doc.metadata)]

    @synchronized_index
    def get_all_documents_metadata(self) -> List[Dict]:
        """Get metadata for all stored documents."""
        active_store = self._get_active_store()
        if active_store and hasattr(active_store, "get_all_documents_metadata"):
            try:
                metadatas = active_store.get_all_documents_metadata()
                return [m for m in metadatas if self._visible_metadata(m)]
            except Exception as e:
                logger.warning(f"{self.active_backend} get_all_documents_metadata failed: {e}")

        if self.vectorstore is None:
            if not is_private_mode() and active_store is not None:
                return []
            self._ensure_local_chroma()

        try:
            results = self.vectorstore.get(include=["metadatas"])
            return [m for m in results.get("metadatas", []) if self._visible_metadata(m)]
        except Exception as e:
            logger.error(f"Error getting document metadata: {e}")
            return []

    @screen_index_results
    @synchronized_index
    def get_document_chunks(self, document_name: str) -> List[Dict]:
        """Get all chunks for a specific document."""
        active_store = self._get_active_store()
        if active_store:
            try:
                chunks = active_store.get_document_chunks(document_name)
                if chunks:
                    return [c for c in chunks if self._visible_metadata(c.get("metadata"))]
            except Exception as e:
                logger.warning(f"{self.active_backend} get_document_chunks failed: {e}. Using ChromaDB.")

        if self.vectorstore is None:
            return []

        try:
            results = self.vectorstore.get(include=["metadatas", "documents"])
            chunks = []
            metadatas = results.get("metadatas", [])
            documents = results.get("documents", [])
            ids = results.get("ids", [])

            for i, meta in enumerate(metadatas):
                if meta and (os.path.basename(meta.get("source", "")) == document_name or meta.get("document_name") == document_name):
                    chunks.append({
                        "id": ids[i],
                        "content": documents[i] if documents else "",
                        "metadata": meta,
                    })
            return [c for c in chunks if self._visible_metadata(c.get("metadata"))]
        except Exception as e:
            logger.error(f"Error getting document chunks: {e}")
            return []

    @screen_index_results
    @synchronized_index
    def get_all_chunks(self) -> List[Dict]:
        """Get all indexed chunks without loading embeddings."""
        active_store = self._get_active_store()
        if active_store:
            try:
                chunks = active_store.get_all_chunks()
                if chunks:
                    return [c for c in chunks if self._visible_metadata(c.get("metadata"))]
            except Exception as e:
                logger.warning(f"{self.active_backend} get_all_chunks failed: {e}. Using ChromaDB.")

        if self.vectorstore is None:
            return []

        if self.vectorstore is None:
            return []

        try:
            results = self.vectorstore.get(include=["metadatas", "documents"])
            metadatas = results.get("metadatas", [])
            documents = results.get("documents", [])
            ids = results.get("ids", [])
            return [
                {
                    "id": ids[i],
                    "content": documents[i] if documents else "",
                    "metadata": metadatas[i] if metadatas else {},
                }
                for i in range(len(ids))
                if self._visible_metadata(metadatas[i] if metadatas else {})
            ]
        except Exception as e:
            logger.error(f"Error getting chunks: {e}")
            return []

    @screen_map_documents
    @synchronized_index
    def get_all_with_embeddings(self) -> Dict[str, List]:
        """Get all documents with their embeddings for 3D PCA visualization."""
        active_store = self._get_active_store()
        if active_store:
            try:
                data = active_store.get_all_with_embeddings()
                if data and data.get("embeddings"):
                    metadatas = data.get("metadatas", [])
                    visible = [i for i, metadata in enumerate(metadatas) if self._visible_metadata(metadata)]
                    return {
                        "embeddings": [data["embeddings"][i] for i in visible],
                        "metadatas": [metadatas[i] for i in visible],
                        "documents": [data["documents"][i] for i in visible],
                        "ids": [data["ids"][i] for i in visible],
                    }
            except Exception as e:
                logger.warning(f"{self.active_backend} get_all_with_embeddings failed: {e}. Using ChromaDB.")

        if self.vectorstore is None:
            return {"embeddings": [], "metadatas": [], "documents": [], "ids": []}

        try:
            results = self.vectorstore.get(include=["embeddings", "metadatas", "documents"])
            embeddings = results.get("embeddings", [])
            metadatas = results.get("metadatas", [])
            documents = results.get("documents", [])
            ids = results.get("ids", [])
            visible = [i for i, metadata in enumerate(metadatas) if self._visible_metadata(metadata)]
            return {
                "embeddings": [embeddings[i] for i in visible] if embeddings is not None else [],
                "metadatas": [metadatas[i] for i in visible],
                "documents": [documents[i] for i in visible],
                "ids": [ids[i] for i in visible],
            }
        except Exception as e:
            logger.error(f"Error getting embeddings: {e}")
            return {"embeddings": [], "metadatas": [], "documents": [], "ids": []}

    @synchronized_index
    def delete_document(self, document_name: str) -> int:
        """Delete all chunks for a document. Returns count of deleted chunks."""
        deleted = 0
        active_store = self._get_active_store()
        configured_remote = VECTOR_STORE_BACKEND == "pgvector" or (
            VECTOR_STORE_BACKEND == "supabase" and SUPABASE_URL and SUPABASE_KEY
        )
        if not is_private_mode() and configured_remote and active_store is None:
            raise StorageOperationError("The remote index is unavailable. Reconnect it before deleting this document.")
        if active_store:
            try:
                deleted = active_store.delete_document(document_name)
            except Exception as e:
                logger.warning(f"{self.active_backend} delete_document failed: {e}")
                raise StorageOperationError("Document index deletion failed. The file and privacy record were retained; retry deletion.") from e

        if self.vectorstore is not None:
            try:
                results = self.vectorstore.get(include=["metadatas"])
                ids_to_delete = []
                metadatas = results.get("metadatas", [])
                ids = results.get("ids", [])

                for i, meta in enumerate(metadatas):
                    if meta and (os.path.basename(meta.get("source", "")) == document_name or meta.get("document_name") == document_name):
                        ids_to_delete.append(ids[i])

                if ids_to_delete:
                    self.vectorstore.delete(ids=ids_to_delete)
                    if deleted == 0:
                        deleted = len(ids_to_delete)
            except Exception as e:
                logger.error(f"Error deleting document from ChromaDB: {e}")
                raise StorageOperationError("Local index deletion failed. The file and privacy record were retained; retry deletion.") from e
        return deleted

    @synchronized_index
    def clear_all(self):
        """Delete all documents from the database."""
        active_store = self._get_active_store()
        if active_store:
            try:
                active_store.clear_all()
            except Exception as e:
                logger.warning(f"{self.active_backend} clear_all failed: {e}")

        if self.vectorstore is not None:
            try:
                results = self.vectorstore.get(include=[])
                ids = results.get("ids", [])
                if ids:
                    self.vectorstore.delete(ids=ids)
            except Exception as e:
                logger.error(f"Error clearing database: {e}")
                raise

    def store_visual_page(
        self,
        document_name: str,
        page_number: int,
        image_path: str,
        description: str,
        metadata: Dict[str, Any],
    ):
        """Store a visual page representation for multimodal retrieval."""
        doc = Document(
            page_content=f"[Visual Page Description - Page {page_number}]\n{description}",
            metadata={
                "source": metadata.get("source", ""),
                "page": page_number,
                "chunk_type": "visual_page",
                "image_path": image_path,
                "document_name": document_name,
                **{k: v for k, v in metadata.items() if k not in ("source", "page")},
            },
        )
        self.add_documents([doc])

    def store_table_chunk(
        self,
        document_name: str,
        page_number: int,
        table_text: str,
        table_metadata: Dict[str, Any],
    ):
        """Store a table as a dedicated retrieval chunk."""
        doc = Document(
            page_content=table_text,
            metadata={
                "source": table_metadata.get("source", ""),
                "page": page_number,
                "chunk_type": "table",
                "document_name": document_name,
                **{k: v for k, v in table_metadata.items() if k not in ("source", "page")},
            },
        )
        self.add_documents([doc])

    def store_figure_chunk(
        self,
        document_name: str,
        page_number: int,
        figure_text: str,
        figure_metadata: Dict[str, Any],
    ):
        """Store a figure/diagram description as a dedicated retrieval chunk."""
        doc = Document(
            page_content=figure_text,
            metadata={
                "source": figure_metadata.get("source", ""),
                "page": page_number,
                "chunk_type": "figure",
                "document_name": document_name,
                **{k: v for k, v in figure_metadata.items() if k not in ("source", "page")},
            },
        )
        self.add_documents([doc])


# Module-level singleton
db_manager = DatabaseManager()
