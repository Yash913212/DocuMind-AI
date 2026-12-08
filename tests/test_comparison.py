"""
tests/test_comparison.py — Verification of Revision Comparison,
Numerical Tolerance Extraction, and Bipartite Chunk Alignment.
"""

import asyncio
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from backend.comparison import (
    _extract_numerical_specs,
    _compute_chunk_similarity,
    _align_chunks,
    _normalize_pair_comparison,
    _parse_llm_comparison_response,
    _parse_llm_json_response,
    compare_documents,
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

    def test_parse_and_normalize_similarities_and_differences(self):
        """Verify both similarities and differences are parsed, grounded, and misclassified unchanged diffs move to similarities."""
        raw_json = """```json
        {
          "similarities": [
            {
              "category": "topic",
              "item": "Certification Domain",
              "shared_value": "Forensic technology and data analysis",
              "value_a": "Data analysis Forensic technology",
              "value_b": "Data analysis Forensic technology",
              "details": "Both certificates cover the same core discipline."
            }
          ],
          "differences": [
            {
              "category": "label",
              "item": "Issuing Organization",
              "old_value": "Deloitte",
              "new_value": "NPTEL",
              "severity": "info",
              "details": "Different issuing institutions."
            },
            {
              "category": "text",
              "item": "Practical Tasks",
              "old_value": "Data analysis",
              "new_value": "Data analysis",
              "severity": "info",
              "details": "No change"
            },
            {
              "category": "value",
              "item": "Hallucinated Limit",
              "old_value": "80°C",
              "new_value": "90°C",
              "severity": "critical",
              "details": "Not in text"
            }
          ]
        }
        ```"""
        sim_raw, diff_raw = _parse_llm_comparison_response(raw_json)
        sims, diffs = _normalize_pair_comparison(
            sim_raw,
            diff_raw,
            text_a="Deloitte Data analysis Forensic technology completion certificate",
            text_b="NPTEL Data analysis Forensic technology completion certificate",
            page_a_num=1,
            page_b_num=1,
        )

        # Should include both explicit similarity AND the misrouted "Practical Tasks" ("No change") item
        self.assertEqual(len(sims), 2)
        self.assertEqual({s.item for s in sims}, {"Certification Domain", "Practical Tasks"})

        # Should include real diff ("Issuing Organization") and reject ungrounded 80°C/90°C hallucination
        self.assertEqual(len(diffs), 1)
        self.assertEqual(diffs[0].item, "Issuing Organization")
        self.assertEqual(diffs[0].old_value, "Deloitte")
        self.assertEqual(diffs[0].new_value, "NPTEL")

    def test_compare_documents_returns_similarities_and_differences(self):
        """Verify end-to-end compare_documents returns both matching specs/identical chunks and differences."""
        chunks_a = [
            {
                "id": "a1",
                "content": "Rated supply voltage: 480 V. Hydraulic test pressure: 25 bar.",
                "metadata": {"section": "Specs", "page": 0},
            },
            {
                "id": "a2",
                "content": "Wear ANSI-approved eye protection before opening housing.",
                "metadata": {"section": "Safety", "page": 1},
            },
        ]
        chunks_b = [
            {
                "id": "b1",
                "content": "Rated supply voltage: 480 V. Hydraulic test pressure: 30 bar.",
                "metadata": {"section": "Specs", "page": 0},
            },
            {
                "id": "b2",
                "content": "Wear ANSI-approved eye protection before opening housing.",
                "metadata": {"section": "Safety", "page": 1},
            },
        ]

        mock_llm = MagicMock()
        mock_llm.ainvoke = AsyncMock(
            return_value=MagicMock(
                content=(
                    '{"similarities": [{"category": "value", "item": "Rated Supply Voltage", '
                    '"shared_value": "480 V", "value_a": "480 V", "value_b": "480 V", '
                    '"details": "Voltage rating is identical in both documents."}], '
                    '"differences": [{"category": "value", "item": "Hydraulic Test Pressure", '
                    '"old_value": "25 bar", "new_value": "30 bar", "severity": "critical", '
                    '"details": "Increased test pressure by 5 bar."}]}'
                )
            )
        )

        with patch("backend.comparison.db_manager.get_document_chunks", side_effect=[chunks_a, chunks_b]), patch(
            "backend.comparison.create_llm_instance", return_value=mock_llm
        ):
            result = asyncio.run(compare_documents("docA.pdf", "docB.pdf"))

        self.assertGreaterEqual(result.total_similarities, 2)  # Identical safety section + 480 V spec
        self.assertEqual(result.total_changes, 1)
        self.assertEqual(result.changes[0].item, "Hydraulic Test Pressure")
        self.assertIn("matching portion", result.summary.lower())
        self.assertIn("difference", result.summary.lower())


if __name__ == "__main__":
    unittest.main()

