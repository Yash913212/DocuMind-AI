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
import unicodedata
from datetime import datetime, timezone
from urllib.request import Request, urlopen
from pathlib import Path

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.evidence import check_evidence
from backend.quantities import canonical, literals
from backend.citations import CITATION, normalize_location, source_locations, citation_issues


def normalize(text):
    text = CITATION.sub(" ", canonical(text)).casefold()
    # Telugu vowels and viramas include combining marks, which \w discards.
    chars = (ch if ch.isalnum() or unicodedata.category(ch).startswith("M")
             else " " for ch in text)
    return " ".join("".join(chars).split())


def exact_match(prediction, reference):
    expected = normalize(reference)
    return bool(expected) and normalize(prediction) == expected and literals(prediction) == literals(reference)


def token_f1(prediction, reference):
    pred, ref = normalize(prediction).split(), normalize(reference).split()
    if not pred or not ref:
        return 0.0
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


def numbers_and_units(text, query=""):
    return sorted(literals(text, query))


def retrieval_scores(item, sources):
    """Score distinct document/location pairs against the annotated target."""
    target = item["expected_document"].casefold()
    anchor = normalize_location(item.get("expected_anchor") or "")
    hits = {}
    for source in sources:
        name = str(source.get("document") or "").casefold()
        locations = source_locations(source)
        locations.add(normalize_location(source.get("source_anchor") or ""))
        hits[name, tuple(sorted(locations))] = name == target and (not anchor or anchor in locations)
    return (sum(hits.values()) / max(len(hits), 1), int(any(hits.values())))


def cites_target(item, answer, sources):
    ids = {int(n) for ref in CITATION.findall(answer) for n in re.findall(r"\d+", ref)}
    cited = [s for i, s in enumerate(sources, 1) if s.get("id", i) in ids]
    return bool(retrieval_scores(item, cited)[1])


def query_api(base_url, item):
    payload = json.dumps({
        "query": item["query"],
        "document": None if item.get("library_wide") else item.get("expected_document"),
        "technical_mode": True,
        "allow_web": False,
        "temporary": True, "include_suggestions": False,
        "history": [],
    }).encode()
    request = Request(base_url.rstrip("/") + "/chat", data=payload,
                      headers={"Content-Type": "application/json"}, method="POST")
    answer_parts, sources, completed = [], [], False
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
            elif event.get("type") == "end":
                completed = True
    if not completed:
        raise RuntimeError("Incomplete answer stream")
    return "".join(answer_parts), sources


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", help="Reviewed JSONL evaluation dataset")
    parser.add_argument("--api", default="http://127.0.0.1:9000", help="DocuMind API base URL")
    parser.add_argument("--output", help="Optional JSON results file")
    parser.add_argument("--summary-only", action="store_true", help="Omit individual responses from the console")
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
        precision, recall = retrieval_scores(item, sources)
        expected_numbers = numbers_and_units(item.get("reference_answer", ""), item["query"])
        predicted_numbers = numbers_and_units(scored_answer, item["query"])
        evidence = check_evidence(scored_answer, sources, item["query"])
        result = {
            "supported": len(evidence["matched"]),
            "unsupported": len(evidence["unsupported"]),
            "case": index,
            "query": item["query"],
            "answer": answer,
            "sources": sources,
            "token_f1": round(token_f1(scored_answer, item.get("reference_answer", "")), 4),
            "exact_match": exact_match(scored_answer, item["reference_answer"]),
            "language": item.get("language", "en"),
            "library_wide": bool(item.get("library_wide")),
            "retrieval_precision": round(precision, 4),
            "retrieval_recall": recall,
            "citation_hit": cites_target(item, scored_answer, sources),
            "citation_valid": bool(sources and normalize(scored_answer)) and not citation_issues(scored_answer, sources),
            "elapsed_seconds": round(elapsed, 3),
            "numeric_exact_match": predicted_numbers == expected_numbers,
            "expected_numbers": expected_numbers,
            "predicted_numbers": predicted_numbers,
        }
        results.append(result)
        print(f"[{index}/{len(cases)}] retrieval={recall} token_f1={result['token_f1']:.3f} numeric={result['numeric_exact_match']}")

    numeric = [r for r in results if r["expected_numbers"]]
    supported = sum(r["supported"] for r in results)
    total_claims = supported + sum(r["unsupported"] for r in results)
    summary = {
        "measurement_claims": total_claims,
        "measurement_support_rate": round(supported / total_claims, 4) if total_claims else None,
        "numeric_case_count": len(numeric),
        "library_cases": sum(r["library_wide"] for r in results),
        "case_count": len(results),
        "run_utc": datetime.now(timezone.utc).isoformat(),
        "model": os.environ.get("LLM_PRIMARY", "server configuration"),
        "api": args.api,
        "dataset": args.dataset,
        "mean_seconds": round(sum(r["elapsed_seconds"] for r in results) / len(results), 3),
        "mean_retrieval_precision": round(sum(r["retrieval_precision"] for r in results) / len(results), 4),
        "mean_retrieval_recall": round(sum(r["retrieval_recall"] for r in results) / len(results), 4),
        "by_language": {
            lang: {"cases": len(group), "mean_token_f1": round(sum(r["token_f1"] for r in group) / len(group), 4)}
            for lang in sorted({r["language"] for r in results})
            for group in [[r for r in results if r["language"] == lang]]
        },
        "citation_valid_rate": round(sum(r["citation_valid"] for r in results) / len(results), 4),
        "mean_token_f1": round(sum(r["token_f1"] for r in results) / len(results), 4),
        "exact_match_rate": round(sum(r["exact_match"] for r in results) / len(results), 4),
        "citation_hit_rate": round(sum(r["citation_hit"] for r in results) / len(results), 4),
        "numeric_exact_match_rate": round(sum(r["numeric_exact_match"] for r in numeric) / len(numeric), 4) if numeric else None,
        "results": results,
    }
    encoded = json.dumps(summary, indent=2, ensure_ascii=False)
    if args.output:
        with open(args.output, "w", encoding="utf-8") as handle:
            handle.write(encoded + "\n")
    if args.summary_only:
        del summary["results"]
        print(json.dumps(summary, indent=2))
    else:
        print(encoded)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)

