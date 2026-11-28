"""
tests/test_runtime_storage.py — Verification of automatic data directory and
manifest initialization under fresh-clone and cross-platform conditions.
"""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import api, config, conversation_manager, privacy_manager


class TestRuntimeStorageInitialization(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_dir.name)
        self.data_dir = self.root / "fresh_data"
        self.privacy_file = self.data_dir / ".file_privacy.json"
        self.conversations_file = self.data_dir / ".document_conversations.json"

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_initializes_missing_data_dir_and_json_files(self):
        """Fresh-clone startup creates data/, subdirectories, and empty {} JSON manifests."""
        self.assertFalse(self.data_dir.exists())

        with (
            patch.object(api, "DATA_DIR", str(self.data_dir)),
            patch.object(privacy_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(privacy_manager, "PRIVACY_MANIFEST_FILE", str(self.privacy_file)),
            patch.object(conversation_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(conversation_manager, "CONVERSATIONS_FILE", str(self.conversations_file)),
        ):
            api.ensure_runtime_storage()

            self.assertTrue(self.data_dir.is_dir())
            self.assertTrue((self.data_dir / "page_images").is_dir())
            self.assertTrue((self.data_dir / "extracted_images").is_dir())
            self.assertTrue(self.privacy_file.is_file())
            self.assertTrue(self.conversations_file.is_file())
            self.assertEqual(json.loads(self.privacy_file.read_text(encoding="utf-8")), {})
            self.assertEqual(json.loads(self.conversations_file.read_text(encoding="utf-8")), {})

            # Loading helpers also work cleanly on freshly initialized manifests
            self.assertEqual(privacy_manager.get_documents_for_mode("normal"), [])
            self.assertEqual(conversation_manager.get_conversations_for_document("manual.pdf"), [])

    def test_does_not_overwrite_existing_privacy_and_conversations(self):
        """Initialization preserves existing privacy settings and conversation history."""
        self.data_dir.mkdir(parents=True, exist_ok=True)
        existing_privacy = {"secret.pdf": "private", "public.pdf": "normal"}
        existing_convs = {
            "secret.pdf": [
                {
                    "id": "doc_secret.pdf",
                    "title": "Chat with secret.pdf",
                    "document": "secret.pdf",
                    "privacy_mode": "private",
                    "updatedAt": "2026-11-28T10:00:00",
                    "messages": [{"role": "user", "content": "Keep this history"}],
                    "user_query_count": 1,
                }
            ]
        }
        self.privacy_file.write_text(json.dumps(existing_privacy), encoding="utf-8")
        self.conversations_file.write_text(json.dumps(existing_convs), encoding="utf-8")

        with (
            patch.object(api, "DATA_DIR", str(self.data_dir)),
            patch.object(privacy_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(privacy_manager, "PRIVACY_MANIFEST_FILE", str(self.privacy_file)),
            patch.object(conversation_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(conversation_manager, "CONVERSATIONS_FILE", str(self.conversations_file)),
        ):
            api.ensure_runtime_storage()

            self.assertEqual(json.loads(self.privacy_file.read_text(encoding="utf-8")), existing_privacy)
            self.assertEqual(json.loads(self.conversations_file.read_text(encoding="utf-8")), existing_convs)
            self.assertEqual(privacy_manager.get_file_privacy("secret.pdf"), "private")
            convs = conversation_manager.get_conversations_for_document("secret.pdf")
            self.assertEqual(len(convs), 1)
            self.assertEqual(convs[0]["messages"][0]["content"], "Keep this history")

    def test_save_creates_missing_directory_and_persists_data(self):
        """Saving privacy or conversation data succeeds even if data/ does not yet exist."""
        self.assertFalse(self.data_dir.exists())

        with (
            patch.object(privacy_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(privacy_manager, "PRIVACY_MANIFEST_FILE", str(self.privacy_file)),
            patch.object(conversation_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(conversation_manager, "CONVERSATIONS_FILE", str(self.conversations_file)),
        ):
            privacy_manager.set_file_privacy("pump_manual.pdf", "private")
            conversation_manager.save_document_conversation(
                "pump_manual.pdf",
                {
                    "id": "doc_pump_manual.pdf",
                    "messages": [{"role": "user", "content": "Rated pressure?"}],
                    "updatedAt": "2026-11-28T12:00:00",
                },
            )

            self.assertEqual(json.loads(self.privacy_file.read_text(encoding="utf-8")), {"pump_manual.pdf": "private"})
            saved_convs = json.loads(self.conversations_file.read_text(encoding="utf-8"))
            self.assertIn("pump_manual.pdf", saved_convs)
            self.assertEqual(saved_convs["pump_manual.pdf"][0]["privacy_mode"], "private")

    def test_lifespan_and_clear_initialize_missing_files(self):
        """FastAPI startup lifespan and POST /clear leave empty JSON manifests in place."""
        with (
            patch.object(api, "DATA_DIR", str(self.data_dir)),
            patch.object(api, "PAGE_IMAGES_DIR", str(self.data_dir / "page_images")),
            patch.object(privacy_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(privacy_manager, "PRIVACY_MANIFEST_FILE", str(self.privacy_file)),
            patch.object(conversation_manager, "DATA_DIR", str(self.data_dir)),
            patch.object(conversation_manager, "CONVERSATIONS_FILE", str(self.conversations_file)),
            patch.object(api, "init_rag_pipeline", side_effect=api.ensure_runtime_storage),
            patch.object(api, "ensure_rag_ready", return_value=None),
            patch.object(api.db_manager, "clear_all", return_value=None),
        ):
            with TestClient(api.app) as client:
                self.assertTrue(self.privacy_file.is_file())
                self.assertTrue(self.conversations_file.is_file())

                resp = client.post("/clear")
                self.assertEqual(resp.status_code, 200)
                self.assertTrue(self.privacy_file.is_file())
                self.assertTrue(self.conversations_file.is_file())
                self.assertEqual(json.loads(self.privacy_file.read_text(encoding="utf-8")), {})
                self.assertEqual(json.loads(self.conversations_file.read_text(encoding="utf-8")), {})

    def test_resolve_data_dir_anchors_relative_paths_to_project_root(self):
        """Relative DATA_DIR values resolve cleanly against PROJECT_ROOT across CWDs."""
        with patch.dict(os.environ, {"DATA_DIR": "./custom_data"}):
            resolved = config._resolve_data_dir()
            self.assertEqual(resolved, str((config.PROJECT_ROOT / "custom_data").resolve()))


if __name__ == "__main__":
    unittest.main()
