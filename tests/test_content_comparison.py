import unittest

from backend.content_comparison import compare_indexed_content


def chunk(text, page=0, **metadata):
    return {"content": text, "metadata": {"page": page, **metadata}}


def compare(a, b):
    return compare_indexed_content("first.pdf", "second.pdf", a, b)


class ContentComparisonTests(unittest.TestCase):
    def test_unrelated_files_on_same_page_are_not_forced_together(self):
        result = compare([chunk("Apple orchard harvest schedules.", section="Overview")],
                         [chunk("Hydraulic pump maintenance procedures.", section="Overview")])
        self.assertEqual(result.relationship, "different")
        self.assertEqual(result.total_similarities, 0)
        self.assertEqual(result.total_changes, 0)
        self.assertEqual(len(result.only_a), 1)
        self.assertEqual(result.content_b[0].content, "Hydraulic pump maintenance procedures.")

    def test_same_file_content_across_reordered_chunks(self):
        result = compare([chunk("Wear protective gloves. Disconnect supply before servicing.")],
                         [chunk("Disconnect supply before servicing.", 4), chunk("Wear protective gloves.", 1)])
        self.assertEqual(result.relationship, "matching")
        self.assertEqual(result.total_similarities, 2)
        self.assertEqual(result.similarities[0].page_b, 2)
        self.assertFalse(result.only_a or result.only_b or result.changes)

    def test_shared_changed_and_unmatched_portions_have_source_evidence(self):
        result = compare([chunk("Rated voltage: 480 V. Test pressure: 25 bar.", 0), chunk("Inspect the cooling fan monthly.", 1)],
                         [chunk("Rated voltage: 480 V. Test pressure: 30 bar.", 2), chunk("Clean the intake filter weekly.", 3)])
        self.assertEqual(result.total_similarities, 1)
        self.assertEqual(result.total_changes, 1)
        self.assertEqual(result.changes[0].old_value, "Test pressure: 25 bar.")
        self.assertEqual(result.changes[0].new_value, "Test pressure: 30 bar.")
        self.assertEqual((result.changes[0].page_old, result.changes[0].page_new), (1, 3))
        self.assertEqual(result.only_a[0].content, "Inspect the cooling fan monthly.")
        self.assertEqual(result.only_b[0].content, "Clean the intake filter weekly.")

    def test_every_section_after_eighth_is_included(self):
        a = [chunk(f"Valve {n} operating pressure: 25 bar.", n) for n in range(12)]
        b = a[:11] + [chunk("Valve 11 operating pressure: 30 bar.", 11), chunk("Added emergency shutdown procedure.", 12)]
        result = compare(a, b)
        self.assertEqual(result.total_similarities, 11)
        self.assertEqual(result.changes[0].page_new, 12)
        self.assertEqual(result.only_b[0].page, 13)
        self.assertEqual(len(result.content_b), 13)

    def test_case_and_line_wraps_do_not_create_false_differences(self):
        result = compare([chunk("Wear protective\ngloves before servicing.")],
                         [chunk("WEAR protective gloves before servicing.")])
        self.assertEqual(result.relationship, "matching")

    def test_negation_is_a_difference_not_a_match(self):
        result = compare([chunk("The cooling system must operate during maintenance.")],
                         [chunk("The cooling system must not operate during maintenance.")])
        self.assertEqual(result.total_similarities, 0)
        self.assertEqual(result.total_changes, 1)

    def test_index_overlap_does_not_duplicate_findings(self):
        result = compare([chunk("Wear protective gloves."), chunk("Wear protective gloves.")],
                         [chunk("Wear protective gloves.")])
        self.assertEqual(result.total_similarities, 1)
        self.assertEqual(len(result.content_a), 2)
        self.assertEqual(result.relationship, "matching")

    def test_missing_extraction_is_unavailable_not_identical(self):
        result = compare([chunk("Readable source text.")], [chunk("  ")])
        self.assertEqual(result.relationship, "unavailable")
        self.assertFalse(result.only_a)
        self.assertEqual(len(result.content_a), 1)

    def test_different_tables_preserve_full_rows_and_decimals(self):
        result = compare([chunk("Rated output | 25.5 kW\nSpeed | 1500 rpm", chunk_type="table")],
                         [chunk("Rated output | 30.5 kW\nSpeed | 1500 rpm", chunk_type="table")])
        self.assertEqual(result.total_similarities, 1)
        self.assertEqual(result.total_changes, 1)
        self.assertIn("25.5", result.changes[0].old_value)

    def test_long_content_is_not_truncated(self):
        text = "A detailed engineering explanation " * 150 + "ends here."
        result = compare([chunk(text)], [chunk(text)])
        self.assertEqual(result.similarities[0].shared_value, text)
        self.assertEqual(result.content_a[0].content, text)

    def test_generic_words_do_not_pair_unrelated_files(self):
        result = compare([chunk("This document is for the apple harvest in the orchard.")],
                         [chunk("This document is for the turbine inspection in the factory.")])
        self.assertEqual(result.relationship, "different")


if __name__ == "__main__":
    unittest.main()
