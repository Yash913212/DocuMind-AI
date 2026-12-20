import unittest
from backend.citations import clean_answer_stream
from backend.knowledge_graph import _extract_entities_heuristically
from backend.measurements import extract_direct_field


class FieldAnswers(unittest.IsolatedAsyncioTestCase):
    def test_scoped_lookup_and_conflicts(self):
        a = {"text": "Drive A, revision C.\nThe rated power is 4 mW.\nCover material: bronze", "id": 2}
        b = {"text": "Drive B, revision C.\nThe rated power is 4 MW.\nCover material: zinc", "id": 4}
        self.assertEqual(extract_direct_field("What rated power does Drive B use?", [a, b]), "4 MW [4]")
        self.assertIsNone(extract_direct_field("What rated power does Drive C use?", [a, b]))
        self.assertEqual(extract_direct_field("What material is used for the cover?", [a]), "bronze [2]")
        self.assertIsNone(extract_direct_field("What material is used for the cover?", [a, b]))

    def test_duration_and_qualifiers(self):
        query = "How long should the clamp be engaged?"
        row = {"id": 1, "text": "The clamp should be engaged for 5 minutes."}
        self.assertEqual(extract_direct_field(query, [row]), "5 minutes [1]")
        row["text"] += " extra"
        self.assertIsNone(extract_direct_field(query, [row]))

    async def test_citation_fragments_and_unknown_location(self):
        async def stream():
            for token in ("Use 8 V.\n\n[", "2] TEXT — Passage 1 (drive.txt)\nDri",
                          "ve A-25\n[5] unknown.txt\n[2] TEXT — Passage 7 (drive.txt)\nCheck the revision."):
                yield token
        sources = [{"id": 2, "document": "drive.txt", "text": "Drive A-25\nSupply: 8 V.", "page": "Passage 1"}]
        answer = "".join([s async for s in clean_answer_stream(stream(), sources)])
        self.assertEqual(answer, "Use 8 V.\n\n[2]\n[5] unknown.txt\n[2] TEXT — Passage 7 (drive.txt)\nCheck the revision.")


class SourceRelationships(unittest.TestCase):
    def test_ratings_do_not_spread_between_components(self):
        text = "Pump P-111. Pressure is 14 bar. Pump P-222. Pressure is 20 bar."
        graph = _extract_entities_heuristically([{"metadata": {"source": "a.txt"}, "content": text}])
        labels = {n["id"]: n["label"] for n in graph["nodes"]}
        pairs = [(labels[e["source"]], labels[e["target"]]) for e in graph["edges"]
                 if e["relationship"] == "HAS_SPEC"]
        self.assertEqual(len(pairs), 2)
        self.assertTrue(all(("P-111" in component) == ("14 bar" in spec) for component, spec in pairs))

    def test_columns_belong_to_one_sheet(self):
        chunks = [{"metadata": {"source": "a.xlsx", "sheet_name": sheet, "chunk_type": "table",
                                "chunk_index": i}, "content": text}
                  for sheet, texts in [("A", ["A1=Owner | B1=Stage\nA2=Lee | B2=Open", "A3=Kim | B3=Closed"]),
                                       ("B", ["Owner = Lee"]), ("C", ["Owner = Lee", "Owner = Kim"])]
                  for i, text in enumerate(texts)]
        graph = _extract_entities_heuristically(chunks)
        fields = [n for n in graph["nodes"] if n["type"] == "field"]
        self.assertEqual(sorted(n["label"] for n in fields), ["Owner", "Owner", "Stage"])
        self.assertEqual(sum(e["relationship"] == "HAS_FIELD" for e in graph["edges"]), 6)

    def test_direction_and_evidence(self):
        text = "Cooling depends on circulation. RPM means revolutions per minute. Backup does not require heating."
        graph = _extract_entities_heuristically([{"metadata": {"source": "a.txt"}, "content": text}])
        facts = [e for e in graph["edges"] if e["relationship"] in ("DEFINED_AS", "DEPENDS_ON")]
        self.assertEqual(len(facts), 2)
        self.assertTrue(all(e["evidence"] in text for e in facts))
        self.assertTrue(facts[0]["source"].endswith("cooling"))
        self.assertTrue(facts[0]["target"].endswith("circulation"))
