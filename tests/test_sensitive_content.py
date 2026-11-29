import asyncio
import json
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

from fastapi.testclient import TestClient
from langchain_core.documents import Document

from backend import api, privacy_manager
from backend.config import set_privacy_mode, set_request_privacy_mode, get_privacy_mode
from backend.ingestion.docling_loader import DoclingLoadResult
from backend.ingestion.processor import process_document, local_vision
from backend.mode_isolation import ModeIsolationMiddleware
from backend.sensitive_content import (
    PRIVATE_ONLY_MESSAGE, SensitiveContentError, contains_sensitive_content,
    require_safe_normal_content, screen_index_results,
)


class SensitiveContentTests(unittest.TestCase):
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
            "-----BEGIN PRIVATE KEY-----", "4111 1111 1111 1111",
            "SSN 123-45-6789", "Aadhaar card", "ABCDE1234F",
            "What is my bank balance?", "show the password",
            "bank\u200b statement", "bank\nstatement",
        ):
            with self.subTest(text=text):
                self.assertTrue(contains_sensitive_content(text))
                with self.assertRaises(SensitiveContentError):
                    require_safe_normal_content(text)

    def test_general_engineering_documents_still_allowed(self):
        for text in ("A capacitor bank supplies 48V DC.", "Home automation controller manual",
                     "Password security best practices", "Operating voltage: 24V"):
            self.assertFalse(contains_sensitive_content(text))
            require_safe_normal_content(text)

    def test_private_content_is_allowed_and_vision_remains_local(self):
        set_privacy_mode("private")
        require_safe_normal_content("Bank statement; password: sample-secret")
        set_privacy_mode("normal")
        self.assertEqual(local_vision(get_privacy_mode), "private")
        self.assertEqual(get_privacy_mode(), "normal")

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

    def test_cross_mode_file_access_and_actions_are_denied(self):
        for mode, hidden in (("normal", "private.pdf"), ("private", "normal.pdf")):
            set_privacy_mode(mode)
            for path in (f"/files/{hidden}", f"/documents/{hidden}/pages/1", f"/documents/{hidden}/conversations"):
                with self.subTest(mode=mode, path=path):
                    self.assertEqual(self.client.get(path).status_code, 404)
            self.assertEqual(self.client.post("/quiz", json={"document": hidden}).status_code, 404)
            self.assertEqual(self.client.post("/chat", json={"query": "Explain this", "document": hidden}).status_code, 404)
            self.assertEqual(self.client.post("/compare", json={"doc_a": hidden, "doc_b": hidden}).status_code, 404)

    def test_private_sensitive_question_reaches_private_processing(self):
        set_privacy_mode("private")
        with patch.object(api, "resolve_target_document", return_value="private.pdf"), \
             patch.object(api.hybrid_retriever, "retrieve", new_callable=AsyncMock, return_value=[]) as retrieve, \
             patch.object(api, "classify_query_type", return_value="factual"):
            response = self.client.post("/chat", json={"query": "What is my bank balance?", "document": "private.pdf", "privacy_mode": "private"})
            self.assertEqual(response.status_code, 200)
            retrieve.assert_awaited_once()
            self.assertNotIn(PRIVATE_ONLY_MESSAGE, response.text)
            self.assertEqual(response.headers["cache-control"], "no-store")

    def test_sensitive_search_and_analysis_refused(self):
        self.assertEqual(self.client.get("/search", params={"q": "my password"}).status_code, 403)
        self.assertEqual(self.client.post("/nlp/analyze", json={"text": "password: example-secret"}).status_code, 403)
        self.ready.assert_not_called()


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
