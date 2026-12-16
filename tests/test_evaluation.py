import unittest
from eval.evaluate_rag import numbers_and_units, normalize, token_f1, exact_match, retrieval_scores, cites_target
from backend.citations import normalize_location, source_locations


class EvaluationTests(unittest.TestCase):
    def test_telugu_words_and_shared_numbers(self):
        self.assertEqual(token_f1("నీరు", "విద్యుత్"), 0)
        self.assertFalse(exact_match("నీరు 25", "విద్యుత్ 25"))
        self.assertEqual(token_f1("నీరు 25", "విద్యుత్ 25"), .5)
        self.assertTrue(exact_match("నీటి పంపు [1]", "నీటి పంపు"))
        self.assertNotEqual(normalize("క"), normalize("కి"))

    def test_unicode_and_empty_results(self):
        self.assertTrue(exact_match("CAFE\u0301", "café"))
        self.assertFalse(exact_match("...", "[1]"))
        self.assertEqual(token_f1("", ""), 0)
        self.assertFalse(exact_match("水", "電気"))

    def test_retrieval_scores_distinguish_wrong_pages(self):
        item = {"expected_document": "a.pdf", "expected_anchor": "Page 1"}
        a = {"document": "a.pdf", "page_number": 1}
        b = {"document": "a.pdf", "page_number": 10}
        self.assertEqual(retrieval_scores(item, [a, b, b]), (.5, 1))
        self.assertEqual(retrieval_scores(item, [b]), (0, 0))
        self.assertEqual(retrieval_scores(item, []), (0, 0))

    def test_numbered_target_and_units(self):
        target = {"expected_document": "a.txt"}
        sources = [{"document": "b.txt"}, {"document": "a.txt"}]
        self.assertFalse(cites_target(target, "12 mm [1]", sources))
        self.assertTrue(cites_target(target, "12 mm [2]", sources))
        self.assertNotEqual(numbers_and_units("12 బార్"), numbers_and_units("12 లీటర్లు"))

    def test_citation_numbers_do_not_change_answer_metrics(self):
        self.assertEqual(numbers_and_units("P-100 is -12 mm.\n[1] TEXT — Passage 3 (pump.txt)", "P-100?"), ["-12mm"])
        self.assertNotEqual(numbers_and_units("P-200 is 12 mm", "P-100?"), ["12mm"])
        self.assertEqual(numbers_and_units("12 mm [1]"), numbers_and_units("12 mm"))
        self.assertEqual(normalize("12 mm [1]"), normalize("12 mm"))

    def test_null_anchor_uses_exact_page(self):
        source = {"source_anchor": None, "page": "Page 10 (manual.pdf)", "page_number": 10}
        self.assertIn(normalize_location("Page 10"), source_locations(source))
        self.assertNotIn(normalize_location("Page 1"), source_locations(source))
