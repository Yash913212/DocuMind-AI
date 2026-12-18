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




    def test_tables_have_source_links_without_invented_engineering_connections(self):
        chunks = [
            {"metadata": {"source": name, "page": page, "chunk_type": "table",
                          "table_title": "Results", "chunk_index": index}, "content": "Data"}
            for name in ("a.xlsx", "b.xlsx") for page in (0, 1) for index in (2, 1)
        ]
        graph = _extract_entities_heuristically(chunks)
        nodes = {node["id"]: node for node in graph["nodes"]}
        self.assertEqual(len(nodes), 14)
        self.assertEqual(sum(n["type"] == "Sheet" for n in nodes.values()), 4)
        self.assertEqual(sum(n["type"] == "table" for n in nodes.values()), 8)
        self.assertEqual(len(graph["edges"]), 16)
        for edge in graph["edges"]:
            source, target = nodes[edge["source"]], nodes[edge["target"]]
            self.assertEqual(source["document"], target["document"])
            self.assertIn(edge["relationship"], {"CONTAINS", "NEXT_TABLE"})
            if edge["relationship"] == "NEXT_TABLE":
                self.assertEqual(source["page"], target["page"])
                self.assertTrue(source["label"].startswith("1 "))

    def test_identical_part_numbers_do_not_link_files_or_merge_values(self):
        chunks = [{"content": f"Pump P-100. Pressure is {value} bar.",
                   "metadata": {"source": name, "page": 0}}
                  for name, value in (("a.pdf", 12), ("a.pdf", 15), ("b.pdf", 12))]
        graph = _extract_entities_heuristically(chunks)
        nodes = {node["id"]: node for node in graph["nodes"]}
        self.assertEqual(sum(n["type"] == "component" for n in nodes.values()), 2)
        self.assertEqual(sum(n["type"] == "specification" for n in nodes.values()), 3)
        for edge in graph["edges"]:
            self.assertEqual(nodes[edge["source"]]["document"], nodes[edge["target"]]["document"])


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

