"""
Hybrid retrieval system combining text, table, visual, and metadata-based search.
Implements candidate fusion, deduplication, and re-ranking.
"""

import asyncio
import logging
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from langchain_core.documents import Document

from backend.config import (
    DATA_DIR,
    RETRIEVAL_K,
    RERANK_TOP_K,
    ENABLE_VISUAL_RETRIEVAL,
    ENABLE_TABLE_RETRIEVAL,
    CROSS_ENCODER_TOP_N,
)
from backend.database import db_manager
from backend.sensitive_content import SensitiveContentError
from backend.retrieval.reranker import reranker

logger = logging.getLogger(__name__)


_CLAUSE_SPLIT_RE = re.compile(
    r"\?\s+(?=[A-Za-z0-9\"'(])"
    r"|;\s+"
    r"|,\s*(?:and|also)\s+(?=(?:what|which|who|where|when|why|how|does|do|did|is|are|was|were|can|could|should|would|will|has|have)\b)"
    r"|\s+\band\b\s+(?=(?:what|which|who|where|when|why|how|does|do|did|is|are|was|were|can|could|should|would|will|has|have)\b)",
    re.IGNORECASE,
)
_LEADING_SCOPE_RE = re.compile(
    r"^(?:in|for|regarding|on|within|under)\s+([A-Za-z0-9._\-\s]{2,45}?),\s+",
    re.IGNORECASE,
)
_GENERIC_DOC_TOKENS = {"document", "documents", "file", "files", "manual", "guide", "report", "blueprint", "multi", "agent", "platform", "project", "full", "complete", "technical", "architecture", "engineering", "orchestrator"}


def decompose_query(query: str) -> List[str]:
    """Split multi-part questions into focused sub-queries while preserving noun phrases."""
    text = (query or "").strip()
    if not text:
        return []

    raw_parts = [p.strip(" ,;.") for p in _CLAUSE_SPLIT_RE.split(text) if p and p.strip(" ,;.")]
    # Keep only substantive clauses (>= 3 words) so short fragments don't spin up noisy searches.
    parts = [p for p in raw_parts if len(p.split()) >= 3]
    if len(parts) <= 1:
        return [text]

    scope_match = _LEADING_SCOPE_RE.match(parts[0])
    scope_prefix = scope_match.group(0).strip() if scope_match else ""
    scope_subject = scope_match.group(1).strip().lower() if scope_match else ""

    normalized: List[str] = []
    seen = set()
    for idx, part in enumerate(parts):
        if idx > 0 and scope_prefix and scope_subject and scope_subject not in part.lower():
            # Only inherit scope when the follow-up clause doesn't name another document/subject.
            if not re.match(r"^(?:across|in|for|on|under)\s+", part, re.IGNORECASE):
                part = f"{scope_prefix} {part}"
        key = part.lower().rstrip("?")
        if key not in seen:
            seen.add(key)
            normalized.append(part)
        if len(normalized) >= 4:
            break

    return normalized or [text]


def _match_document_for_subquery(sub_query: str, allowed_docs: List[str]) -> Optional[str]:
    """Return a matching filename if sub_query uniquely names a document stem token."""
    q_low = sub_query.lower()
    matches = []
    for doc_name in allowed_docs:
        stem = os.path.splitext(doc_name)[0].lower()
        tokens = [
            t for t in re.split(r"[^a-z0-9]+", stem)
            if len(t) >= 4 and t not in _GENERIC_DOC_TOKENS
        ]
        if any(re.search(rf"\b{re.escape(tok)}\b", q_low) for tok in tokens):
            matches.append(doc_name)
    return matches[0] if len(matches) == 1 else None


