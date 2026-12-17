import math
import unittest
from backend.map_projection import project_map


def project(vectors):
    count = len(vectors)
    return project_map({"embeddings": vectors, "metadatas": [{"source": "manual.pdf"}] * count,
                        "ids": list(range(count)), "documents": ["sample"] * count, "restricted": True})


class MapProjectionTests(unittest.TestCase):
    def test_empty_and_repeated_vectors(self):
        self.assertEqual(project([]), {"points": [], "clusters": [], "restricted": True})
        report = project([[3, 4]] * 7)
        self.assertEqual(len(report["clusters"]), 1)
        self.assertEqual(report["clusters"][0]["count"], 7)
        self.assertTrue(all(p["x"] == p["y"] == p["z"] == 0 for p in report["points"]))

    def test_low_dimensional_vectors_and_duplicates(self):
        report = project([[1], [1], [3], [2]])
        self.assertEqual(len(report["clusters"]), 3)
        self.assertEqual(report["points"][0]["cluster"], report["points"][1]["cluster"])
        self.assertTrue(all(math.isfinite(p["x"]) and p["y"] == p["z"] == 0 for p in report["points"]))

    def test_invalid_index_cannot_produce_nonfinite_json(self):
        with self.assertRaises(ValueError):
            project([[1, float("nan")]])
