"""Failed persistence must be visible and leave retryable records intact."""
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

from fastapi.testclient import TestClient
from langchain_core.documents import Document
from backend import api, conversation_manager as conversations, privacy_manager
from backend.config import set_privacy_mode, set_request_privacy_mode
from backend.database import DatabaseManager
from backend.storage_errors import StorageOperationError
from backend.vectorstore.supabase_store import SupabaseVectorStore
from backend.vectorstore.pgvector_store import PGVectorStore


class PersistenceFailureTests(unittest.TestCase):
    def setUp(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.root = Path(self.stack.enter_context(tempfile.TemporaryDirectory()))
        self.history = self.root / "conversations.json"
        self.stack.enter_context(patch.object(conversations, "CONVERSATIONS_FILE", str(self.history)))
        self.stack.enter_context(patch.object(privacy_manager, "PRIVACY_MANIFEST_FILE", str(self.root / "privacy.json")))
        self.stack.enter_context(patch.object(api, "DATA_DIR", str(self.root)))
        self.ready = self.stack.enter_context(patch.object(api, "ensure_rag_ready", new_callable=AsyncMock))
        privacy_manager.set_file_privacy("manual.pdf", "normal")
        self.file = self.root / "manual.pdf"
        self.file.write_bytes(b"original document")
        conversations.save_document_conversation("manual.pdf", {"id": "original", "messages": []})
        self.client = TestClient(api.app)
        self.addCleanup(self.client.close)

    def tearDown(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")
        api.invalidate_documents_cache()

    def test_failed_remote_delete_retains_file_manifest_and_history_then_retries(self):
        manager = DatabaseManager()
        remote = Mock()
        remote.delete_document.side_effect = [RuntimeError("offline"), 2]
        with patch.object(api, "db_manager", manager), patch.object(manager, "_get_active_store", return_value=remote):
            response = self.client.delete("/documents/manual.pdf")
            self.assertEqual(response.status_code, 503)
            self.assertTrue(self.file.exists())
            self.assertEqual(privacy_manager.get_file_privacy("manual.pdf"), "normal")
            self.assertTrue(conversations.get_conversations_for_document("manual.pdf"))
            response = self.client.delete("/documents/manual.pdf")
            self.assertEqual(response.status_code, 200)
        self.assertFalse(self.file.exists())
        self.assertEqual(privacy_manager.get_file_privacy("manual.pdf"), "unknown")
        self.assertEqual(conversations.get_conversations_for_document("manual.pdf"), [])

    def test_failed_local_delete_is_not_success(self):
        manager = DatabaseManager()
        manager.vectorstore = Mock()
        manager.vectorstore.get.side_effect = RuntimeError("local storage failure")
        with patch.object(api, "db_manager", manager), \
             patch.object(manager, "_get_active_store", return_value=None), \
             patch("backend.database.VECTOR_STORE_BACKEND", "chroma"):
            self.assertEqual(self.client.delete("/documents/manual.pdf").status_code, 503)
        self.assertTrue(self.file.exists())
        self.assertEqual(privacy_manager.get_file_privacy("manual.pdf"), "normal")

    def test_configured_remote_offline_blocks_deletion(self):
        manager = DatabaseManager()
        with patch.object(manager, "_get_active_store", return_value=None), \
             patch("backend.database.VECTOR_STORE_BACKEND", "pgvector"):
            with self.assertRaises(StorageOperationError):
                manager.delete_document("manual.pdf")

    def test_remote_adapters_propagate_delete_errors(self):
        for cls in (SupabaseVectorStore, PGVectorStore):
            store = cls()
            with self.subTest(adapter=cls.__name__):
                with self.assertRaises(RuntimeError):
                    store.delete_document("manual.pdf")
        store = SupabaseVectorStore()
        store.is_connected = True
        store.client = Mock()
        store.client.table.return_value.delete.return_value.eq.return_value.execute.side_effect = RuntimeError("offline")
        with self.assertRaises(RuntimeError):
            store.delete_document("manual.pdf")

    def test_failed_conversation_save_returns_error_and_preserves_original(self):
        original = self.history.read_bytes()
        with patch.object(conversations.os, "replace", side_effect=OSError("disk full")):
            response = self.client.post("/documents/manual.pdf/conversations", json={"id": "new", "messages": []})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.history.read_bytes(), original)
        self.assertEqual(sorted(p.name for p in self.root.iterdir()), ["conversations.json", "manual.pdf", "privacy.json"])

    def test_corrupt_conversation_history_is_never_overwritten(self):
        for damaged in ('{broken', '[]', '{"manual.pdf": "not a session list"}'):
            self.history.write_text(damaged, encoding="utf-8")
            response = self.client.post("/documents/manual.pdf/conversations", json={"id": "new", "messages": []})
            self.assertEqual(response.status_code, 503)
            self.assertEqual(self.history.read_text(encoding="utf-8"), damaged)

    def test_invalid_upload_does_not_initialize_models(self):
        for name, expected in (("unsupported.exe", 400), ("bank_statement.pdf", 403)):
            response = self.client.post("/upload", files={"file": (name, b"fixture")})
            self.assertEqual(response.status_code, expected)
        response = self.client.post("/upload?privacy_mode=private", files={"file": ("manual.pdf", b"fixture")})
        self.assertEqual(response.status_code, 409)
        self.ready.assert_not_called()

    def test_history_deletion_removes_server_copy_and_preserves_other_mode(self):
        privacy_manager.set_file_privacy("private.pdf", "private")
        conversations.save_document_conversation("private.pdf", {"id": "private-session", "privacy_mode": "private", "messages": []})
        response = self.client.delete("/conversations?privacy_mode=normal")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(conversations.get_conversations_for_document("manual.pdf"), [])
        self.assertEqual(len(conversations.get_conversations_for_document("private.pdf")), 1)
        self.assertEqual(self.client.delete("/conversations?privacy_mode=private").status_code, 409)

    def test_failed_history_deletion_preserves_original(self):
        original = self.history.read_bytes()
        with patch.object(conversations.os, "replace", side_effect=OSError("disk full")):
            response = self.client.delete("/conversations?privacy_mode=normal")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.history.read_bytes(), original)

    def test_visual_coverage_is_available_after_upload(self):
        meta = {"source": str(self.file), "chunk_type": "text", "page": 0,
                "visual_analysis_enabled": True, "visual_analysis_eligible": 25,
                "visual_analysis_analyzed": 24, "visual_analysis_failed": 1}
        api.invalidate_documents_cache()
        with patch.object(api.db_manager, "get_all_documents_metadata", return_value=[meta]):
            response = self.client.get("/documents")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["visual_analysis"]["failed"], 1)

    def test_answer_warns_when_automatic_history_save_fails(self):
        chain = Mock()
        async def answer(inputs):
            yield "The pump runs at 24V."
        chain.astream = answer
        model = Mock()
        model.invoke.return_value = Mock(content="[]")
        evidence = Document(page_content="The pump runs at 24V.", metadata={"source": "manual.pdf"})
        with patch.object(api, "llm_instance", model), \
             patch.object(api, "qa_chain_technical", chain), \
             patch.object(api, "classify_query_type", return_value="factual"), \
             patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, return_value=[(evidence, 1.0)]), \
             patch.object(api, "DDGS") as web, \
             patch.object(api, "save_document_conversation", side_effect=StorageOperationError("disk failure")):
            web.return_value.text.return_value = []
            response = self.client.post("/chat", json={"query": "Explain the pump", "document": "manual.pdf"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("pump runs at 24V", response.text)
        self.assertIn("history was not saved", response.text)
