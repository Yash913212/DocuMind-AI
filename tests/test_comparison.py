"""
tests/test_comparison.py — Verification of Revision Comparison,
Numerical Tolerance Extraction, and Bipartite Chunk Alignment.
"""

import unittest

from backend.comparison import (
    _extract_numerical_specs,
    _compute_chunk_similarity,
    _align_chunks,
    _parse_llm_json_response,
)


class TestComparisonEngine(unittest.TestCase):
    def test_numerical_specification_extraction(self):
        """Verify regex extraction of engineering measurements and tolerances."""
        sample_text = (
            "Maximum continuous operating temperature is 95°C with a peak limit of 110°C. "
            "Rated supply voltage: 480 V. Line current is 25.5 A. "
            "Hydraulic test pressure: 25 bar. Maximum shaft speed: 3600 rpm."
        )
        specs = _extract_numerical_specs(sample_text)

        self.assertIn("Rated Supply Voltage", specs)
        self.assertEqual(specs["Rated Supply Voltage"], "480 V")
        self.assertIn("Hydraulic Test Pressure", specs)
        self.assertEqual(specs["Hydraulic Test Pressure"], "25 bar")

    def test_bipartite_chunk_similarity(self):
        """Verify semantic similarity calculation for alignment."""
        chunk_a = {
            "content": "Centrifugal pump P-101 rated flow rate 450 L/min with 15 bar discharge pressure.",
            "metadata": {"page": 3},
        }
        chunk_b_matching = {
            "content": "Centrifugal pump P-101 revised rated flow rate 500 L/min with 18 bar discharge pressure.",
            "metadata": {"page": 3},
        }
        chunk_c_unrelated = {
            "content": "Control room HVAC damper calibration instructions and filter cleaning intervals.",
            "metadata": {"page": 12},
        }

        sim_matching = _compute_chunk_similarity(chunk_a, chunk_b_matching)
        sim_unrelated = _compute_chunk_similarity(chunk_a, chunk_c_unrelated)

        self.assertGreater(sim_matching, sim_unrelated)
        self.assertGreater(sim_matching, 0.4)

    def test_align_chunks_with_table_and_section_preservation(self):
        """Verify that identical table titles and sections align without being shifted by deleted/added pages."""
        chunks_a = [
            {"id": "a1", "content": "Intro", "metadata": {"section": "Overview", "page": 1}},
            {"id": "a2", "content": "Spec Table", "metadata": {"chunk_type": "table", "table_title": "Table 1: Motor Ratings", "page": 2}},
            {"id": "a3", "content": "Maintenance steps", "metadata": {"section": "Maintenance", "page": 3}},
        ]
        # In Rev B, an extra paragraph was inserted at page 2, shifting everything
        chunks_b = [
            {"id": "b0", "content": "Safety Warning notice", "metadata": {"section": "Safety", "page": 1}},
            {"id": "b1", "content": "Intro updated", "metadata": {"section": "Overview", "page": 2}},
            {"id": "b2", "content": "Spec Table Rev B", "metadata": {"chunk_type": "table", "table_title": "Table 1: Motor Ratings", "page": 3}},
            {"id": "b3", "content": "Maintenance steps updated", "metadata": {"section": "Maintenance", "page": 4}},
        ]

        pairs = _align_chunks(chunks_a, chunks_b)

        # Table 1 MUST pair with Table 1 regardless of page shift from 2 to 3
        table_pair = next((p for p in pairs if p[0]["id"] == "a2"), None)
        self.assertIsNotNone(table_pair)
        self.assertEqual(table_pair[1]["id"], "b2")

        # Section 'Overview' MUST pair with 'Overview'
        overview_pair = next((p for p in pairs if p[0]["id"] == "a1"), None)
        self.assertIsNotNone(overview_pair)
        self.assertEqual(overview_pair[1]["id"], "b1")

    def test_parse_llm_json_response(self):
        """Verify JSON parsing handles raw markdown fences and varied envelopes."""
        raw_markdown = """```json
        [
            {
                "category": "value",
                "item": "Operating Temp",
                "old_value": "80°C",
                "new_value": "90°C",
                "severity": "critical",
                "details": "Increased operating limit"
            }
        ]
        ```"""
        parsed = _parse_llm_json_response(raw_markdown)
        self.assertEqual(len(parsed), 1)
        self.assertEqual(parsed[0]["old_value"], "80°C")
        self.assertEqual(parsed[0]["new_value"], "90°C")


if __name__ == "__main__":
    unittest.main()

