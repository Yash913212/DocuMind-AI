"""
tests/test_privacy_manager.py — Verification of Air-Gapped Private Mode,
Request-Scoped ContextVar Isolation, and Document Access Control.
"""

import os
import unittest

from backend.config import (
    get_privacy_mode,
    set_privacy_mode,
    is_private_mode,
    set_request_privacy_mode,
)
from backend.privacy_manager import is_document_allowed_in_current_mode, set_file_privacy, get_file_privacy


class TestPrivacyManager(unittest.TestCase):
    def setUp(self):
        # Reset to normal mode for each test
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    def tearDown(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    def test_global_mode_toggle(self):
        """Verify global server mode transitions."""
        self.assertEqual(get_privacy_mode(), "normal")
        self.assertFalse(is_private_mode())

        set_privacy_mode("private")
        self.assertEqual(get_privacy_mode(), "private")
        self.assertTrue(is_private_mode())
        self.assertEqual(os.environ.get("HF_HUB_OFFLINE"), "1")
        self.assertEqual(os.environ.get("TRANSFORMERS_OFFLINE"), "1")

        set_privacy_mode("normal")
        self.assertEqual(get_privacy_mode(), "normal")
        self.assertFalse(is_private_mode())

    def test_request_scoped_contextvar_isolation(self):
        """Verify request-scoped ContextVar overrides mode without corrupting global server default."""
        self.assertEqual(get_privacy_mode(), "normal")

        # Simulate request-local override
        set_request_privacy_mode("private")
        self.assertEqual(get_privacy_mode(), "private")
        self.assertTrue(is_private_mode())

        # Reset request-local override
        set_request_privacy_mode(None)
        self.assertEqual(get_privacy_mode(), "normal")
        self.assertFalse(is_private_mode())

    def test_document_mode_isolation(self):
        """Verify public mode documents are blocked when queried in private mode."""
        doc_name = "test_classified_spec.pdf"
        set_file_privacy(doc_name, "private")
        self.assertEqual(get_file_privacy(doc_name), "private")

        public_doc = "test_public_overview.pdf"
        set_file_privacy(public_doc, "normal")

        # In private mode: private allowed, public blocked
        set_privacy_mode("private")
        self.assertTrue(is_document_allowed_in_current_mode(doc_name))
        self.assertFalse(is_document_allowed_in_current_mode(public_doc))

        # In normal mode: public allowed
        set_privacy_mode("normal")
        self.assertTrue(is_document_allowed_in_current_mode(public_doc))


if __name__ == "__main__":
    unittest.main()

