"""Exercise staged publication through HTTP with a real temporary Chroma index."""
import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from langchain_chroma import Chroma
from backend import api
from backend.config import set_privacy_mode, set_request_privacy_mode
from backend.database import DatabaseManager


class LocalEmbeddings:
    def embed_documents(self, texts):
        return [[float(len(text)), 1.0, 0.5] for text in texts]

    def embed_query(self, text):
        return self.embed_documents([text])[0]


class UploadRevisionTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.manager = DatabaseManager()
        self.manager.embedding = LocalEmbeddings()
        self.manager.vectorstore = Chroma(
            collection_name="revision_tests", embedding_function=self.manager.embedding,
        )
        self.manager._initialized = True
        self.manager.active_backend = "chroma"
        self.patches = [
            patch.object(api, "DATA_DIR", str(self.root)),
            patch("backend.privacy_manager.PRIVACY_MANIFEST_FILE", str(self.root / "privacy.json")),
            patch("backend.privacy_manager.DATA_DIR", str(self.root)),
            patch.object(api, "db_manager", self.manager),
            patch.object(api, "ensure_rag_ready", return_value=None),
            patch.object(api, "upload_lock", asyncio.Lock()),
            patch("backend.ingestion.pdf_processor.PAGE_IMAGES_DIR", str(self.root)),
            patch("backend.ingestion.pdf_processor.EXTRACTED_IMAGES_DIR", str(self.root)),
        ]
        for active_patch in self.patches:
            active_patch.start()
        self.client = TestClient(api.app)
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    def tearDown(self):
        self.client.close()
        for active_patch in reversed(self.patches):
            active_patch.stop()
        set_request_privacy_mode(None)
        set_privacy_mode("normal")
        api.active_uploads.clear()
        self.manager.vectorstore.delete_collection()
        self.temporary.cleanup()

    def upload(self, contents, name="manual.txt", media_type="text/plain"):
        response = self.client.post("/upload", files={"file": (name, contents, media_type)})
        self.assertEqual(response.status_code, 200)
        return [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]

    def text(self):
        return self.manager.vectorstore.get(include=["documents"])["documents"]

    def test_revision_replaces_old_chunks_in_both_modes(self):
        for mode in ("normal", "private"):
            set_privacy_mode(mode)
            # Each iteration replaces the same original within its workspace.
            with patch("backend.privacy_manager.get_privacy_mode", return_value=mode):
                self.manager.vectorstore._collection.delete(where={"document_name": "manual.txt"})
                (self.root / "manual.txt").unlink(missing_ok=True)
                # This is a fresh upload in the next workspace, not a mode move.
                api.delete_file_privacy("manual.txt")
                self.assertEqual(self.upload(b"The delay is 14 seconds.")[-1]["type"], "done")
                self.assertEqual(self.upload(b"The delay is 27 seconds.")[-1]["type"], "done")
                self.assertEqual(self.text(), ["The delay is 27 seconds."])
                self.assertEqual((self.root / "manual.txt").read_text(), "The delay is 27 seconds.")

    def test_empty_replacement_preserves_original(self):
        self.upload(b"The delay is 14 seconds.")
        self.assertEqual(self.upload(b"")[-1]["type"], "error")
        self.assertEqual(self.text(), ["The delay is 14 seconds."])
        self.assertEqual((self.root / "manual.txt").read_text(), "The delay is 14 seconds.")

    def test_sensitive_upload_is_not_published_in_normal_mode(self):
        events = self.upload(b"Bank statement. Account number: 123456789.", "personal.txt")
        self.assertEqual(events[-1]["code"], "private_mode_required")
        self.assertFalse((self.root / "personal.txt").exists())
        self.assertEqual(self.text(), [])
        self.assertEqual(api.get_file_privacy("personal.txt"), "unknown")
        self.assertNotIn("123456789", str(events))

    def test_sensitive_replacement_preserves_safe_revision(self):
        self.upload(b"The delay is 14 seconds.")
        events = self.upload(b"Bank statement. Account number: 123456789.")
        self.assertEqual(events[-1]["code"], "private_mode_required")
        self.assertEqual(self.text(), ["The delay is 14 seconds."])
        self.assertEqual((self.root / "manual.txt").read_text(), "The delay is 14 seconds.")

    def test_sensitive_private_upload_remains_in_private_workspace(self):
        set_privacy_mode("private")
        events = self.upload(b"Bank statement. Account number: 123456789.", "personal.txt")
        self.assertEqual(events[-1]["type"], "done")
        self.assertTrue(self.manager.get_document_chunks("personal.txt"))
        set_privacy_mode("normal")
        self.assertEqual(self.manager.get_document_chunks("personal.txt"), [])
        self.assertEqual(self.client.get("/files/personal.txt").status_code, 404)

    def test_replacement_removes_legacy_duplicate_chunks(self):
        from langchain_core.documents import Document

        self.upload(b"The delay is 14 seconds.")
        self.manager.vectorstore.add_documents([
            Document(page_content="An older duplicate says 9 seconds.", metadata={
                "source": str(self.root / "manual.txt"), "document_name": "manual.txt",
            })
        ])
        self.assertEqual(self.upload(b"The delay is 27 seconds.")[-1]["type"], "done")
        self.assertEqual(self.text(), ["The delay is 27 seconds."])

    def test_file_publication_failure_rolls_back_index(self):
        self.upload(b"The delay is 14 seconds.")
        original_replace = __import__("os").replace

        def fail_publication(source, target):
            if str(target) == str(self.root / "manual.txt"):
                raise OSError("Simulated file publication failure")
            return original_replace(source, target)

        with patch("backend.database.os.replace", side_effect=fail_publication):
            self.assertEqual(self.upload(b"The delay is 27 seconds.")[-1]["type"], "error")
        self.assertEqual(self.text(), ["The delay is 14 seconds."])

    def test_partial_remote_write_is_compensated(self):
        self.upload(b"The delay is 14 seconds.")
        remote = Mock()
        remote.get_document_chunks.return_value = []
        remote.add_documents.side_effect = RuntimeError("Remote write interrupted")
        with patch.object(self.manager, "_get_active_store", return_value=remote):
            self.assertEqual(self.upload(b"The delay is 27 seconds.")[-1]["type"], "error")
        remote.delete_ids.assert_called_once()
        self.assertEqual(self.text(), ["The delay is 14 seconds."])
        self.assertEqual((self.root / "manual.txt").read_text(), "The delay is 14 seconds.")

    def test_failure_after_file_replace_restores_original(self):
        self.upload(b"The delay is 14 seconds.")
        collection = self.manager.vectorstore._collection
        delete = collection.delete
        calls = 0

        def fail_once(*args, **kwargs):
            nonlocal calls
            calls += 1
            if calls == 1:
                raise RuntimeError("Simulated index commit failure")
            return delete(*args, **kwargs)

        with patch.object(collection, "delete", side_effect=fail_once):
            self.assertEqual(self.upload(b"The delay is 27 seconds.")[-1]["type"], "error")
        self.assertEqual(self.text(), ["The delay is 14 seconds."])
        self.assertEqual((self.root / "manual.txt").read_text(), "The delay is 14 seconds.")

    def test_pdf_revision_and_page_preview(self):
        import pymupdf

        def pdf_bytes(delay):
            with pymupdf.open() as document:
                document.new_page().insert_text((60, 72), f"The indicator delay is {delay} seconds.")
                return document.tobytes()

        self.assertEqual(self.upload(pdf_bytes(14), "manual.pdf", "application/pdf")[-1]["type"], "done")
        self.assertEqual(self.upload(pdf_bytes(27), "manual.pdf", "application/pdf")[-1]["type"], "done")
        chunks = self.manager.get_document_chunks("manual.pdf")
        self.assertEqual(len(chunks), 1)
        self.assertIn("27 seconds", chunks[0]["content"])
        self.assertNotIn("14 seconds", chunks[0]["content"])
        response = self.client.get("/documents/manual.pdf/pages/1")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"], "image/png")

    def test_large_pdf_is_extracted_and_published(self):
        import os
        import pymupdf

        # An incompressible attachment produces a valid large PDF without
        # depending on an external fixture or making OCR dominate this test.
        with pymupdf.open() as document:
            document.new_page().insert_text((60, 72), "Large manual operating voltage: 48V DC.")
            document.embfile_add("appendix.bin", os.urandom(19 * 1024 * 1024))
            content = document.tobytes()
        self.assertGreater(len(content), 19 * 1024 * 1024)
        self.assertLess(len(content), 20 * 1024 * 1024)
        events = self.upload(content, "large-manual.pdf", "application/pdf")
        self.assertEqual(events[-1]["type"], "done")
        self.assertTrue(any(event.get("phase") == "saving" for event in events))
        self.assertIn("48V DC", " ".join(self.text()))
        self.assertEqual((self.root / "large-manual.pdf").stat().st_size, len(content))

    def test_remote_retirement_failure_restores_original(self):
        self.upload(b"The delay is 14 seconds.")
        original = self.manager.get_document_chunks("manual.txt")
        remote = Mock()
        remote.get_document_chunks.return_value = original
        remote.delete_ids.side_effect = [RuntimeError("Remote retirement failed"), None]
        with patch.object(self.manager, "_get_active_store", return_value=remote):
            self.assertEqual(self.upload(b"The delay is 27 seconds.")[-1]["type"], "error")
        self.assertEqual(remote.add_documents.call_count, 2)
        self.assertEqual(self.text(), ["The delay is 14 seconds."])
        self.assertEqual((self.root / "manual.txt").read_text(), "The delay is 14 seconds.")
