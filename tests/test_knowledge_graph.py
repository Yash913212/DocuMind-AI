"""
tests/test_knowledge_graph.py — Verification of Knowledge Graph Schema,
Engineering Entity Recognition, and Multi-Relational Linking.
"""

import unittest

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


if __name__ == "__main__":
    unittest.main()

