import unittest
from backend.measurements import extract_measurement


class MeasurementTests(unittest.TestCase):
    def test_preserves_multilingual_values_and_source_ids(self):
        sources = [{"id": 3, "text": "కార్యాలయం\nగది ఉష్ణోగ్రత 17 డిగ్రీలు.\nThe load is 9.5 kg."}]
        self.assertEqual(extract_measurement("కార్యాలయంలో గది ఉష్ణోగ్రత ఎంత?", sources), "17 డిగ్రీలు [3]")
        self.assertEqual(extract_measurement("What is the load?", sources), "9.5 kg [3]")
        self.assertIsNone(extract_measurement("పాఠశాలలో గది ఉష్ణోగ్రత ఎంత?", sources))

    def test_skip_conflicting_inexact_and_qualified_measurements(self):
        sources = [{"id": 1, "text": "Load: 10 kg."}, {"id": 2, "text": "Load: 11 kg."}]
        self.assertIsNone(extract_measurement("What is the load?", sources))
        self.assertIsNone(extract_measurement("What is the maximum load?", sources))
        self.assertIsNone(extract_measurement("What is the load?", [{"id": 1, "text": "Load: 10 kg per axle."}]))
