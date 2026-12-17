import unittest
from unittest.mock import AsyncMock, call, patch

from fastapi.testclient import TestClient
from backend import api
from backend.config import set_privacy_mode, set_request_privacy_mode


class ComparisonAPITests(unittest.TestCase):
    def setUp(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")
        self.client = TestClient(api.app)
        self.addCleanup(self.client.close)
        registered = patch.object(api, "registered_document", side_effect=lambda name: name)
        registered.start()
        self.addCleanup(registered.stop)

    def tearDown(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    def compare(self, **extra):
        return self.client.post("/compare", json={"doc_a": "a.pdf", "doc_b": "b.pdf", **extra})

    def test_comparison_does_not_need_a_generation_model(self):
        chunks = [{"content": "Protect the cooling fan during maintenance.", "metadata": {"page": 2}}]
        with patch.object(api.db_manager, "get_document_chunks", return_value=chunks) as read, \
             patch.object(api, "ensure_rag_ready", new_callable=AsyncMock) as ready, \
             patch("backend.comparison.create_llm_instance") as model:
            response = self.compare(privacy_mode="normal")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["relationship"], "matching")
        self.assertEqual(response.json()["content_a"][0]["page"], 3)
        ready.assert_not_called()
        model.assert_not_called()
        self.assertEqual(read.call_args_list, [call("a.pdf"), call("b.pdf")])

    def test_stale_workspace_mode_is_rejected_before_reading_content(self):
        with patch.object(api.db_manager, "get_document_chunks") as read:
            response = self.compare(privacy_mode="private")
        self.assertEqual(response.status_code, 409)
        read.assert_not_called()

    def test_sensitive_content_remains_private_only(self):
        chunks = [{"content": "password: example-secret", "metadata": {"page": 0}}]
        with patch.object(api.db_manager, "get_document_chunks", return_value=chunks):
            response = self.compare(privacy_mode="normal")
            self.assertEqual(response.status_code, 403)
            self.assertNotIn("example-secret", response.text)
            set_privacy_mode("private")
            response = self.compare(privacy_mode="private")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["relationship"], "matching")

    def test_same_file_is_rejected(self):
        response = self.compare(doc_b="a.pdf")
        self.assertEqual(response.status_code, 400)
