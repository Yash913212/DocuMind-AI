import asyncio
import json
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

from fastapi.testclient import TestClient
from langchain_core.documents import Document

from backend import api, privacy_manager, conversation_manager
from backend.config import set_privacy_mode, set_request_privacy_mode, get_privacy_mode
from backend.ingestion.docling_loader import DoclingLoadResult
from backend.ingestion.processor import process_document, local_vision
from backend.mode_isolation import ModeIsolationMiddleware
from backend.sensitive_content import (
    PRIVATE_ONLY_MESSAGE, SensitiveContentError, contains_sensitive_content,
    require_safe_normal_content, screen_index_results,
)


class SensitiveContentTests(unittest.TestCase):
    def test_regional_private_records(self):
        for text in ["నా పిన్", "ఇంటి చిరునామా", "ఆధార్ నంబర్", "खाता संख्या", "வீட்டு முகவரி"]:
            self.assertTrue(contains_sensitive_content(text), text)
        self.assertFalse(contains_sensitive_content("నీటి పంపు ఒత్తిడి 25 బార్."))

    def setUp(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    def tearDown(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    def test_common_personal_records_and_secrets(self):
        for text in (
            "Bank statement for November", "Account number: 1234567890",
            "home_address: 10 Example Street", "rental agreement",
            "PASSWORD = sample-secret", "api_key: sample-secret",
            '"password": "sample-secret"', "password | sample-secret",
            "ghp_abcdefghijklmnopqrstuvwxyz123456",
            "-----BEGIN PRIVATE KEY-----", "4111 1111 1111 1111",
            "SSN 123-45-6789", "Aadhaar card", "ABCDE1234F",
            "What is my bank balance?", "show the password",
            "bank\u200b statement", "bank\nstatement",
            "పాస్వర్డ్: sample-secret", "బ్యాంకు ఖాతా సంఖ్య: 1234567890",
            "கடவுச்சொல்: sample-secret", "पासवर्ड: sample-secret",
            "密码: sample-secret",
        ):
            with self.subTest(text=text):
                self.assertTrue(contains_sensitive_content(text))
                with self.assertRaises(SensitiveContentError):
                    require_safe_normal_content(text)

    def test_general_engineering_documents_still_allowed(self):
        for text in ("A capacitor bank supplies 48V DC.", "Home automation controller manual",
                     "Password security best practices", "Operating voltage: 24V",
                     "తెలుగు భాషలో పత్రం", "నీటి పంపు ఒత్తిడి 25 బార్."):
            self.assertFalse(contains_sensitive_content(text))
            require_safe_normal_content(text)

    def test_private_content_is_allowed_and_vision_remains_local(self):
        set_privacy_mode("private")
        require_safe_normal_content("Bank statement; password: sample-secret")
        set_privacy_mode("normal")
        self.assertEqual(local_vision(get_privacy_mode), "private")
        self.assertEqual(get_privacy_mode(), "normal")

    def test_map_excludes_entire_restricted_documents(self):
        from backend.sensitive_content import screen_map_documents
        @screen_map_documents
        def rows():
            return dict(documents=["Intro", "Public data", "Bank statement"],
                        metadatas=[{"source": f} for f in ("a", "b", "a")],
                        embeddings=[[1], [2], [3]], ids=["1", "2", "3"])
        self.assertEqual(rows(), dict(documents=["Public data"], metadatas=[{"source": "b"}],
                                     embeddings=[[2]], ids=["2"], restricted=True))
        set_privacy_mode("private")
        self.assertEqual(len(rows()["documents"]), 3)

    def test_legacy_index_cannot_supply_sensitive_content_in_normal_mode(self):
        @screen_index_results
        def legacy():
            return [{"content": "Bank statement", "metadata": {}}]
        with self.assertRaises(SensitiveContentError):
            legacy()
        set_privacy_mode("private")
        self.assertEqual(len(legacy()), 1)


class PrivacyRouteTests(SensitiveContentTests):
    def setUp(self):
        super().setUp()
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.root = Path(self.stack.enter_context(tempfile.TemporaryDirectory()))
        self.stack.enter_context(patch.object(api, "DATA_DIR", str(self.root)))
        self.stack.enter_context(patch.object(privacy_manager, "PRIVACY_MANIFEST_FILE", str(self.root / "privacy.json")))
        self.stack.enter_context(patch.object(conversation_manager, "CONVERSATIONS_FILE", str(self.root / "conversations.json")))
        self.ready = self.stack.enter_context(patch.object(api, "ensure_rag_ready", new_callable=AsyncMock))
        self.model = self.stack.enter_context(patch.object(api, "llm_instance", Mock()))
        self.client = TestClient(api.app)
        self.addCleanup(self.client.close)
        privacy_manager.set_file_privacy("normal.pdf", "normal")
        privacy_manager.set_file_privacy("private.pdf", "private")

    def test_sensitive_query_and_history_refused_before_model_initialization(self):
        for payload in ({"query": "What is my bank account number?"},
                        {"query": "Summarize this", "history": [{"role": "user", "content": "password: example-secret"}]}):
            response = self.client.post("/chat", json=payload)
            self.assertEqual(response.status_code, 200)
            self.assertIn(PRIVATE_ONLY_MESSAGE, response.text)
            self.assertNotIn("example-secret", response.text)
        self.ready.assert_not_called()
        self.model.invoke.assert_not_called()

    def test_documents_cannot_be_moved_in_either_direction(self):
        for mode, name, destination in (("normal", "normal.pdf", "private"), ("private", "private.pdf", "normal")):
            set_privacy_mode(mode)
            response = self.client.post(f"/documents/{name}/privacy", json={"privacy_mode": destination})
            self.assertEqual(response.status_code, 403)
            self.assertEqual(privacy_manager.get_file_privacy(name), mode)
            with self.assertRaises(ValueError):
                privacy_manager.set_file_privacy(name, destination)

    def test_clear_preserves_other_workspace_files_and_history(self):
        for mode, active, hidden in (("normal", "normal.pdf", "private.pdf"), ("private", "private.pdf", "normal.pdf")):
            set_privacy_mode(mode)
            privacy_manager.set_file_privacy(active, mode)
            privacy_manager.set_file_privacy(hidden, "private" if mode == "normal" else "normal")
            (self.root / active).write_bytes(b"fixture")
            (self.root / hidden).write_bytes(b"fixture")
            conversation_manager.save_document_conversation(active, {"id": "active", "messages": []})
            conversation_manager.save_document_conversation(hidden, {"id": "hidden", "messages": []})
            with patch.object(api.db_manager, "delete_document", return_value=1) as delete:
                response = self.client.post("/clear")
                self.assertEqual(response.status_code, 200)
                delete.assert_called_once_with(active)
            self.assertFalse((self.root / active).exists())
            self.assertTrue((self.root / hidden).exists())
            self.assertEqual(conversation_manager.get_conversations_for_document(active), [])
            self.assertTrue(conversation_manager.get_conversations_for_document(hidden))
            self.assertNotEqual(privacy_manager.get_file_privacy(hidden), "unknown")

    def test_cross_mode_file_access_and_actions_are_denied(self):
        for mode, hidden in (("normal", "private.pdf"), ("private", "normal.pdf")):
            set_privacy_mode(mode)
            for path in (f"/files/{hidden}", f"/documents/{hidden}/pages/1", f"/documents/{hidden}/conversations"):
                with self.subTest(mode=mode, path=path):
                    self.assertEqual(self.client.get(path).status_code, 404)
            self.assertEqual(self.client.post("/quiz", json={"document": hidden}).status_code, 404)
            self.assertEqual(self.client.post("/chat", json={"query": "Explain this", "document": hidden}).status_code, 404)
            self.assertEqual(self.client.post("/compare", json={"doc_a": hidden, "doc_b": hidden}).status_code, 404)

    def test_no_document_evidence_declines_without_generation(self):
        with patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, return_value=[]), \
             patch.object(api, "classify_query_type", return_value="factual"), \
             patch.object(api, "qa_chain_technical") as chain, patch.object(api, "DDGS") as web:
            response = self.client.post("/chat", json={"query": "Describe the pump", "document": "normal.pdf"})
        self.assertIn("couldn't find a supporting passage", response.text)
        chain.astream.assert_not_called()
        web.assert_not_called()

    def test_private_sensitive_question_reaches_private_processing(self):
        set_privacy_mode("private")
        chain = Mock()
        async def answer(inputs):
            yield "The provided details do not include an account balance."
        chain.astream = answer
        evidence = Document(page_content="Bank statement for May.", metadata={"source": "private.pdf"})
        with patch.object(api, "resolve_target_document", return_value="private.pdf"), \
             patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, return_value=[(evidence, 1.0)]) as retrieve, \
             patch.object(api, "qa_chain_technical", chain), \
             patch.object(api, "save_document_conversation"), \
             patch.object(api, "classify_query_type", return_value="factual"):
            response = self.client.post("/chat", json={"query": "What is my bank balance?", "document": "private.pdf", "privacy_mode": "private"})
            self.assertEqual(response.status_code, 200)
            retrieve.assert_awaited_once()
            self.assertNotIn(PRIVATE_ONLY_MESSAGE, response.text)
            self.assertIn("do not include an account balance", response.text)
            self.assertEqual(response.headers["cache-control"], "no-store")

    def test_pasted_personal_information_can_be_processed_privately_without_files(self):
        set_privacy_mode("private")
        captured = []
        chain = Mock()
        async def answer(inputs):
            captured.append(inputs)
            yield "Your supplied bank statement shows a balance of 100."
        chain.astream = answer
        with patch.object(api, "get_documents_for_mode", return_value=[]), \
             patch.object(api, "resolve_target_document", return_value=None), \
             patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, return_value=[]), \
             patch.object(api, "qa_chain_technical", chain), \
             patch.object(api, "classify_query_type", return_value="factual"), \
             patch.object(api, "DDGS") as web:
            response = self.client.post("/chat", json={"query": "My bank statement says balance 100. Explain it.", "privacy_mode": "private"})
        self.assertIn("shows a balance of 100", response.text)
        self.assertIn("balance 100", captured[0]["context"][0].page_content)
        web.assert_not_called()

    def test_sensitive_search_and_analysis_refused(self):
        self.assertEqual(self.client.get("/search", params={"q": "my password"}).status_code, 403)
        self.assertEqual(self.client.post("/nlp/analyze", json={"text": "password: example-secret"}).status_code, 403)
        self.ready.assert_not_called()

    def test_private_summary_followup_uses_pasted_information(self):
        set_privacy_mode("private")
        captured = []
        chain = Mock()
        async def answer(inputs):
            captured.append(inputs)
            yield "The provided balance is 100."
        chain.astream = answer
        with patch.object(api, "get_documents_for_mode", return_value=[]), \
             patch.object(api, "resolve_target_document", return_value=None), \
             patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, return_value=[]), \
             patch.object(api, "qa_chain_technical", chain), \
             patch.object(api, "indexed_names", return_value=[]) as inventory:
            response = self.client.post("/chat", json={
                "query": "Summarize", "privacy_mode": "private",
                "history": [{"role": "user", "content": "My bank statement balance is 100."}],
            })
        self.assertIn("provided balance is 100", response.text)
        self.assertIn("balance is 100", captured[0]["context"][0].page_content)
        inventory.assert_not_called()

    def test_private_inventory_uses_the_catalog_even_with_prior_personal_information(self):
        set_privacy_mode("private")
        with patch.object(api, "resolve_target_document", return_value=None), \
             patch.object(api, "indexed_names", return_value=["private.pdf"]) as inventory, \
             patch.object(api, "classify_query_type") as classify:
            for history in ([], [{"role": "user", "content": "My balance is 100."}]):
                response = self.client.post("/chat", json={
                    "query": "What are the documents?", "privacy_mode": "private", "history": history,
                })
                self.assertEqual(response.status_code, 200)
                self.assertIn("private.pdf", response.text)
                self.assertIn('"query_type": "inventory"', response.text)
                self.assertNotIn("normal.pdf", response.text)
                self.assertEqual(response.headers["cache-control"], "no-store")
            self.assertEqual(inventory.call_count, 2)
            classify.assert_not_called()
            self.model.invoke.assert_not_called()

    def test_private_summary_without_pasted_history_uses_the_catalog(self):
        set_privacy_mode("private")
        with patch.object(api, "resolve_target_document", return_value=None), \
             patch.object(api, "indexed_names", return_value=[]) as inventory:
            response = self.client.post("/chat", json={"query": "Summarize", "privacy_mode": "private"})
        inventory.assert_called_once()
        self.assertIn("no indexed documents", response.text)

    def test_stalled_followups_are_cancelled_and_the_answer_finishes(self):
        set_privacy_mode("private")
        cancelled = []

        async def stalled_followups(prompt):
            try:
                await asyncio.Event().wait()
            finally:
                cancelled.append(True)

        async def answer(inputs):
            yield "The supplied balance is 100."

        chain = Mock()
        chain.astream = answer
        self.model.ainvoke = AsyncMock(side_effect=stalled_followups)
        with patch.object(api, "FOLLOWUP_TIMEOUT_SECONDS", 0.01), \
             patch.object(api, "resolve_target_document", return_value=None), \
             patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, return_value=[]), \
             patch.object(api, "qa_chain_technical", chain), \
             patch.object(api, "classify_query_type", return_value="factual"):
            response = self.client.post("/chat", json={"query": "My balance is 100. Explain it.", "privacy_mode": "private"})
        self.assertEqual(cancelled, [True])
        events = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]
        self.assertIn("supplied balance is 100", response.text)
        self.assertEqual(events[-1]["type"], "end")
        self.assertEqual(events[-1]["suggestions"], ["Can you elaborate?", "What are the key takeaways?", "Tell me more."])
        self.model.ainvoke.assert_awaited_once()

    def test_mode_conflict_has_cors_headers(self):
        self.client.get("/mode")  # Build the ASGI middleware stack.
        layer = api.app.middleware_stack
        while not isinstance(layer, ModeIsolationMiddleware):
            layer = layer.app
        layer.active += 1
        try:
            response = self.client.post("/mode", json={"mode": "private"}, headers={"Origin": api.CORS_ORIGINS[0]})
        finally:
            layer.active -= 1
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.headers.get("access-control-allow-origin"), api.CORS_ORIGINS[0])

    def test_library_graph_uses_filtered_rows_without_a_second_unscoped_read(self):
        rows = dict(ids=[], documents=[], metadatas=[], embeddings=[], restricted=True)
        with patch("backend.knowledge_graph._GRAPH_CACHE", {}), \
             patch.object(api.db_manager, "get_all_with_embeddings", return_value=rows), \
             patch.object(api.db_manager, "get_all_chunks", side_effect=SensitiveContentError()) as unsafe:
            response = self.client.get("/knowledge-graph")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"nodes": [], "edges": [], "restricted": True})
        unsafe.assert_not_called()

    def test_legacy_sensitive_retrieval_never_falls_back_to_web(self):
        with patch.object(api, "classify_query_type", return_value="factual"), \
             patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, side_effect=SensitiveContentError()), \
             patch.object(api, "DDGS") as web:
            response = self.client.post("/chat", json={"query": "Explain this record", "document": "normal.pdf"})
            self.assertEqual(response.status_code, 403)
            self.assertIn("Private mode", response.json()["detail"])
            web.assert_not_called()


class PipelinePrivacyTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    async def asyncTearDown(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    async def test_sensitive_extraction_stops_before_vision_and_storage(self):
        result = DoclingLoadResult(chunks=[Document(page_content="Bank statement, account number: 123456789")])
        store = Mock()
        with patch("backend.ingestion.processor.load_with_docling", return_value=result), \
             patch("backend.ingestion.processor._process_visual_pages", new_callable=AsyncMock) as vision:
            events = [json.loads(event[6:]) async for event in process_document("unused.pdf", "manual.pdf", asyncio.Lock(), store)]
        self.assertEqual(events[-1]["code"], "private_mode_required")
        self.assertNotIn("123456789", str(events))
        vision.assert_not_called()
        store.assert_not_called()

    async def test_document_search_does_not_screen_unrelated_documents(self):
        from backend.retrieval.hybrid import HybridRetriever
        chunks = [{"content": "Pump operating voltage 24V", "metadata": {"source": "manual.pdf"}}]
        with patch("backend.retrieval.hybrid.db_manager.get_document_chunks", return_value=chunks) as selected, \
             patch("backend.retrieval.hybrid.db_manager.get_all_chunks", side_effect=SensitiveContentError()) as all_chunks, \
             patch("backend.privacy_manager.is_document_allowed_in_current_mode", return_value=True):
            result = await HybridRetriever()._lexical_retrieval("operating voltage", 5, {"source": "manual.pdf"})
        self.assertTrue(result)
        selected.assert_called_once_with("manual.pdf")
        all_chunks.assert_not_called()

    async def test_private_extraction_indexes_sensitive_content(self):
        set_privacy_mode("private")
        result = DoclingLoadResult(chunks=[Document(page_content="Bank statement, account number: 123456789")])
        store = Mock()
        with patch("backend.ingestion.processor.load_with_docling", return_value=result):
            events = [json.loads(event[6:]) async for event in process_document("unused.pdf", "statement.pdf", asyncio.Lock(), store)]
        self.assertEqual(events[-1]["type"], "done")
        store.assert_called_once()

    async def test_unreadable_image_is_not_sent_to_vision(self):
        with patch("backend.ingestion.processor.extract_image_text_with_docling", return_value=""), \
             patch("backend.ingestion.processor.describe_image") as vision:
            events = [json.loads(event[6:]) async for event in process_document("unused.png", "scan.png", asyncio.Lock(), Mock())]
        self.assertEqual(events[-1]["code"], "private_mode_required")
        vision.assert_not_called()

    async def test_mode_switch_waits_until_stream_is_finished(self):
        streaming = asyncio.Event()
        finish = asyncio.Event()
        async def app(scope, receive, send):
            await send({"type": "http.response.start", "status": 200, "headers": []})
            streaming.set()
            await finish.wait()
            self.assertEqual(get_privacy_mode(), "normal")
            await send({"type": "http.response.body", "body": b"done"})
        middleware = ModeIsolationMiddleware(app)
        send = AsyncMock()
        running = asyncio.create_task(middleware({"type": "http", "path": "/upload", "method": "POST"}, AsyncMock(), send))
        await streaming.wait()
        blocked = AsyncMock()
        await middleware({"type": "http", "path": "/mode", "method": "POST"}, AsyncMock(), blocked)
        self.assertEqual(blocked.call_args_list[0].args[0]["status"], 409)
        finish.set()
        await running
        self.assertEqual(middleware.active, 0)
