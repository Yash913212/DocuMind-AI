"""
tests/test_knowledge_graph.py — Verification of Knowledge Graph Schema,
Engineering Entity Recognition, and Multi-Relational Linking.
"""

import unittest
import asyncio
from unittest.mock import AsyncMock, Mock, patch

from backend.knowledge_graph import _extract_entities_heuristically


class TestKnowledgeGraph(unittest.TestCase):
    def test_entity_and_relation_extraction(self):
        """Verify extraction of components, specs, standards, and safety warnings from technical chunks."""
        chunks = [
            {
                "id": "chk-1",
                "content": (
                    "The Hydraulic Pump P-101 operates under ASME B31.3 compliance. "
                    "Operating Pressure is 250 bar at 1800 rpm. "
                    "WARNING: High pressure fluid hazard. Depressurize before servicing. "
                    "Procedure: Perform valve inspection monthly."
                ),
                "metadata": {
                    "source": "turbine_manual.pdf",
                    "page": 4,
                    "chunk_type": "text",
                },
            }
        ]

        graph = _extract_entities_heuristically(chunks)
        nodes = graph.get("nodes", [])
        edges = graph.get("edges", [])

        self.assertGreater(len(nodes), 0, "No nodes were extracted from technical content")
        node_types = {n["type"] for n in nodes}

        self.assertIn("component", node_types)
        self.assertIn("specification", node_types)
        self.assertIn("warning", node_types)
        self.assertIn("standard", node_types)

        # Check edge relationships
        edge_rels = {e["relationship"] for e in edges}
        self.assertIn("HAS_SPEC", edge_rels)
        self.assertIn("HAS_WARNING", edge_rels)
        self.assertIn("GOVERNED_BY", edge_rels)

    def test_graph_node_schema_compliance(self):
        """Verify every node adheres to required frontend visualization attributes."""
        chunks = [
            {
                "id": "chk-schema",
                "content": "Variable Displacement Motor M-402 rated voltage is 400 V AC.",
                "metadata": {"source": "manual.pdf", "page": 1, "chunk_type": "text"},
            }
        ]
        graph = _extract_entities_heuristically(chunks)
        for node in graph["nodes"]:
            self.assertIn("id", node)
            self.assertIn("label", node)
            self.assertIn("type", node)
            self.assertIn("page", node)
            self.assertIn("document", node)
            self.assertIn("details", node)




class GraphEnrichmentTimeoutTests(unittest.IsolatedAsyncioTestCase):
    async def test_slow_enrichment_returns_extracted_entities(self):
        from backend import knowledge_graph

        cancelled = []
        async def slow_model(*args, **kwargs):
            try:
                await asyncio.sleep(10)
            except asyncio.CancelledError:
                cancelled.append(True)
                raise

        data = {
            "ids": ["qa-chunk"], "documents": ["Pump P-101 has a rated pressure of 12 bar."],
            "metadatas": [{"source": "manual.txt", "page": 0}],
        }
        model = Mock(ainvoke=AsyncMock(side_effect=slow_model))
        with patch.object(knowledge_graph, "_GRAPH_CACHE", {}), \
             patch.object(knowledge_graph, "_ENRICHMENT_TIMEOUT_SECONDS", 0.01), \
             patch.object(knowledge_graph.db_manager, "get_all_with_embeddings", return_value=data), \
             patch.object(knowledge_graph, "create_llm_instance", return_value=model):
            graph = await knowledge_graph.generate_knowledge_graph()
        self.assertTrue(cancelled)
        self.assertTrue(graph["nodes"])
        self.assertTrue(any("P-101" in node["label"] for node in graph["nodes"]))

if __name__ == "__main__":
    unittest.main()

