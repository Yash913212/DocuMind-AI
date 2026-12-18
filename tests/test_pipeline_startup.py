import asyncio
import unittest
from unittest.mock import patch

from backend import api


class PipelineStartupTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        for key in ("_pipeline_task", "qa_chain"):
            field = patch.object(api, key, None)
            field.start()
            self.addCleanup(field.stop)
        probe = patch("backend.llm._is_ollama_available", return_value=True)
        probe.start()
        self.addCleanup(probe.stop)

    async def test_startup_serves_health_and_survives_cancelled_request(self):
        release = asyncio.Event()

        async def initialize():
            await release.wait()
            api.qa_chain = object()
            return True

        with patch.object(api, "_initialize_pipeline", side_effect=initialize) as warm:
            async with api.lifespan(api.app):
                try:
                    status = await api.health()
                    self.assertTrue(status["warming_up"])
                    self.assertFalse(status["rag_initialized"])
                    first = asyncio.create_task(api.ensure_rag_ready())
                    second = asyncio.create_task(api.ensure_rag_ready())
                    await asyncio.sleep(0)
                    first.cancel()
                    with self.assertRaises(asyncio.CancelledError):
                        await first
                    self.assertFalse(second.done())
                finally:
                    release.set()
                await second
                warm.assert_awaited_once()
                self.assertTrue((await api.health())["rag_initialized"])
            self.assertIsNone(api._pipeline_task)

    async def test_failed_startup_is_retryable(self):
        def recover():
            api.qa_chain = object()

        with patch.object(api, "init_rag_pipeline", side_effect=RuntimeError("offline")):
            with self.assertRaises(api.HTTPException) as error:
                await api.ensure_rag_ready()
            self.assertEqual(error.exception.status_code, 503)
            self.assertEqual((await api.health())["status"], "degraded")
        with patch.object(api, "init_rag_pipeline", side_effect=recover):
            await api.ensure_rag_ready()
            self.assertTrue((await api.health())["rag_initialized"])
