"""Run a repeatable answer/citation evaluation set against a running DocuMind API.

Dataset: one JSON object per line with query, reference_answer, expected_document,
and optional expected_anchor. Keep the set human-reviewed and version it with results.
"""

import argparse
import json
import re
import sys
import os
import time
from datetime import datetime, timezone
from urllib.request import Request, urlopen
from pathlib import Path

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.citations import CITATION, normalize_location, source_locations, citation_issues


def normalize(text):
    text = CITATION.sub("", text or "")
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


def token_f1(prediction, reference):
    pred, ref = normalize(prediction).split(), normalize(reference).split()
    if not pred or not ref:
        return float(pred == ref)
    common = {}
    for token in pred:
        common[token] = common.get(token, 0) + 1
    overlap = 0
    for token in ref:
        if common.get(token, 0):
            overlap += 1
            common[token] -= 1
    if not overlap:
        return 0.0
    precision, recall = overlap / len(pred), overlap / len(ref)
    return 2 * precision * recall / (precision + recall)


def numbers_and_units(text):
    matches = re.findall(
        r"[-+]?\d+(?:[.,]\d+)?\s*(?:°\s*[CF]|MPa|kPa|bar|psi|V(?:\s*AC|\s*DC)?|kV|A|mA|kW|MW|Hz|rpm|mm|cm|kg|%|seconds?|minutes?|hours?)?",
        CITATION.sub("", text or ""), re.IGNORECASE,
    )
    return sorted(re.sub(r"\s+", "", value).casefold() for value in matches)


def query_api(base_url, item):
    payload = json.dumps({
        "query": item["query"],
        "document": item.get("expected_document"),
        "technical_mode": True,
        "history": [],
    }).encode()
    request = Request(base_url.rstrip("/") + "/chat", data=payload,
                      headers={"Content-Type": "application/json"}, method="POST")
    answer_parts, sources = [], []
    with urlopen(request, timeout=600) as response:
        for raw_line in response:
            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line.startswith("data: "):
                continue
            try:
                event = json.loads(line[6:])
            except json.JSONDecodeError:
                continue
            if event.get("type") == "error" or event.get("status") == "error":
                raise RuntimeError(event.get("error") or event.get("message") or "Chat failed during evaluation")
            if event.get("type") == "content":
                answer_parts.append(event.get("token", ""))
            elif event.get("type") == "sources":
                sources = event.get("sources", [])
    return "".join(answer_parts), sources


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", help="Reviewed JSONL evaluation dataset")
    parser.add_argument("--api", default="http://127.0.0.1:8000", help="DocuMind API base URL")
    parser.add_argument("--output", help="Optional JSON results file")
    args = parser.parse_args()

    with open(args.dataset, encoding="utf-8") as handle:
        cases = [json.loads(line) for line in handle if line.strip() and not line.lstrip().startswith("#")]
    if not cases:
        parser.error("The dataset contains no evaluation cases.")

    results = []
    for index, item in enumerate(cases, start=1):
        started = time.monotonic()
        answer, sources = query_api(args.api, item)
        elapsed = time.monotonic() - started
        scored_answer = answer.split("\n\n> Citation check:", 1)[0]
        source_hit = any(
            str(item.get("expected_document", "")).casefold() == str(source.get("document", "")).casefold()
            and (not item.get("expected_anchor")
                 or normalize_location(item["expected_anchor"]) in source_locations(source)
                 or normalize_location(item["expected_anchor"]) == normalize_location(source.get("source_anchor") or ""))
            for source in sources
        )
        expected_numbers = numbers_and_units(item.get("reference_answer", ""))
        predicted_numbers = numbers_and_units(scored_answer)
        result = {
            "case": index,
            "query": item["query"],
            "answer": answer,
            "sources": sources,
            "token_f1": round(token_f1(scored_answer, item.get("reference_answer", "")), 4),
            "exact_match": normalize(scored_answer) == normalize(item.get("reference_answer", "")),
            "citation_hit": source_hit,
            "citation_valid": not citation_issues(scored_answer, sources),
            "elapsed_seconds": round(elapsed, 3),
            "numeric_exact_match": predicted_numbers == expected_numbers,
            "expected_numbers": expected_numbers,
            "predicted_numbers": predicted_numbers,
        }
        results.append(result)
        print(f"[{index}/{len(cases)}] citation={source_hit} token_f1={result['token_f1']:.3f} numeric={result['numeric_exact_match']}")

    summary = {
        "case_count": len(results),
        "run_utc": datetime.now(timezone.utc).isoformat(),
        "model": os.environ.get("LLM_PRIMARY", "server configuration"),
        "api": args.api,
        "dataset": args.dataset,
        "citation_valid_rate": round(sum(r["citation_valid"] for r in results) / len(results), 4),
        "mean_token_f1": round(sum(r["token_f1"] for r in results) / len(results), 4),
        "exact_match_rate": round(sum(r["exact_match"] for r in results) / len(results), 4),
        "citation_hit_rate": round(sum(r["citation_hit"] for r in results) / len(results), 4),
        "numeric_exact_match_rate": round(sum(r["numeric_exact_match"] for r in results) / len(results), 4),
        "results": results,
    }
    encoded = json.dumps(summary, indent=2, ensure_ascii=False)
    if args.output:
        with open(args.output, "w", encoding="utf-8") as handle:
            handle.write(encoded + "\n")
    print(encoded)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)

