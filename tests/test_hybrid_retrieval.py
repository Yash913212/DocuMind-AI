"""
tests/test_hybrid_retrieval.py — Verification of Hybrid RRF Retrieval,
Page Diversity, Query Routing, and RRF Formula Scoring.
"""

import unittest
from langchain_core.documents import Document

from backend.database import DatabaseManager
from backend.retrieval.hybrid import HybridRetriever
from backend.llm import is_summary_query, verified_summary_points


class TestHybridRetrieval(unittest.TestCase):
    def setUp(self):
        self.retriever = HybridRetriever()

    def test_scanned_page_metadata_preserves_content_and_omits_absent_section(self):
        metadata = DatabaseManager._local_metadata({
            "section": None, "headings": ["Orchid shelf"], "has_table": False, "page": 0,
        })
        self.assertEqual(metadata, {"headings": '["Orchid shelf"]', "has_table": False, "page": 0})

    def test_summary_fallback_skips_short_entry_labels(self):
        result = verified_summary_points("", ["Entry 1. Readers meet every Tuesday. Bring your guide."])
        self.assertEqual(result, "- Readers meet every Tuesday. [1]")

    def test_private_summary_checks_words_and_source(self):
        passages = ["Inspections take place every 17 days.", "The inventory code is LX-741."]
        selected = "[1] Inspections take place every 17 days.\n[1] The inventory code is LX-741.\n[2] The code is LX-999."
        self.assertEqual(verified_summary_points(selected, passages), "- Inspections take place every 17 days. [1]")

    def test_summary_without_verified_quotes_uses_original_passages(self):
        result = verified_summary_points("The club has 30 readers.", ["Readers meet on Tuesday."])
        self.assertEqual(result, "- Readers meet on Tuesday. [1]")

    def test_summary_query_detection(self):
        """Verify intent classification accurately flags whole-document synthesis queries."""
        summary_queries = [
            "Provide a comprehensive summary of this document",
            "What is this book about?",
            "Give me the core takeaways and main points",
            "Can you explain the outline and chapter breakdown?",
            "Provide a brief executive overview of the manual",
        ]
        for q in summary_queries:
            with self.subTest(query=q):
                self.assertTrue(is_summary_query(q), f"Failed to detect summary query: {q}")

        factual_queries = [
            "What is the maximum rated temperature of pump P-101?",
            "What is the torque specification on bolt M12?",
            "Find the wiring diagram for sensor S-4",
            "Calculate displacement in liters per minute",
        ]
        for q in factual_queries:
            with self.subTest(query=q):
                self.assertFalse(is_summary_query(q), f"Falsely classified factual query as summary: {q}")

    def test_rrf_mathematical_scoring(self):
        """Verify Reciprocal Rank Fusion computes 1 / (60 + rank) with correct rank ordering."""
        # RRF formula: sum(1 / (k + rank)) where k = 60
        k = 60
        doc_a = Document(page_content="Pump manual text", metadata={"source": "manual.pdf", "page": 1})
        doc_b = Document(page_content="Valve manual text", metadata={"source": "manual.pdf", "page": 2})

        # List 1: doc_a is rank 1, doc_b is rank 2
        # List 2: doc_a is rank 2, doc_b is rank 1
        list_1 = [(doc_a, 0.9), (doc_b, 0.8)]
        list_2 = [(doc_b, 0.95), (doc_a, 0.75)]

        fused = self.retriever._fuse_and_rerank(
            candidates=[(doc_a, 0.9), (doc_b, 0.8), (doc_b, 0.95), (doc_a, 0.75)],
            query_type="factual",
            ranked_lists=[list_1, list_2],
        )

        self.assertEqual(len(fused), 2)
        expected_score = (1.0 / (k + 1)) + (1.0 / (k + 2))
        for _, score in fused:
            self.assertAlmostEqual(score, expected_score, places=5)

    def test_page_diversity_constraint(self):
        """Verify that candidates are capped at max_per_page to prevent single-page context starvation."""
        docs = [
            (Document(page_content=f"Chunk {i} from Page 5", metadata={"source": "manual.pdf", "page": 5}), 0.9 - (i * 0.05))
            for i in range(7)
        ]
        docs.append((Document(page_content="Chunk 1 from Page 6", metadata={"source": "manual.pdf", "page": 6}), 0.88))

        diversified = self.retriever._ensure_page_diversity(docs, max_per_page=3)

        page_5_count = sum(1 for doc, _ in diversified if doc.metadata.get("page") == 5)
        page_6_count = sum(1 for doc, _ in diversified if doc.metadata.get("page") == 6)

        self.assertEqual(page_5_count, 3, "Page 5 chunks exceeded max_per_page cap of 3")
        self.assertEqual(page_6_count, 1, "Page 6 chunk was incorrectly dropped")

    def test_type_boost_multipliers(self):
        """Verify chunk-type boosts match query intent."""
        table_boosts = self.retriever._get_type_boosts("table_lookup")
        self.assertGreater(table_boosts["table"], table_boosts["text"])

        diagram_boosts = self.retriever._get_type_boosts("diagram_lookup")
        self.assertGreater(diagram_boosts["figure"], diagram_boosts["table"])
        self.assertGreater(diagram_boosts["visual_page"], diagram_boosts["text"])


if __name__ == "__main__":
    unittest.main()

