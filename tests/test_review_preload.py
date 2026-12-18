import os
from pathlib import Path
import runpy
import unittest
from unittest.mock import Mock, patch

import requests


warm_local_model = runpy.run_path(
    str(Path(__file__).resolve().parents[1] / "scripts" / "review-start.py")
)["warm_local_model"]


class ReviewPreloadTests(unittest.TestCase):
    @patch.dict(os.environ, {"LLM_PRIMARY": "local:small"})
    @patch("time.sleep")
    @patch("requests.post")
    @patch("requests.get")
    def test_retry_until_registry_ready_then_preload_with_empty_prompt(self, get, post, sleep):
        registry = Mock()
        registry.json.return_value = {"models": [{"name": "local:small"}]}
        get.side_effect = [requests.HTTPError("registry starting"), registry]
        warm_local_model()
        sleep.assert_called_once()
        post.assert_called_once()
        self.assertEqual(post.call_args.args[0], "http://127.0.0.1:11434/api/generate")
        payload = post.call_args.kwargs["json"]
        self.assertEqual(payload["prompt"], "")
        self.assertEqual(payload["model"], "local:small")

    @patch.dict(os.environ, {"LLM_PRIMARY": "test:small"})
    @patch("requests.post")
    @patch("requests.get")
    def test_remote_or_uninstalled_models_are_skipped(self, get, post):
        for models in ([], [{"name": "test:small", "remote_host": "external"}]):
            get.return_value.json.return_value = {"models": models}
            warm_local_model()
        post.assert_not_called()
