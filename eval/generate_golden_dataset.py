"""Generate a golden Q&A dataset for RAG benchmark evaluation.

Samples chunks from an indexed document and uses the LLM to generate
high-quality (query, reference_answer, expected_document, expected_anchor)
tuples in JSONL format for evaluate_rag.py.
"""

import argparse
import json
import logging
import os
import re
import sys
from typing import Dict, List, Optional

from backend.database import db_manager
from backend.llm import create_llm_instance

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


def generate_qa_from_chunk(llm, chunk: Dict, doc_name: str) -> Optional[Dict]:
    """Prompt the LLM to extract a factual, precise Q&A pair from a document chunk."""
    content = chunk.get("content", "").strip()
    if len(content) < 80:
        return None

    meta = chunk.get("metadata", {}) or {}
    page = meta.get("page", -1)
    if isinstance(page, int) and page >= 0:
        anchor = f"Page {page + 1}"
    else:
        anchor = meta.get("source_anchor") or "Section"

    prompt = (
        "You are an expert engineering evaluation benchmark generator.\n"
        "Given the following excerpt from a technical document, generate ONE specific, factual question "
        "and its complete, precise ground-truth reference answer based ONLY on the excerpt.\n"
        "If there are specific numbers, tolerances, units, component names, or specifications, include them in the answer.\n\n"
        f"--- EXCERPT ({doc_name}, {anchor}) ---\n"
        f"{content[:2000]}\n\n"
        "Return ONLY a JSON object with this exact structure:\n"
        "{\n"
        '  "query": "A clear, specific question",\n'
        '  "reference_answer": "A precise and comprehensive answer citing relevant specs and units"\n'
        "}\n"
    )

    try:
        response = llm.invoke(prompt)
        text = response.content if hasattr(response, "content") else str(response)
        text = text.strip()
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\s*", "", text)
            text = re.sub(r"\s*```$", "", text)
        data = json.loads(text)
        query = data.get("query", "").strip()
        answer = data.get("reference_answer", "").strip()
        if query and answer:
            return {
                "query": query,
                "reference_answer": answer,
                "expected_document": doc_name,
                "expected_anchor": anchor,
            }
    except Exception as exc:
        logger.debug(f"Failed to generate Q&A from chunk: {exc}")
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--document", required=True, help="Name of indexed document in data/ (e.g. DocLens.pdf)")
    parser.add_argument("--samples", type=int, default=10, help="Number of Q&A evaluation pairs to generate")
    parser.add_argument("--output", default="eval/golden_dataset.jsonl", help="Output JSONL path")
    args = parser.parse_args()

    db_manager.initialize()
    chunks = db_manager.get_document_chunks(args.document)
    if not chunks:
        logger.error(f"No chunks found for document: '{args.document}'. Ensure it is indexed.")
        sys.exit(1)

    logger.info(f"Loaded {len(chunks)} chunks for {args.document}.")

    # Sample evenly across the document
    if len(chunks) <= args.samples:
        selected_chunks = chunks
    else:
        step = max(1, len(chunks) // args.samples)
        selected_chunks = [chunks[i] for i in range(0, len(chunks), step)][:args.samples]

    llm = create_llm_instance()
    results: List[Dict] = []

    logger.info(f"Generating {len(selected_chunks)} golden evaluation cases...")
    for idx, chunk in enumerate(selected_chunks, start=1):
        case = generate_qa_from_chunk(llm, chunk, args.document)
        if case:
            results.append(case)
            logger.info(f"[{len(results)}/{len(selected_chunks)}] Generated: {case['query'][:60]}...")

    if not results:
        logger.error("Failed to generate any valid Q&A evaluation cases.")
        sys.exit(1)

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as out:
        for r in results:
            out.write(json.dumps(r, ensure_ascii=False) + "\n")

    logger.info(f"Successfully generated {len(results)} golden evaluation cases to '{args.output}'.")


if __name__ == "__main__":
    main()

