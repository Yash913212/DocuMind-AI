"""
tests/test_citation_verification.py — Verification of Post-Generation Citation Checking
and Evidence Anchoring Guardrails.
"""

import re
import unittest


def verify_answer_citations(answer: str, retrieved_sources: list) -> list:
    """Simulate the post-generation citation checker from backend/api.py."""
    cited_locations = re.findall(
        r"\b(?:page\s+\d+|slide\s+\d+|paragraph\s+\d+|table\s+\d+|sheet\s+[^\n,]+,\s*rows\s+\d+\s*[-–]\s*\d+)\b",
        answer,
        re.IGNORECASE,
    )
    available_locations = " ".join(
        f"{source.get('page', '')} {source.get('source_anchor', '')} {source.get('table_title', '')}"
        for source in retrieved_sources
    ).lower()

    unsupported_locations = [
        loc for loc in cited_locations
        if loc.lower() not in available_locations
    ]
    return unsupported_locations


class TestCitationVerification(unittest.TestCase):
    def test_valid_evidence_citations(self):
        """Verify that citations matching retrieved evidence locations are accepted without flags."""
        answer = "The maximum operating pressure is 15 bar as specified on Page 4 (manual.pdf)."
        sources = [
            {"page": "Page 4 (manual.pdf)", "source_anchor": "Page 4", "document": "manual.pdf"}
        ]
        unsupported = verify_answer_citations(answer, sources)
        self.assertEqual(len(unsupported), 0, "Valid citation was falsely flagged as unsupported")

    def test_hallucinated_citation_detection(self):
        """Verify that citations inventing unretrieved pages are detected and flagged."""
        answer = (
            "The lubrication oil replacement procedure must occur every 500 hours as noted on Page 88."
        )
        # Only page 4 was retrieved
        sources = [
            {"page": "Page 4 (manual.pdf)", "source_anchor": "Page 4", "document": "manual.pdf"}
        ]
        unsupported = verify_answer_citations(answer, sources)
        self.assertEqual(len(unsupported), 1)
        self.assertEqual(unsupported[0].lower(), "page 88")


if __name__ == "__main__":
    unittest.main()

