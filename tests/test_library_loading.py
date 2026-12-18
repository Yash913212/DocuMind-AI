import asyncio
import threading
import unittest
from unittest.mock import Mock, patch

from backend import api


class LibraryLoadingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        api.invalidate_documents_cache()
        self.addCleanup(api.invalidate_documents_cache)

    def test_map_omits_vectors_and_screens_whole_files_after_mode_filter(self):
        store = Mock()
        store.get_all_chunks.return_value = [
            {"id": i, "content": content, "metadata": {"source": name}}
            for i, (name, content) in enumerate([
                ("allowed.txt", "Pump P-101"), ("other-mode.txt", "Other workspace"),
                ("restricted.txt", "Ordinary paragraph"), ("restricted.txt", "Bank statement"),
            ])
        ]
        with patch.object(api.db_manager, "_get_active_store", return_value=store), \
             patch("backend.privacy_manager.get_documents_for_mode", return_value=["allowed.txt", "restricted.txt"]), \
             patch("backend.sensitive_content.is_private_mode", return_value=False):
            data = api.db_manager.get_all_with_embeddings(include_embeddings=False)
        store.get_all_with_embeddings.assert_not_called()
        self.assertEqual(data["ids"], [0])
        self.assertEqual(data["documents"], ["Pump P-101"])
        self.assertTrue(data["restricted"])

    async def test_parallel_requests_and_cancellation_share_a_single_read(self):
        started = asyncio.Event()
        release = threading.Event()
        loop = asyncio.get_running_loop()

        def load(mode):
            loop.call_soon_threadsafe(started.set)
            release.wait(3)
            return {"file": mode}

        with patch.object(api, "_build_document_index", side_effect=load) as read:
            first = asyncio.create_task(api._document_index("normal"))
            await started.wait()
            second = asyncio.create_task(api._document_index("normal"))
            first.cancel()
            release.set()
            with self.assertRaises(asyncio.CancelledError):
                await first
            self.assertEqual(await second, {"file": "normal"})
            read.assert_called_once_with("normal")
            self.assertEqual(await api._document_index("private"), {"file": "private"})

    async def test_mutation_during_load_discards_obsolete_results(self):
        release = threading.Event()
        started = asyncio.Event()
        loop = asyncio.get_running_loop()

        def read(mode):
            loop.call_soon_threadsafe(started.set)
            release.wait(3)
            return {"old": {}}

        with patch.object(api, "_build_document_index", side_effect=read):
            first = asyncio.create_task(api._document_index("normal"))
            await started.wait()
            api.invalidate_documents_cache()
            with patch.object(api, "_build_document_index", return_value={"new": {}}):
                self.assertEqual(await api._document_index("normal"), {"new": {}})
                release.set()
                self.assertEqual(await first, {"new": {}})

    async def test_cache_refresh_is_nonblocking_and_failure_does_not_erase_index(self):
        with patch.object(api, "_build_document_index", return_value={"file": {}}):
            await api._document_index("normal")
        with patch.object(api, "_DOCUMENTS_REFRESH", 0), patch.object(
            api, "_build_document_index", side_effect=RuntimeError("offline")
        ):
            self.assertEqual(await api._document_index("normal"), {"file": {}})
            with self.assertRaises(api.StorageOperationError):
                await api._DOCUMENT_LOADS["normal"]
            self.assertEqual(api._DOCUMENTS_CACHE["normal"][1], {"file": {}})
            api.invalidate_documents_cache()
            with self.assertRaises(api.StorageOperationError):
                await api._document_index("normal")
            self.assertNotIn("normal", api._DOCUMENTS_CACHE)

    async def test_cache_never_reuses_visibility_or_conversation_stats(self):
        rows = [{"source": "demo.txt", "page": 0}] * 50
        with patch.object(api, "get_documents_for_mode", return_value=["demo.txt"]) as allowed, \
             patch.object(api.db_manager, "get_all_documents_metadata", return_value=rows), \
             patch.object(api, "get_document_conversation_stats", return_value={}) as stats:
            index = await api._document_index("normal")
            self.assertEqual(index["demo.txt"]["chunks"], 50)
            stats.return_value = {"demo.txt": {"session_count": 3}}
            result = api._enrich_document_index(index, "normal")
            self.assertEqual(result[0]["conversation_count"], 3)
            allowed.return_value = []
            self.assertEqual(api._enrich_document_index(index, "normal"), [])
