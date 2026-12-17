import json
from pathlib import Path
import unittest

from backend.citations import citation_issues
from backend.content_comparison import compare_indexed_content
from backend.evidence import check_evidence
from backend.measurements import extract_measurement
from backend.study import parse_study_output, select_context, cloze_cards
from eval.evaluate_rag import exact_match, numbers_and_units


class ReviewTests(unittest.TestCase):
    def test_case_and_sign(self):
        for a, b in [("5 mW", "5 MW"), ("-25 °C", "25 °C"), ("4 ms", "4 Ms"), ("2 mA", "2 MA")]:
            with self.subTest(a=a):
                self.assertFalse(exact_match(a, b))
                self.assertNotEqual(numbers_and_units(a), numbers_and_units(b))
                self.assertTrue(citation_issues(a + " [1]", [{"text": b}]))
        self.assertTrue(exact_match("−25 °C [1]", "-25 °C"))

    def test_source_specific_support(self):
        sources = [{"id": 1, "text": "Pressure: 15 bar\nLimit: 90 bar"}, {"id": 2, "text": "Other: 90 bar"}]
        self.assertEqual(check_evidence("90 bar [1]", sources, "What is the pressure?")["status"], "unsupported")
        self.assertEqual(check_evidence("15 bar [2]", sources)["status"], "unsupported")
        self.assertEqual(check_evidence("15 bar.\n\n[1] 📝 TEXT — Passage 1 (a.txt)", sources)["status"], "matched")
        self.assertEqual(check_evidence("15 bar [1]. 90 bar [2].", sources)["status"], "matched")
        self.assertEqual(check_evidence("15 bar", sources)["status"], "unsupported")

    def test_conflict_and_revision(self):
        sources = [{"id": 1, "text": "Unit Q, revision A.\nLoad: 5 mW"},
                   {"id": 2, "text": "Unit Q, revision B.\nLoad: 5 MW"}]
        self.assertEqual(check_evidence("5 mW [1]", sources, "What is the load?")["status"], "conflict")
        self.assertEqual(extract_measurement("What is the load of Unit Q revision B?", sources), "5 MW [2]")
        self.assertEqual(extract_measurement("For Unit Q revision A, what is the load?", sources), "5 mW [1]")
        self.assertIsNone(extract_measurement("For Unit R, what is the load?", sources))

    def test_changed_rows(self):
        for a, b in [("Limit: 10", "Limit: 11"), ("Power: 5 mW", "Power: 5 MW"),
                     ("| Rate | 5 |", "| Rate | 8 |"), ("పరిమితి: 1", "పరిమితి: 3"),
                     ("Temperature -25 °C", "Temperature 25 °C")]:
            with self.subTest(a=a):
                report = compare_indexed_content("a", "b", [{"content": a}], [{"content": b}])
                self.assertEqual(report.total_similarities, 0)
                self.assertEqual(report.total_changes, 1)
                self.assertEqual(report.changes[0].category, "value")

    def test_table_headers_follow_cells(self):
        def table(body):
            return [{"content": body, "metadata": {"chunk_type": "table"}}]
        a = table("| ID | Flow | Load (mW) |\n| --- | --- | --- |\n| Pump | 8 | 5 |")
        b = table("| ID | Load (mW) | Flow |\n| --- | --- | --- |\n| Pump | 5 | 8 |")
        self.assertEqual(compare_indexed_content("a", "b", a, b).relationship, "matching")
        b[0]["content"] = b[0]["content"].replace("mW", "MW")
        self.assertEqual(compare_indexed_content("a", "b", a, b).total_changes, 1)

    def test_scattered_context_and_grounding(self):
        chunks = [{"content": f"Item {i}: {i} kg", "metadata": {"page": i}} for i in reversed(range(50))]
        context = select_context(chunks)
        self.assertTrue(context.startswith("Item 0:"))
        self.assertTrue(context.endswith("49 kg"))
        self.assertLessEqual(len(context), 12000)
        cards = cloze_cards(context, 3)
        self.assertEqual(len(cards), 3)
        self.assertEqual(parse_study_output(json.dumps(cards), "flashcards", 3, context), cards)
        for source in [None, "Item: 3 kg", "Item 49: 49 kg"]:
            with self.assertRaises(ValueError):
                parse_study_output(json.dumps([{"front": "Load?", "back": "9 kg", "source": source}]), "flashcards", 1, context)

    def test_corpus_consistency(self):
        path = Path("eval/golden_engineering_benchmark.jsonl")
        cases = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]
        self.assertGreaterEqual(len(cases), 100)
        self.assertEqual(len({(c["query"], c["expected_document"]) for c in cases}), len(cases))
        for case in cases:
            doc = (path.parent / "documents" / case["expected_document"]).read_text(encoding="utf-8")
            self.assertIn(case["reference_answer"], doc)
