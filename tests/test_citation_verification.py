"""
tests/test_citation_verification.py — Verification of Post-Generation Citation Checking
and Evidence Anchoring Guardrails.
"""

import re
import unittest


from backend.citations import verify_answer_citations, citation_issues


class TestCitationVerification(unittest.TestCase):
    def test_similar_page_numbers_are_distinct(self):
        self.assertEqual(verify_answer_citations("See Page 1.", [{"page": "Page 10"}]), ["Page 1"])

    def test_location_must_belong_to_named_document(self):
        sources = [{"document": "a.pdf", "page": "Page 4"}, {"document": "b.pdf", "page": "Page 8"}]
        self.assertEqual(verify_answer_citations("See Page 4 (b.pdf).", sources), ["Page 4"])

    def test_missing_and_unknown_source_ids(self):
        self.assertTrue(citation_issues("The delay is 36 seconds.", [{"id": 1, "page": "Page 1"}]))
        self.assertTrue(citation_issues("36 seconds [2].", [{"id": 1}]))
        self.assertFalse(citation_issues("36 seconds [1].", [{"id": 1}]))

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

