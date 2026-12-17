import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from backend import api
from backend.config import set_privacy_mode, set_request_privacy_mode
from backend.document_map import build_document_map


def passage(text, **metadata):
    return {"content": text, "metadata": {"source": r"C:\local\pump.pdf", **metadata}}


class DocumentMapTests(unittest.TestCase):
    def setUp(self):
        set_request_privacy_mode(None)
        set_privacy_mode("normal")
        self.addCleanup(set_privacy_mode, "normal")
        self.client = TestClient(api.app)
        self.addCleanup(self.client.close)
        registry = patch.object(api, "get_documents_for_mode", return_value={"pump.pdf", "other.pdf"})
        registry.start()
        self.addCleanup(registry.stop)

    def test_read_only_selected_document_in_source_order(self):
        rows = [passage("Last", page=2), passage("Wrong", source="other.pdf"),
                passage("Second", page=0, chunk_index=1), passage("మొదటి", page=0,
                chunk_index=0, section="Intro"), passage("   ")]
        with patch.object(api.db_manager, "get_document_chunks", return_value=rows) as read, \
             patch.object(api, "ensure_rag_ready", new_callable=AsyncMock) as ready:
            response = self.client.get("/documents/pump.pdf/map?privacy_mode=normal")
        read.assert_called_once_with("pump.pdf")
        ready.assert_not_called()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "no-store")
        sections = response.json()["sections"]
        self.assertEqual([s["text"] for s in sections], ["మొదటి", "Second", "Last"])
        self.assertEqual([s["page_number"] for s in sections], [1, 1, 3])
        self.assertEqual(sections[0]["title"], "Intro")
        self.assertNotIn("local", response.text)

    def test_single_text_chunk_and_intact_table(self):
        parts = build_document_map("pump.pdf", [passage("One\n\nTwo")])["sections"]
        self.assertEqual([s["text"] for s in parts], ["One", "Two"])
        self.assertIsNone(parts[0]["page_number"])
        table = passage("top\n\nbottom", chunk_type="table", source_anchor="Sheet 3")
        self.assertEqual(build_document_map("pump.pdf", [table])["sections"][0]["text"], table["content"])
        self.assertEqual(build_document_map("pump.pdf", [])["sections"], [])

    def test_repeated_headings_and_generated_descriptions_are_distinct(self):
        rows = [passage("Start", section="Assembly"), passage("Finish", section="Assembly"),
                passage("Generated summary", section="Assembly", chunk_type="visual_page")]
        sections = build_document_map("pump.pdf", rows)["sections"]
        self.assertEqual([s.get("part") for s in sections], [1, 2, None])
        self.assertEqual(sections[-1]["title"], "AI page description")

    def test_unavailable_documents_and_stale_modes_rejected_before_read(self):
        with patch.object(api.db_manager, "get_document_chunks") as read:
            for route in ("/documents/pump.pdf/map", "/knowledge-graph", "/map"):
                response = self.client.get(route, params={"document": "pump.pdf", "privacy_mode": "private"})
                self.assertEqual(response.status_code, 409)
            self.assertEqual(self.client.get("/documents/unknown.pdf/map").status_code, 404)
            read.assert_not_called()

    def test_screening_failure_and_private_mode(self):
        with patch.object(api.db_manager, "get_document_chunks", side_effect=api.SensitiveContentError()):
            self.assertEqual(self.client.get("/documents/pump.pdf/map").status_code, 403)
        set_privacy_mode("private")
        with patch.object(api.db_manager, "get_document_chunks", return_value=[passage("Local text")]):
            self.assertEqual(self.client.get("/documents/pump.pdf/map?privacy_mode=private").status_code, 200)

    def test_embedding_projection_receives_only_matching_vectors(self):
        data = dict(ids=["a", "b"], documents=["x", "y"], embeddings=[[0], [1]],
                    metadatas=[{"source": "other.pdf"}, {"source": "pump.pdf"}])
        with patch.object(api.db_manager, "get_all_with_embeddings", return_value=data), \
             patch.object(api, "ensure_rag_ready", new_callable=AsyncMock), \
             patch("backend.map_projection.project_map", side_effect=lambda x: x):
            result = self.client.get("/map?document=pump.pdf").json()
        self.assertEqual(result, {key: values[1:] for key, values in data.items()})
