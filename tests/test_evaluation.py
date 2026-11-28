import unittest
from eval.evaluate_rag import numbers_and_units, normalize
from backend.citations import normalize_location, source_locations


class EvaluationTests(unittest.TestCase):
    def test_citation_numbers_do_not_change_answer_metrics(self):
        self.assertEqual(numbers_and_units("12 mm [1]"), numbers_and_units("12 mm"))
        self.assertEqual(normalize("12 mm [1]"), normalize("12 mm"))

    def test_null_anchor_uses_exact_page(self):
        source = {"source_anchor": None, "page": "Page 10 (manual.pdf)", "page_number": 10}
        self.assertIn(normalize_location("Page 10"), source_locations(source))
        self.assertNotIn(normalize_location("Page 1"), source_locations(source))
