"""Exercise the local stack without touching the user's library or mode."""
import argparse
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time

import requests


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--benchmark", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="documind-review-") as folder:
        env = dict(os.environ, DATA_DIR=folder, VECTOR_STORE_BACKEND="chroma",
                   USE_ONLY_OLLAMA="true", HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                   ANONYMIZED_TELEMETRY="False", PYTHONUTF8="1", MODEL_KEEP_ALIVE="120")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = str(sock.getsockname()[1])
        base = "http://127.0.0.1:" + port
        with open(Path(folder) / "server.log", "w") as log:
            server = subprocess.Popen([sys.executable, "-m", "uvicorn", "api:app",
                                       "--host", "127.0.0.1", "--port", port],
                                      env=env, stdout=log, stderr=log)
            try:
                deadline = time.monotonic() + 300
                while time.monotonic() < deadline:
                    if server.poll() is not None:
                        raise RuntimeError("Review backend exited during initialization")
                    try:
                        if requests.get(base + "/health", timeout=2).json().get("rag_initialized"):
                            break
                    except requests.RequestException:
                        pass
                    time.sleep(1)
                else:
                    raise RuntimeError("Local models did not initialize")
                def run(*command, **options):
                    subprocess.run([sys.executable, "-u", *command], env=env, check=True, **options)
                if not args.benchmark:
                    run("scripts/review-smoke.py", "--base", base, "--allow-workspace-changes", "--large-pdf")
                if args.benchmark:
                    run("eval/upload_demo.py", "--api", base)
                    output = Path(folder) / "results.json"
                    run("eval/evaluate_rag.py", "eval/golden_engineering_benchmark.jsonl",
                        "--api", base, "--output", str(output), "--summary-only")
                    result = json.loads(output.read_text(encoding="utf-8"))
                    public_fields = (
                        "case_count", "run_utc", "mean_seconds", "mean_retrieval_precision",
                        "mean_retrieval_recall", "citation_valid_rate", "mean_token_f1",
                        "exact_match_rate", "citation_hit_rate", "numeric_exact_match_rate",
                        "numeric_case_count", "by_language", "library_cases",
                        "measurement_claims", "measurement_support_rate",
                    )
                    aggregate = {key: result[key] for key in public_fields}
                    path = Path("Frontend/public/review-metrics.json")
                    path.write_text(json.dumps(aggregate, indent=2) + "\n", encoding="utf-8")
                    for row in result.pop("results"):
                        if not row["exact_match"] or not row["citation_hit"]:
                            print(f"Case {row['case']}: {row['answer'][:160]}")

            finally:
                server.terminate()
                server.wait(timeout=15)
                # Allow the Windows venv worker to release its memory-mapped files.
                if os.name == "nt":
                    time.sleep(2)


if __name__ == "__main__":
    main()
