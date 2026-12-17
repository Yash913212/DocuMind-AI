"""Publish pass counts for isolated comparison and OCR regression checks."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest


def main():
    root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(root))
    report = {"run_utc": datetime.now(timezone.utc).isoformat()}
    with tempfile.TemporaryDirectory(prefix="documind-probes-") as folder:
        os.environ.update(DATA_DIR=folder, VECTOR_STORE_BACKEND="chroma", DOCUMIND_OCR_INTEGRATION="1",
                          HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", ANONYMIZED_TELEMETRY="False")
        groups = {
            "comparison": ["tests.test_content_comparison.ContentComparisonTests",
                           "tests.test_review_quality.ReviewTests.test_changed_rows",
                           "tests.test_review_quality.ReviewTests.test_table_headers_follow_cells"],
            "ocr": ["tests.test_multilingual_ocr.TeluguOcrIntegrationTests"],
        }
        for name, targets in groups.items():
            suite = unittest.defaultTestLoader.loadTestsFromNames(targets)
            result = unittest.TextTestRunner(verbosity=1).run(suite)
            if not result.wasSuccessful() or result.skipped or not result.testsRun:
                raise SystemExit("Probe failed or skipped. No new report published.")
            report[name] = result.testsRun
    path = root / "Frontend/public/review-probes.json"
    path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report))


if __name__ == "__main__":
    main()
