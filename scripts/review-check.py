"""Read-only local review readiness checks. Does not upload or remove documents."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import requests
from backend.config import LLM_PRIMARY, VISION_MODEL
from backend.ingestion.ocr import ocr_capabilities


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    parser.add_argument("--frontend", default="http://127.0.0.1:3000")
    args = parser.parse_args()
    failed = []

    def check(label, operation):
        try:
            assert operation()
            print("PASS " + label)
        except Exception:
            failed.append(label)
            print("FAIL " + label)

    def get(url):
        response = requests.get(url, timeout=8)
        response.raise_for_status()
        return response.json()

    check("Backend and document search ready", lambda: get(args.base + "/health").get("rag_initialized") is True)
    check("Local multilingual OCR installed", lambda: ocr_capabilities()["available"])
    for model in (LLM_PRIMARY, VISION_MODEL):
        check("Ollama model installed: " + model, lambda model=model: model in {item["name"] for item in get("http://127.0.0.1:11434/api/tags")["models"]})
    check("Frontend responds", lambda: requests.get(args.frontend, timeout=10).status_code == 200)
    if failed:
        print("Start the services and install missing models; see docs/local-review.md.")
    else:
        print("Local services are ready. Use the smoke test for real workflow verification.")
    return bool(failed)


if __name__ == "__main__":
    raise SystemExit(main())