class HybridRetriever:
    """
    Combines multiple retrieval strategies:
    1. Text similarity (all-mpnet-base-v2 via ChromaDB vector store)
    2. Table-specific retrieval (filtered by chunk_type)
    3. Visual page retrieval (filtered by chunk_type)
    4. Metadata filtering (document, page, section)
    
    Then fuses, deduplicates, and re-ranks results.
    """

    def __init__(self):
        self.text_k = RETRIEVAL_K
        self.visual_k = max(3, RETRIEVAL_K // 2)
        self.table_k = max(3, RETRIEVAL_K // 2)
        self.final_k = RERANK_TOP_K

    async def retrieve_document_summary(
        self,
        document_name: str,
        query: str = "",
        target_chunk_count: int = 18,
    ) -> List[Tuple[Document, float]]:
        """
        Stratified whole-document retrieval for comprehensive summarization.
        Extracts representative chunks evenly distributed across the entire document
        from page 1 to the final page, plus top semantic chunks for any specific query keywords.
        """
        from backend.config import is_private_mode
        from backend.privacy_manager import is_document_allowed_in_current_mode

        if is_private_mode() and not is_document_allowed_in_current_mode(document_name, "private"):
            logger.warning(f"Private mode active: blocked access to public document '{document_name}'")
            return []

        try:
            chunks = await asyncio.to_thread(db_manager.get_document_chunks, document_name)
            if not chunks:
                logger.warning(f"No chunks found for document: {document_name}")
                return []

            # Sample in reading order, including multiple passages on the same page.
            def reading_order(metadata):
                return (metadata.get("page", -1), metadata.get("chunk_index", 0),
                        metadata.get("paragraph_number", 0), metadata.get("row", 0),
                        metadata.get("row_start") or 0)

            chunks.sort(key=lambda c: reading_order(c["metadata"]))
            count = min(len(chunks), target_chunk_count)
            selected_chunks = [
                chunks[round(i * (len(chunks) - 1) / max(1, count - 1))]
                for i in range(count)
            ]

            # Convert to (Document, score) format
            results = []
            for c in selected_chunks:
                meta = c.get("metadata", {}).copy()
                doc = Document(page_content=c.get("content", ""), metadata=meta)
                results.append((doc, 0.95))

            # If a specific user query was provided, also fetch top similarity chunks to enrich context
            if query and query.strip():
                try:
                    doc_path = os.path.join(DATA_DIR, document_name)
                    query_chunks = await asyncio.to_thread(
                        db_manager.similarity_search,
                        query,
                        k=3,
                        filter_dict={"source": doc_path}
                    )
                    existing_texts = {d.page_content for d, _ in results}
                    for q_doc, q_score in query_chunks:
                        if q_doc.page_content not in existing_texts:
                            results.append((q_doc, max(0.5, float(q_score))))
                except SensitiveContentError:
                    raise
                except Exception as e:
                    logger.debug(f"Query enhancement in summary retrieval skipped: {e}")

            # Sort chronologically by page number so the LLM reads through the document in order
            results.sort(key=lambda entry: reading_order(entry[0].metadata))
            return results
        except SensitiveContentError:
            raise
        except Exception as e:
            logger.error(f"Error in retrieve_document_summary: {e}", exc_info=True)
            return []

    async def retrieve(
        self,
        query: str,
        document: Optional[str] = None,
        query_type: str = "factual",
        technical_mode: bool = False,
    ) -> List[Tuple[Document, float]]:
        """
        Main hybrid retrieval entry point.
        
        Returns a ranked list of (Document, score) tuples.
        """
        from backend.config import is_private_mode
        from backend.privacy_manager import is_document_allowed_in_current_mode, get_documents_for_mode

        # Privacy mode validation
        if is_private_mode():
            if document and not is_document_allowed_in_current_mode(document, "private"):
                logger.warning(f"Private mode active: blocked access to public document '{document}'")
                return []
            private_docs = get_documents_for_mode("private")
            if not private_docs:
                logger.info("Private mode active: zero private documents exist in storage.")
                return []

        # If query is asking for a summary/overview and a document is provided, use stratified whole-document retrieval
        if (query_type == "summary") and document:
            return await self.retrieve_document_summary(document, query)

        # Determine retrieval strategy based on query type
        strategy = self._get_strategy(query_type)
        sub_queries = decompose_query(query)
        effective_final_k = self.final_k
        if len(sub_queries) > 1 or query_type in ("comparison", "cross_page", "multimodal"):
            effective_final_k = max(self.final_k, 8)

        data_dir = DATA_DIR
        active_mode = "private" if is_private_mode() else "normal"
        allowed_docs = get_documents_for_mode(active_mode)

        # Build base filter
        base_filter: Dict[str, Any] = {}
        if document:
            base_filter["source"] = os.path.join(data_dir, document)
        elif is_private_mode() and len(allowed_docs) == 1:
            base_filter["source"] = os.path.join(data_dir, allowed_docs[0])

        # Build parallel retrieval tasks across sub-queries (and per document for unfiltered multi-doc queries)
        tasks = []
        for sub_q in sub_queries:
            sub_filter = dict(base_filter)
            if not document and len(allowed_docs) > 1:
                matched_doc = _match_document_for_subquery(sub_q, allowed_docs)
                if matched_doc:
                    sub_filter["source"] = os.path.join(data_dir, matched_doc)

            tasks.append(self._text_retrieval(sub_q, strategy["text_k"], sub_filter))
            tasks.append(self._lexical_retrieval(sub_q, strategy["text_k"], sub_filter))

            if ENABLE_TABLE_RETRIEVAL and strategy["include_tables"]:
                tasks.append(self._table_retrieval(sub_q, strategy["table_k"], sub_filter))

            if ENABLE_VISUAL_RETRIEVAL and strategy["include_visual"]:
                tasks.append(self._visual_retrieval(sub_q, strategy["visual_k"], sub_filter))

        # When searching across multiple documents without explicit document filter,
        # ensure every workspace document gets direct candidate representation.
        if not document and 2 <= len(allowed_docs) <= 6 and (
            len(sub_queries) > 1 or query_type in ("comparison", "cross_page", "multimodal")
        ):
            per_doc_k = max(3, strategy["text_k"] // 2)
            for doc_name in allowed_docs:
                doc_filter = {"source": os.path.join(data_dir, doc_name)}
                tasks.append(self._text_retrieval(query, per_doc_k, doc_filter))
                tasks.append(self._lexical_retrieval(query, per_doc_k, doc_filter))

        results_lists = await asyncio.gather(*tasks, return_exceptions=True)

        # Collect all candidates
        all_candidates = []
        ranked_lists = []
        for result in results_lists:
            if isinstance(result, SensitiveContentError):
                raise result
            if isinstance(result, Exception):
                logger.warning(f"Retrieval sub-task failed: {result}")
                continue
            allowed = [
                (doc, score) for doc, score in result
                if is_document_allowed_in_current_mode(os.path.basename(doc.metadata.get("source", "")))
            ]
            ranked_lists.append(allowed)
            all_candidates.extend(allowed)

        if not all_candidates and not document and not is_private_mode():
            # Fallback: simple text retrieval without filters (only allowed in public mode)
            logger.warning("No results from hybrid retrieval, falling back to simple search.")
            all_candidates = await self._text_retrieval(query, self.text_k, {})
            ranked_lists = [all_candidates] if all_candidates else []

        # Ensure strict mode isolation: purge any candidates from excluded modes
        all_candidates = [
            (doc, score) for doc, score in all_candidates
            if is_document_allowed_in_current_mode(os.path.basename(doc.metadata.get("source", "")))
        ]

        if not all_candidates:
            return []

        # Fuse and heuristic re-rank across types and diversity
        fused_candidates = self._fuse_and_rerank(all_candidates, query_type, ranked_lists)

        # Cross-Encoder Reranking: for multi-part queries, rerank per sub-query and interleave
        # so top evidence for every clause is guaranteed a slot in the final context.
        if len(sub_queries) > 1:
            return self._rerank_multi_query(sub_queries, fused_candidates, effective_final_k)

        reranked_results = reranker.rerank(
            query=query,
            candidates=fused_candidates,
            top_n=CROSS_ENCODER_TOP_N,
        )

        return reranked_results[:effective_final_k]

    def _rerank_multi_query(
        self,
        sub_queries: List[str],
        candidates: List[Tuple[Document, float]],
        final_k: int,
    ) -> List[Tuple[Document, float]]:
        """Rerank candidates per sub-query and interleave round-robin to preserve multi-part recall."""
        per_query_rankings = [
            reranker.rerank(query=sub_q, candidates=candidates, top_n=CROSS_ENCODER_TOP_N)
            for sub_q in sub_queries
        ]
        merged: List[Tuple[Document, float]] = []
        seen = set()
        max_len = max((len(r) for r in per_query_rankings), default=0)
        for rank_idx in range(max_len):
            for ranking in per_query_rankings:
                if rank_idx >= len(ranking):
                    continue
                doc, score = ranking[rank_idx]
                meta = doc.metadata or {}
                key = (meta.get("source", ""), meta.get("page", -1), doc.page_content)
                if key not in seen:
                    seen.add(key)
                    merged.append((doc, score))
                    if len(merged) >= final_k:
                        return merged
        return merged[:final_k]

    def _get_strategy(self, query_type: str) -> Dict[str, Any]:
        """Get retrieval parameters based on query type."""
        strategies = {
            "summary": {
                "text_k": 30,
                "table_k": 5,
                "visual_k": 5,
                "include_tables": True,
                "include_visual": True,
            },
            "factual": {
                "text_k": self.text_k,
                "table_k": 3,
                "visual_k": 2,
                "include_tables": True,
                "include_visual": False,
            },
            "procedural": {
                "text_k": self.text_k + 2,
                "table_k": 2,
                "visual_k": 2,
                "include_tables": True,
                "include_visual": True,
            },
            "specification": {
                "text_k": self.text_k,
                "table_k": 5,
                "visual_k": 2,
                "include_tables": True,
                "include_visual": False,
            },
            "table_lookup": {
                "text_k": 3,
                "table_k": 7,
                "visual_k": 0,
                "include_tables": True,
                "include_visual": False,
            },
            "diagram_lookup": {
                "text_k": 3,
                "table_k": 2,
                "visual_k": 7,
                "include_tables": False,
                "include_visual": True,
            },
            "component_id": {
                "text_k": 4,
                "table_k": 3,
                "visual_k": 5,
                "include_tables": True,
                "include_visual": True,
            },
            "comparison": {
                "text_k": 4,
                "table_k": 5,
                "visual_k": 2,
                "include_tables": True,
                "include_visual": False,
            },
            "troubleshooting": {
                "text_k": self.text_k + 2,
                "table_k": 3,
                "visual_k": 3,
                "include_tables": True,
                "include_visual": True,
            },
            "cross_page": {
                "text_k": self.text_k + 3,
                "table_k": 3,
                "visual_k": 3,
                "include_tables": True,
                "include_visual": True,
            },
            "multimodal": {
                "text_k": 4,
                "table_k": 4,
                "visual_k": 5,
                "include_tables": True,
                "include_visual": True,
            },
        }
        return strategies.get(query_type, strategies["factual"])

    async def _text_retrieval(
        self, query: str, k: int, filter_dict: Dict
    ) -> List[Tuple[Document, float]]:
        """Standard text embedding similarity search."""
        try:
            results = await asyncio.to_thread(
                db_manager.similarity_search, query, k=k, filter_dict=filter_dict if filter_dict else None
            )
            return results
        except SensitiveContentError:
            raise
        except Exception as e:
            logger.error(f"Text retrieval failed: {e}")
            return []

    async def _lexical_retrieval(
        self, query: str, k: int, filter_dict: Dict
    ) -> List[Tuple[Document, float]]:
        """BM25 search over the active local/cloud index with mode-safe filtering."""
        try:
            return await asyncio.to_thread(self._lexical_retrieval_sync, query, k, filter_dict)
        except SensitiveContentError:
            raise
        except Exception as e:
            logger.warning("BM25 retrieval failed: %s", e)
            return []

    @staticmethod
    def _lexical_retrieval_sync(query: str, k: int, filter_dict: Dict) -> List[Tuple[Document, float]]:
        from backend.nlp import _rank_lexically
        from backend.privacy_manager import is_document_allowed_in_current_mode

        expected_source = (filter_dict or {}).get("source")
        chunks = (db_manager.get_document_chunks(os.path.basename(expected_source))
                  if expected_source else db_manager.get_all_chunks())
        filtered = []
        for chunk in chunks:
            meta = chunk.get("metadata") or {}
            if expected_source and os.path.basename(meta.get("source", "")) != os.path.basename(expected_source):
                continue
            if not is_document_allowed_in_current_mode(os.path.basename(meta.get("source", ""))):
                continue
            filtered.append(chunk)

        results = _rank_lexically(query, filtered)
        ranked = []
        for item in results:
            if item["score"] <= 0:
                continue
            chunk = item["chunk"]
            ranked.append((Document(page_content=chunk.get("content", ""), metadata=chunk.get("metadata") or {}), item["score"]))
            if len(ranked) >= k:
                break
        return ranked

    async def _table_retrieval(
        self, query: str, k: int, filter_dict: Dict
    ) -> List[Tuple[Document, float]]:
        """
        Table-specific retrieval. Uses text search but with a query
        modified to better match table content patterns.
        """
        try:
            # Enhance query for table matching
            table_query = f"table data specifications values {query}"
            results = await asyncio.to_thread(
                db_manager.similarity_search, table_query, k=k + 3, filter_dict=filter_dict if filter_dict else None
            )
            # Filter to prefer table chunks
            table_results = []
            other_results = []
            for doc, score in results:
                chunk_type = doc.metadata.get("chunk_type", "text")
                if chunk_type == "table":
                    table_results.append((doc, score * 1.1))  # Slight boost for exact table matches
                else:
                    other_results.append((doc, score))

            # Return table results first, then others up to k
            combined = table_results + other_results
            return combined[:k]
        except SensitiveContentError:
            raise
        except Exception as e:
            logger.error(f"Table retrieval failed: {e}")
            return []

    async def _visual_retrieval(
        self, query: str, k: int, filter_dict: Dict
    ) -> List[Tuple[Document, float]]:
        """
        Visual page retrieval. Searches for visual_page and figure chunks
        with query enhancement for visual content.
        """
        try:
            visual_query = f"diagram figure schematic image visual {query}"
            results = await asyncio.to_thread(
                db_manager.similarity_search, visual_query, k=k + 3, filter_dict=filter_dict if filter_dict else None
            )
            # Filter to prefer visual chunks
            visual_results = []
            other_results = []
            for doc, score in results:
                chunk_type = doc.metadata.get("chunk_type", "text")
                if chunk_type in ("visual_page", "figure", "diagram", "image"):
                    visual_results.append((doc, score * 1.1))
                else:
                    other_results.append((doc, score))

            combined = visual_results + other_results
            return combined[:k]
        except SensitiveContentError:
            raise
        except Exception as e:
            logger.error(f"Visual retrieval failed: {e}")
            return []

    def _fuse_and_rerank(
        self,
        candidates: List[Tuple[Document, float]],
        query_type: str,
        ranked_lists: Optional[List[List[Tuple[Document, float]]]] = None,
    ) -> List[Tuple[Document, float]]:
        """
        Fuse candidates from multiple retrievers, deduplicate,
        and re-rank based on relevance and diversity.
        """
        if not candidates:
            return []

        # Reciprocal Rank Fusion avoids comparing incomparable dense and BM25 scores.
        clean_ranked = [r for r in (ranked_lists or []) if r]
        if not clean_ranked:
            clean_ranked = [sorted(candidates, key=lambda item: item[1], reverse=True)]
        fused = {}
        for ranking in clean_ranked:
            for rank, (doc, _) in enumerate(ranking, start=1):
                meta = doc.metadata or {}
                key = (meta.get("source", ""), meta.get("page", -1), doc.page_content)
                if key not in fused:
                    fused[key] = [doc, 0.0]
                fused[key][1] += 1.0 / (60 + rank)
        unique_candidates = [(doc, score) for doc, score in fused.values()]

        # Apply type-based score boost based on query type
        type_boosts = self._get_type_boosts(query_type)

        reranked = []
        for doc, score in unique_candidates:
            chunk_type = doc.metadata.get("chunk_type", "text")
            boost = type_boosts.get(chunk_type, 1.0)
            reranked.append((doc, score * boost))

        # Sort by adjusted score (higher is better)
        reranked.sort(key=lambda x: x[1], reverse=True)

        # Ensure page diversity — don't return too many chunks from the same page
        diversified = self._ensure_page_diversity(reranked)

        return diversified

    def _get_type_boosts(self, query_type: str) -> Dict[str, float]:
        """Get score multipliers for chunk types based on query type."""
        boosts = {
            "table_lookup": {"table": 1.3, "text": 0.9, "figure": 0.8, "visual_page": 0.8},
            "diagram_lookup": {"figure": 1.3, "visual_page": 1.2, "text": 0.9, "table": 0.8},
            "specification": {"table": 1.2, "text": 1.0, "figure": 0.9, "visual_page": 0.9},
            "component_id": {"figure": 1.2, "visual_page": 1.1, "table": 1.1, "text": 0.9},
            "multimodal": {"visual_page": 1.1, "figure": 1.1, "table": 1.1, "text": 1.0},
        }
        return boosts.get(query_type, {"text": 1.0, "table": 1.0, "figure": 1.0, "visual_page": 1.0})

    def _ensure_page_diversity(
        self,
        candidates: List[Tuple[Document, float]],
        max_per_page: int = 3,
    ) -> List[Tuple[Document, float]]:
        """Ensure we don't return too many chunks from the same page or section."""
        page_counts = {}
        diversified = []

        for doc, score in candidates:
            meta = doc.metadata or {}
            source = meta.get("source", "")
            page = meta.get("page", -1)

            # Route to appropriate diversity key based on document format
            if page is not None and isinstance(page, int) and page >= 0:
                page_key = (source, f"p_{page}")
            elif meta.get("slide_number") is not None:
                page_key = (source, f"slide_{meta.get('slide_number')}")
            elif meta.get("sheet_name"):
                page_key = (source, f"sheet_{meta.get('sheet_name')}")
            elif meta.get("paragraph_number") is not None:
                page_key = (source, f"sec_{meta.get('section', '')}")
            else:
                # For unpaginated raw text files (MD, TXT, CSV), do not artificially cap the whole document
                diversified.append((doc, score))
                continue

            count = page_counts.get(page_key, 0)
            if count < max_per_page:
                diversified.append((doc, score))
                page_counts[page_key] = count + 1

        return diversified


# Module-level singleton
hybrid_retriever = HybridRetriever()
