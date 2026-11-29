"""Regression coverage for long extraction and large multipart uploads."""
import asyncio
import json
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import api
from backend.ingestion.streaming import with_keepalive


class KeepaliveTests(unittest.IsolatedAsyncioTestCase):
    async def test_slow_processing_is_not_cancelled_by_heartbeat(self):
        release = asyncio.Event()

        async def events():
            await release.wait()
            yield 'data: {"type":"done"}\n\n'

        stream = with_keepalive(events(), interval=0.01)
        self.assertEqual(await anext(stream), ": processing\n\n")
        release.set()
        self.assertEqual(await anext(stream), 'data: {"type":"done"}\n\n')
        with self.assertRaises(StopAsyncIteration):
            await anext(stream)

    async def test_disconnect_closes_producer(self):
        closed = asyncio.Event()

        async def events():
            try:
                await asyncio.Event().wait()
                yield "unreachable"
            finally:
                closed.set()

        stream = with_keepalive(events(), interval=0.01)
        await anext(stream)
        await stream.aclose()
        self.assertTrue(closed.is_set())


class LargeUploadTransportTests(unittest.TestCase):
    def test_supported_formats_reach_processor_at_3_10_and_20_mb(self):
        # Isolate transport from model downloads: verify every byte reaches the
        # processor for every supported extension, including disk-spooled files.
        async def inspect_upload(path, filename, lock, writer):
            self.assertEqual(Path(path).stat().st_size, expected_size)
            with open(path, "rb") as handle:
                self.assertEqual(handle.read(4), b"head")
                handle.seek(-4, 2)
                self.assertEqual(handle.read(), b"tail")
            yield api.sse({"type": "progress", "phase": "analyzing", "percent": 30})

        with tempfile.TemporaryDirectory() as directory, \
             patch.object(api, "DATA_DIR", directory), \
             patch.object(api, "ensure_rag_ready", return_value=None), \
             patch.object(api, "set_file_privacy"), \
             patch.object(api, "delete_file_privacy"), \
             patch.object(api, "process_document", inspect_upload), \
             closing(TestClient(api.app)) as client:
            for mb in (3, 10, 20):
                expected_size = mb * 1024 * 1024
                content = b"head" + b"x" * (expected_size - 8) + b"tail"
                for extension in api.UPLOAD_EXTENSIONS:
                    with self.subTest(mb=mb, extension=extension):
                        response = client.post("/upload", files={"file": ("large" + extension, content)})
                        self.assertEqual(response.status_code, 200)
                        events = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]
                        self.assertEqual(events[-1]["phase"], "analyzing")
                        self.assertEqual(response.headers["x-accel-buffering"], "no")
                        self.assertEqual(list(Path(directory).iterdir()), [])

    def test_oversize_rejected_before_model_initialization(self):
        with patch.object(api, "MAX_UPLOAD_MB", 20), \
             patch.object(api, "ensure_rag_ready") as initialize, \
             closing(TestClient(api.app)) as client:
            response = client.post("/upload", files={"file": ("large.pdf", b"x" * (20 * 1024 * 1024 + 1))})
            self.assertEqual(response.status_code, 413)
            initialize.assert_not_called()
