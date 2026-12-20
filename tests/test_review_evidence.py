import unittest

from backend.citations import REFUSAL, citation_issues, clean_answer_stream
from backend.knowledge_graph import _extract_entities_heuristically
from backend.measurements import count_change

QUESTION = "How many more projects can the current release support compared with the previous release?"


class ReviewEvidence(unittest.IsolatedAsyncioTestCase):
    def test_comparisons_are_scoped_and_cited(self):
        before = {"document": "a", "id": 2, "text": "The previous release supported 24 projects."}
        after = {"document": "a", "id": 5, "text": "The current release supports 36 projects."}
        rows = [before, after]
        answer = count_change(QUESTION, rows)
        self.assertIn("12 more projects", answer)
        self.assertIn("36 [5]", answer)
        self.assertIn("24 [2]", answer)
        self.assertFalse(citation_issues(answer, rows))
        self.assertIsNone(count_change(QUESTION, [before, dict(after, document="b")]))
        self.assertIsNone(count_change(QUESTION, rows + [dict(after, text="The current release supports 48 projects.")]))
        self.assertIsNone(count_change(QUESTION.replace("projects", "teams"), rows))
        self.assertIsNone(count_change(QUESTION, [before]))
        self.assertIn("4 fewer", count_change(QUESTION, [before, dict(after, text="The current release supports 20 projects.")]))

    async def test_missing_evidence_and_streamed_uncertainty(self):
        async def chunks(text):
            for char in text:
                yield char
        async def clean(text):
            return "".join([token async for token in clean_answer_stream(chunks(text), [])])
        self.assertEqual(await clean(REFUSAL), REFUSAL)
        self.assertFalse(citation_issues(REFUSAL, [{"id": 1}]))
        self.assertTrue(citation_issues("36 projects.", [{"id": 1}]))
        self.assertIn("not verify", await clean("12 more.\n\n" + REFUSAL))
        self.assertEqual(await clean("Plan.\nThe following applies."), "Plan.\nThe following applies.")

    def test_typed_links_only_for_grounded_statements(self):
        body = ("Cooling requires circulation. Rain causes flooding. RPM means revolutions per minute. "
                "Mixing is followed by drying. Rebuild uses tooling. Airflow is related to humidity. "
                "Rain does not cause fires. A leak never causes pressure. If heat triggers cooling. "
                "Does X require Y?\nStep 1: Check power\nStep 2: Start pump\nStep 4: Inspect.")
        graph = _extract_entities_heuristically([{"content": body, "metadata": {"source": "a"}}])
        edges = [e for e in graph["edges"] if e["relationship"] != "CONTAINS"]
        self.assertCountEqual([e["relationship"] for e in edges],
                              ["DEPENDS_ON","CAUSES","DEFINED_AS","PRECEDES","USES","RELATED_TO","PRECEDES"])
        self.assertTrue(all(e["evidence"] in body for e in edges))

    def test_co_mentions_require_distinct_passages_in_one_source(self):
        a = {"content": "Neurons adjust hidden weights.", "metadata": {"source": "a.pdf"}}
        b = {"content": "Weights influence neurons.", "metadata": {"source": "b.pdf"}}
        def pairs(chunks):
            return [e for e in _extract_entities_heuristically(chunks)["edges"] if e["relationship"] == "CO_OCCURS"]
        self.assertFalse(pairs([a, a, b]))
        links = pairs([a, dict(b, metadata=a["metadata"])])
        self.assertEqual(len(links), 1)
        self.assertIn(links[0]["evidence"], b["content"])
