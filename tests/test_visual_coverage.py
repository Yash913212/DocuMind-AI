import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from langchain_core.documents import Document
from backend.config import set_privacy_mode, set_request_privacy_mode
from backend.ingestion.docling_loader import DoclingLoadResult
from backend.ingestion.processor import _process_visual_pages, process_document


class VisualCoverageTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.image = Path(self.temp.name) / "page.png"
        self.image.write_bytes(b"mock image")
        self.pages = [{"page_number": i, "figures": [{}], "images": [],
                       "text": "Pump operating voltage 24V.", "page_image_path": str(self.image)}
                      for i in range(25)]

    async def asyncTearDown(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")

    async def test_visual_analysis_includes_pages_beyond_twenty(self):
        status = {}
        with patch("backend.ingestion.processor.local_vision", return_value={"description": "Pump diagram"}) as vision:
            docs = await _process_visual_pages(self.pages, "manual.pdf", "manual.pdf", "revision", status)
        self.assertEqual(vision.call_count, 25)
        self.assertEqual(len(docs), 25)
        self.assertEqual(docs[-1].metadata["page"], 24)
        self.assertEqual(status, {"eligible": 25, "analyzed": 25, "failed": 0})

    async def test_partial_visual_failure_is_reported_and_persisted(self):
        loaded = DoclingLoadResult(chunks=[Document(page_content="Pump operating voltage 24V.")], pages=self.pages)
        store = Mock()
        results = [{"description": "Pump diagram"}] * 24 + [RuntimeError("Vision offline")]
        with patch("backend.ingestion.processor.load_with_docling", return_value=loaded), \
             patch("backend.ingestion.processor.ENABLE_DIAGRAM_ANALYSIS", True), \
             patch("backend.ingestion.processor.local_vision", side_effect=results):
            events = [json.loads(event[6:]) async for event in process_document("manual.pdf", "manual.pdf", asyncio.Lock(), store)]
        self.assertEqual(events[-1]["type"], "done")
        self.assertIn("24 of 25", events[-1]["warning"])
        self.assertEqual(events[-1]["visual_analysis"]["failed"], 1)
        first_chunk = store.call_args_list[0].args[0][0]
        self.assertEqual(first_chunk.metadata["visual_analysis_failed"], 1)
