import asyncio
import unittest
from unittest.mock import patch

from backend import knowledge_graph as graph


class MapReadTests(unittest.IsolatedAsyncioTestCase):
    async def test_concurrent_reads_share_screened_rows_only_while_pending(self):
        rows = [{"metadata": {"source": name}} for name in ("a.pdf", "other.pdf")]
        with patch.object(graph.db_manager, "get_document_chunks", return_value=rows) as read:
            results = await asyncio.gather(graph.read_map_chunks("a.pdf"), graph.read_map_chunks("a.pdf"))
            self.assertEqual(results, [rows[:1], rows[:1]])
            read.assert_called_once_with("a.pdf")
            await graph.read_map_chunks("a.pdf")
            self.assertEqual(read.call_count, 2)

    async def test_separate_modes_and_invalidation_during_read(self):
        gate = asyncio.Event()

        async def read(fn, name):
            await gate.wait()
            return []

        with patch.object(graph.asyncio, "to_thread", side_effect=read) as fetch, \
             patch.object(graph, "get_privacy_mode", side_effect=["normal", "private", "private"]):
            readers = [asyncio.create_task(graph.read_map_chunks("a.pdf")) for _ in range(2)]
            await asyncio.sleep(0)
            self.assertEqual(len(graph._MAP_READS), 2)
            graph.clear_knowledge_graph_cache()
            readers.append(asyncio.create_task(graph.read_map_chunks("a.pdf")))
            gate.set()
            await asyncio.gather(*readers)
            self.assertEqual(fetch.await_count, 3)
            self.assertFalse(graph._MAP_READS)

    async def test_failed_read_does_not_poison_retry(self):
        with patch.object(graph.db_manager, "get_document_chunks", side_effect=[OSError(), []]):
            with self.assertRaises(OSError):
                await graph.read_map_chunks("a.pdf")
            self.assertEqual(await graph.read_map_chunks("a.pdf"), [])
