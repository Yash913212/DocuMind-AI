import json
import unittest
from unittest.mock import AsyncMock, Mock, patch

from langchain_core.documents import Document

from backend.catalog import catalog_events, inventory_question


class CatalogTests(unittest.IsolatedAsyncioTestCase):
    def test_inventory_language(self):
        for question in ("What are the documents?", "Which files do we have?",
                         "Please list all my files and summarize them.", "How many documents are there?"):
            self.assertTrue(inventory_question(question), question)
        self.assertFalse(inventory_question("Which documents are required for inspection?"))

    async def test_empty_library_without_model(self):
        events = [json.loads(line[6:]) async for line in catalog_events([], True, None)]
        self.assertIn("no indexed documents", events[1]["token"])
        self.assertEqual(events[-1]["type"], "end")

    async def test_each_summary_cites_its_own_file(self):
        async def retrieve(name, target_chunk_count):
            return [(Document(page_content=f"{name} has three sections.", metadata={"source": name}), 1)]
        model = Mock()
        model.ainvoke = AsyncMock(side_effect=RuntimeError("offline"))
        with patch("backend.catalog.hybrid_retriever.retrieve_document_summary", side_effect=retrieve):
            events = [json.loads(line[6:]) async for line in catalog_events(["A.pdf", "B.pdf"], True, model)]
        answer = "".join(e["token"] for e in events if e["type"] == "content")
        sources = [e["sources"] for e in events if e["type"] == "sources"][-1]
        self.assertIn("A.pdf has three sections. [1]", answer)
        self.assertIn("B.pdf has three sections. [2]", answer)
        self.assertEqual([s["document"] for s in sources], ["A.pdf", "B.pdf"])
