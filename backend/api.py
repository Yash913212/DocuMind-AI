"""
Multimodal RAG API — FastAPI application.

Preserves all original endpoints and adds new multimodal capabilities:
- Page-aware PDF processing with table/figure extraction
- Hybrid retrieval (text + table + visual)
- Technical manual mode with structured citations
- Enhanced document library with processing metadata

Original endpoints preserved:
  POST /chat, POST /upload, GET /documents, DELETE /documents/{name},
  GET /files/{name}, GET /search, POST /quiz, GET /map,
  POST /clear, GET /health
"""

import asyncio
import datetime
import json
import logging
import os
import re
import time
import tempfile
from anyio import to_thread
from functools import partial
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

try:
    from ddgs import DDGS
except ImportError:
    from duckduckgo_search import DDGS
from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from langchain_core.documents import Document

from backend.config import (
    CORS_ORIGINS,
    DATA_DIR,
    MAX_UPLOAD_MB,
    RETRIEVAL_K,
    ENABLE_TECHNICAL_MODE,
    PAGE_IMAGES_DIR,
    EMBEDDING_MODEL,
    ensure_data_directories,
    get_privacy_mode,
    set_privacy_mode,
    set_request_privacy_mode,
    is_private_mode,
)
from backend.database import db_manager
from backend.document_map import build_document_map, document_vectors
from backend.privacy_manager import (
    ensure_privacy_manifest,
    get_file_privacy,
    set_file_privacy,
    delete_file_privacy,
    get_documents_for_mode,
    is_document_allowed_in_current_mode,
)
from backend.conversation_manager import (
    ensure_conversations_file,
    get_conversations_for_document,
    save_document_conversation,
    get_document_conversation_stats,
    delete_document_conversations,
    delete_workspace_conversations,
)
from backend.evidence import check_evidence
from backend.followups import generate_suggestions
from backend.citations import citation_issues, clean_answer_stream
from backend.measurements import count_change, extract_direct_field, extract_measurement, measurement_label, measurement_candidates
from backend.catalog import inventory_question, indexed_names, catalog_events
from backend.llm import (
    create_qa_chain,
    create_llm_instance,
    classify_query_type,
    format_context_for_technical_prompt,
    format_context_for_summary_prompt,
    is_summary_query,
    verified_summary_points,
)
from backend.models import (
    ChatRequest,
    QuizRequest,
    ModeRequest,
    CompareRequest,
    NLPAnalyzeRequest,
)
from backend.ingestion.pdf_processor import artifact_prefix, document_page_png
from backend.ingestion.processor import process_document, sse
from backend.ingestion.streaming import with_keepalive
from backend.mode_isolation import ModeIsolationMiddleware
from backend.sensitive_content import (
    SensitiveContentError, PRIVATE_ONLY_MESSAGE, require_safe_normal_content,
)
from backend.retrieval.hybrid import hybrid_retriever
from backend.comparison import compare_documents
from backend.knowledge_graph import generate_knowledge_graph, clear_knowledge_graph_cache, read_map_chunks
from backend.nlp import analyze_nlp_query

from backend.storage_errors import StorageOperationError
from backend.study import parse_study_output, select_context, study_prompt, cloze_cards
from backend.ingestion.ocr import begin_ocr_request, requested_languages, validate_requested_models, ocr_capabilities

# ── Logging ──
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)
FOLLOWUP_TIMEOUT_SECONDS = 3.0

# ── Global State ──
qa_chain = None
qa_chain_technical = None
qa_chain_summary = None
llm_instance = None
_pipeline_task = None
upload_lock = asyncio.Lock()
active_uploads = set()


def resolve_target_document(
    query: str,
    requested_doc: Optional[str] = None,
    history: Optional[List[Any]] = None,
) -> Optional[str]:
    """Resolve which document is being referenced in a query, request, or conversation history."""
    active_mode = get_privacy_mode()

    if requested_doc and requested_doc != "ALL":
        doc_clean = secure_filename(requested_doc)
        if is_document_allowed_in_current_mode(doc_clean, active_mode):
            return doc_clean
        # In private mode, do NOT resolve to public document
        if active_mode == "private":
            return None
        return doc_clean

    q_lower = query.lower()

    # Extract text from history (e.g. uploaded file announcements, prior Q&A)
    hist_text = ""
    if history:
        for msg in history:
            c = getattr(msg, "content", "") if not isinstance(msg, dict) else msg.get("content", "")
            hist_text += " " + str(c).lower()

    try:
        available = [
            f for f in os.listdir(DATA_DIR)
            if f.lower().endswith(('.pdf', '.docx', '.xlsx', '.pptx', '.md', '.txt', '.csv', '.jpg', '.jpeg', '.png', '.webp'))
            and is_document_allowed_in_current_mode(f, active_mode)
        ]
        # Sort by mtime descending (most recently modified/uploaded first)
        available.sort(key=lambda f: os.path.getmtime(os.path.join(DATA_DIR, f)), reverse=True)
    except Exception:
        available = []

    # Only infer a file from its complete name; common words such as "report"
    # should not select one of several unrelated files.
    def mentions_file(text, name):
        stem = os.path.splitext(name)[0].lower()
        pattern = r"[ _-]+".join(re.escape(word) for word in re.split(r"[ _-]+", stem))
        return bool(re.search(r"(?<!\w)" + pattern + r"(?!\w)", text))

    for text in (q_lower, hist_text):
        matches = [doc for doc in available if mentions_file(text, doc)]
        if len(matches) == 1:
            return matches[0]

    return None


def ensure_runtime_storage() -> None:
    """Ensure the data directory and persistent state JSON files exist."""
    ensure_data_directories(DATA_DIR)
    ensure_privacy_manifest()
    ensure_conversations_file()


def init_rag_pipeline():
    """Initialize RAG pipeline components."""
    global qa_chain, qa_chain_technical, qa_chain_summary, llm_instance
    logger.info("Initializing RAG pipeline...")

    ensure_runtime_storage()

    # Initialize database
    db_manager.initialize()

    # Create LLM chains
    # Publish readiness only after all three chains are usable.
    general, model = create_qa_chain(technical_mode=False)
    technical, _ = create_qa_chain(technical_mode=True)
    summary, _ = create_qa_chain(summary_mode=True)
    qa_chain_technical, qa_chain_summary, llm_instance = technical, summary, model
    qa_chain = general

    logger.info("RAG pipeline initialized.")


async def _initialize_pipeline():
    try:
        await asyncio.to_thread(init_rag_pipeline)
        return True
    except Exception as exc:
        logger.error("RAG initialization failed: %s", exc)
        return False


def _start_pipeline():
    """Share one warmup between startup and concurrent first requests."""
    global _pipeline_task
    if _pipeline_task is None or _pipeline_task.done():
        _pipeline_task = asyncio.create_task(_initialize_pipeline())
    return _pipeline_task


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _pipeline_task
    ensure_runtime_storage()
    def warm_library(task):
        if not task.cancelled() and task.result() and db_manager.embedding is not None:
            _start_document_load(get_privacy_mode())

    _start_pipeline().add_done_callback(warm_library)
    try:
        yield
    finally:
        await asyncio.shield(_pipeline_task)
        _pipeline_task = None
        if _DOCUMENT_LOADS:
            await asyncio.gather(*_DOCUMENT_LOADS.values(), return_exceptions=True)
        invalidate_documents_cache()


app = FastAPI(
    title="Multimodal RAG for Technical Manuals",
    description="A multimodal retrieval-augmented generation system for complex technical documentation.",
    version="2.0.0",
    lifespan=lifespan,
)




@app.middleware("http")
async def check_browser_origin(request, call_next):
    origin = request.headers.get("origin")
    if origin and origin not in CORS_ORIGINS:
        return JSONResponse({"detail": "Unrecognized workspace origin."}, status_code=403)
    return await call_next(request)


app.add_middleware(ModeIsolationMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StorageOperationError)
async def storage_error_handler(request, exc):
    return JSONResponse(status_code=503, content={"detail": "Storage operation failed. Restore storage and retry."})


@app.exception_handler(SensitiveContentError)
async def sensitive_content_error(request, exc):
    return JSONResponse({"detail": str(exc), "code": "private_mode_required"}, status_code=403)


def private_only_response():
    async def events():
        yield sse({"type": "sources", "sources": [], "query_type": "privacy"})
        yield sse({"type": "content", "token": PRIVATE_ONLY_MESSAGE})
        yield sse({"type": "end", "suggestions": ["Switch to Private mode for personal documents"]})
    return StreamingResponse(events(), media_type="text/event-stream")


# ── Utility Functions ──

def secure_filename(name: str) -> str:
    name = os.path.basename(name.replace("\\", "/"))
    name = re.sub(r"[^\w\-. ]", "_", name)
    return name.strip() or "upload.pdf"


UPLOAD_EXTENSIONS = {".pdf", ".md", ".txt", ".csv", ".jpg", ".jpeg", ".png", ".webp", ".docx", ".xlsx", ".pptx"}


def registered_document(name):
    if (name != secure_filename(name) or os.path.splitext(name)[1].lower() not in UPLOAD_EXTENSIONS
            or name not in get_documents_for_mode(get_privacy_mode())):
        raise HTTPException(status_code=404, detail="Document not found in the active workspace.")
    return name


async def ensure_rag_ready():
    if qa_chain is None and not await asyncio.shield(_start_pipeline()):
        raise HTTPException(status_code=503, detail="Document search unavailable. Check the backend logs and retry.")


# ═══════════════════════════════════════════════════════════════
# EXISTING ENDPOINTS (preserved with enhancements)
# ═══════════════════════════════════════════════════════════════


@app.get("/health")
async def health():
    from backend.llm import _is_ollama_available
    warming = _pipeline_task is not None and not _pipeline_task.done()
    return {
        "status": "ok" if qa_chain is not None or warming else "degraded",
        "warming_up": warming,
        "rag_initialized": qa_chain is not None,
        "technical_mode_available": ENABLE_TECHNICAL_MODE,
        "ollama_available": await asyncio.to_thread(_is_ollama_available),
        "privacy_mode": get_privacy_mode(),
        "version": "2.0.0",
    }


@app.post("/clear")
async def clear_db():
    await ensure_rag_ready()
    names = list(get_documents_for_mode(get_privacy_mode()))
    if any(name in active_uploads for name in names):
        raise HTTPException(409, "Wait for active uploads to finish.")
    for name in names:
        await delete_document(name)
    invalidate_documents_cache()
    return {"status": "cleared", "deleted": len(names)}


@app.post("/chat")
async def chat(request: ChatRequest):
    """
    Chat endpoint with optional technical mode and automated whole-document summarization.
    """
    global qa_chain, qa_chain_technical, qa_chain_summary, llm_instance
    active_mode = get_privacy_mode()
    if request.privacy_mode is not None and request.privacy_mode != active_mode:
        raise HTTPException(status_code=409, detail="Workspace mode changed. Refresh before asking again.")
    set_request_privacy_mode(active_mode)
    try:
        require_safe_normal_content(request.query, request.document,
                                    "\n".join(msg.content for msg in (request.history or [])))
    except SensitiveContentError:
        return private_only_response()
    if request.document and request.document != "ALL":
        registered_document(request.document)
    await ensure_rag_ready()
    answer_llm = llm_instance
    summary_chain = qa_chain_summary

    # Resolve target document if mentioned in query, selected, or referenced in conversation history
    target_document = resolve_target_document(request.query, request.document, request.history)
    private_user_context = ""
    if active_mode == "private":
        supplied = [m.content for m in (request.history or []) if m.role == "user"]
        private_user_context = "\n".join(supplied + [request.query])
    is_summary = is_summary_query(request.query)
    use_technical = ENABLE_TECHNICAL_MODE if request.technical_mode is None else request.technical_mode

    if request.document and request.document != "ALL":
        registered_document(request.document)
    inventory = inventory_question(request.query)
    plural_summary = bool(re.search(r"\b(?:all|my|our|these|the|both|each|uploaded)\s+(?:of the )?(?:documents|files)\b", request.query, re.I))
    generic_summary = bool(re.fullmatch(
        r"(?:(?:please|can you|could you|give me|show me|provide|what is|what's)\s+)*"
        r"(?:a |the |brief |short |overall )*(?:summary|summari[sz]e|recap|overview)"
        r"(?: (?:them|it|everything|please|for me|of them|of it))*[?!. ]*", request.query.strip(), re.I))
    has_private_history = active_mode == "private" and any(
        m.role == "user" and m.content.strip() for m in (request.history or [])
    )
    if inventory or (is_summary and (plural_summary or (
        generic_summary and not target_document and not has_private_history
    ))):
        names = await asyncio.to_thread(indexed_names)
        return StreamingResponse(catalog_events(names, is_summary, answer_llm), media_type="text/event-stream")

    # ── Private Mode Security & Isolation ──
    if active_mode == "private":
        if request.document and request.document != "ALL" and not is_document_allowed_in_current_mode(request.document, "private"):
            async def private_blocked_stream():
                yield sse({"type": "sources", "sources": [], "query_type": "status"})
                yield sse({
                    "type": "content",
                    "token": f"🔒 **Private Mode Security Alert**: The requested file `{request.document}` is a public mode document and cannot be accessed in Private Mode.\n\nPublic mode files are strictly excluded from Private Mode. Please upload a document in Private Mode to query it.",
                })
                yield sse({"type": "end", "suggestions": ["Upload a private document", "Switch to Normal mode"]})
            return StreamingResponse(private_blocked_stream(), media_type="text/event-stream")

        private_docs = get_documents_for_mode("private")
        if not target_document and not private_docs and not private_user_context:
            async def empty_private_stream():
                yield sse({"type": "sources", "sources": [], "query_type": "status"})
                yield sse({
                    "type": "content",
                    "token": "🔒 **Private Mode Active**: Air-gapped local intelligence.\n\nNo private documents have been uploaded yet, and public mode files are strictly excluded. Please drop or upload a document here to begin querying locally with Ollama.",
                })
                yield sse({"type": "end", "suggestions": ["Upload a private document", "Switch to Normal mode"]})
            return StreamingResponse(empty_private_stream(), media_type="text/event-stream")

    # Determine query classification and chain
    query_type = "factual"
    if is_summary:
        query_type = "summary"
        chain = summary_chain
    else:
        chain = qa_chain_technical if use_technical else qa_chain
        if use_technical and measurement_label(request.query):
            query_type = "specification"
        elif use_technical:
            try:
                query_type = await asyncio.to_thread(
                    classify_query_type, request.query, answer_llm
                )
                logger.info(f"Query classified as: {query_type}")
                if query_type == "summary":
                    chain = summary_chain
            except Exception as e:
                logger.warning(f"Query classification failed: {e}")

    # ── Step 2: Retrieval ──
    if query_type == "summary" and target_document:
        docs_with_scores = await hybrid_retriever.retrieve(
            query=request.query,
            document=target_document,
            query_type="summary",
            technical_mode=True,
        )
    elif use_technical:
        docs_with_scores = await hybrid_retriever.retrieve(
            query=request.query,
            document=target_document,
            query_type=query_type,
            technical_mode=True,
        )
    else:
        # Original retrieval path
        search_kwargs = {"k": RETRIEVAL_K}
        if target_document:
            doc_path = os.path.join(DATA_DIR, secure_filename(target_document))
            search_kwargs["filter_dict"] = {"source": doc_path}

        docs_with_scores = await asyncio.to_thread(
            db_manager.similarity_search,
            request.query,
            **search_kwargs,
        )

    try:
        require_safe_normal_content("\n".join(doc.page_content for doc, _ in docs_with_scores))
    except SensitiveContentError:
        return private_only_response()

    # ── Step 3: Web search augmentation (disabled in private mode or summary mode) ──
    async def fetch_web_search():
        if request.temporary or not request.allow_web:
            return []
        if is_private_mode():
            logger.info("Private mode enabled: skipping external web search.")
            return []
        if query_type == "summary" or target_document:
            return []
        def _search():
            try:
                results = DDGS().text(request.query, max_results=3)
                docs = []
                for r in results:
                    docs.append(
                        Document(
                            page_content=r.get("body", ""),
                            metadata={"source": f"Web: {r.get('title')}", "page": -1},
                        )
                    )
                return docs
            except Exception as e:
                logger.warning(f"Web search error: {e}")
                return []
        return await asyncio.to_thread(_search)

    web_docs = await fetch_web_search()

    # Build context documents
    context_docs = [doc for doc, _score in docs_with_scores]
    context_docs.extend(web_docs)
    try:
        require_safe_normal_content("\n".join(doc.page_content for doc in context_docs))
    except SensitiveContentError:
        return private_only_response()

    score_map = {doc.page_content: score for doc, score in docs_with_scores}
    for w_doc in web_docs:
        # Web results have no vector relevance score; do not invent one.
        score_map[w_doc.page_content] = 0.0

    # ── Step 4: Build source metadata ──
    sources = []
    for idx, doc in enumerate(context_docs):
        source_metadata = doc.metadata
        page = source_metadata.get("page", -1)
        source_name = source_metadata.get("source", "Unknown")
        filename_src = os.path.basename(source_name)
        chunk_type = source_metadata.get("chunk_type", "text")

        # Enhanced page string with type info
        if source_metadata.get("source_anchor"):
            page_str = source_metadata["source_anchor"]
        elif isinstance(page, int) and page >= 0:
            page_str = f"Page {page + 1} ({filename_src})"
        else:
            page_str = filename_src

        raw_score = score_map.get(doc.page_content, 0.0)
        confidence = max(0.0, min(1.0, float(raw_score)))

        source_entry = {
            "id": idx + 1,
            "text": doc.page_content[:1200],  # Limit preview while keeping table rows visible
            "page": page_str,
            "score": confidence,
            "chunk_type": chunk_type,
            "page_number": page + 1 if isinstance(page, int) and page >= 0 else None,
            "document": filename_src,
            "source_anchor": source_metadata.get("source_anchor"),
            "file_type": source_metadata.get("file_type"),
            "sheet_name": source_metadata.get("sheet_name"),
            "slide_number": source_metadata.get("slide_number"),
            "row_start": source_metadata.get("row_start"),
            "row_end": source_metadata.get("row_end"),
            "paragraph_number": source_metadata.get("paragraph_number"),
        }

        # Add type-specific metadata
        if chunk_type == "table":
            source_entry["table_title"] = source_metadata.get("table_title", "")
        elif chunk_type in ("figure", "visual_page"):
            source_entry["figure_id"] = source_metadata.get("figure_id", "")
            source_entry["image_path"] = source_metadata.get("image_path", "")
            source_entry["has_diagram"] = source_metadata.get("has_diagram", False)

        if source_metadata.get("section"):
            source_entry["section"] = source_metadata["section"]

        sources.append(source_entry)

    # ── Step 5: Format context for prompt ──
    if active_mode == "private":
        # Bound older, unsplit table and vision records as well as new passages.
        per_excerpt = min(2400, 14000 // max(len(sources), 1))
        excerpts = [
            f"[{source['id']}] {source['document']} · {source['page']}\n{doc.page_content[:per_excerpt]}"
            for source, doc in zip(sources, context_docs)
        ]
        chain_context = [Document(page_content="\n\n".join(excerpts))]
    elif query_type == "summary":
        formatted_context = format_context_for_summary_prompt(
            [(doc, score) for doc, score in docs_with_scores]
        )
        formatted_doc = Document(page_content=formatted_context, metadata={})
        chain_context = [formatted_doc]
    elif use_technical:
        formatted_context = format_context_for_technical_prompt(context_docs)
        # Replace context_docs with a single doc containing formatted context
        formatted_doc = Document(page_content=formatted_context, metadata={})
        chain_context = [formatted_doc]
    else:
        chain_context = [Document(page_content=f"[{i}] {doc.page_content}") for i, doc in enumerate(context_docs, 1)]

    if private_user_context and not context_docs:
        chain_context = [Document(page_content="User-provided information (not an indexed document):\n" + private_user_context, metadata={})]
        chain = qa_chain_technical if use_technical else qa_chain

    # ── Step 6: Stream LLM response ──
    async def generate_sse():
        yield sse({
            "type": "sources",
            "sources": sources,
            "query_type": query_type if use_technical else None,
        })

        if not sources and (target_document or not private_user_context):
            yield sse({"type": "content", "token": "I couldn't find a supporting passage. Check the selected document or upload a source, then try again."})
            yield sse({"type": "end", "suggestions": []})
            return

        history_tuples = []
        if request.history:
            for msg in request.history:
                r = getattr(msg, "role", None) if not isinstance(msg, dict) else msg.get("role")
                c = getattr(msg, "content", "") if not isinstance(msg, dict) else msg.get("content", "")
                if r and c:
                    history_tuples.append((r, c))

        if active_mode == "private":
            history_tuples = [(r, c[-700:]) for r, c in history_tuples[-4:] if r in {"assistant", "user"}]

        full_answer = ""
        try:
            inputs = {"input": request.query, "context": chain_context, "history": history_tuples}
            measurement = count_change(request.query, sources)
            if not measurement and use_technical and query_type != "summary":
                measurement = extract_measurement(request.query, sources)
            if not measurement and use_technical and query_type != "summary":
                competing = measurement_candidates(request.query, sources)
                if len(competing) > 1:
                    measurement = "The retrieved records disagree. Check each value before using it.\n\n" + "\n".join(
                        f"- {value[:100]} [{ref}]" for value, ref in list(competing.items())[:8])
            if not measurement and use_technical and query_type != "summary":
                measurement = extract_direct_field(request.query, sources)
            if measurement:
                full_answer = measurement
                yield sse({"type": "content", "token": measurement})
            elif active_mode == "private" and query_type == "summary" and context_docs:
                selection = await chain.ainvoke(inputs)
                full_answer = verified_summary_points(selection, [doc.page_content[:per_excerpt] for doc in context_docs])
                yield sse({"type": "content", "token": full_answer})
            else:
                async for chunk in clean_answer_stream(chain.astream(inputs), sources):
                    full_answer += chunk
                    yield sse({"type": "content", "token": chunk})
        except Exception as llm_err:
            logger.error(f"LLM streaming error: {llm_err}", exc_info=True)
            error_msg = (
                "\n\n⚠️ **LLM Connection Error**: Could not reach the language model. "
            )
            if is_private_mode():
                error_msg += (
                    "Private mode is enabled but the local Ollama server is not running. "
                    "Please **start Ollama** (`ollama serve`) or switch back to Normal mode."
                )
            else:
                error_msg += (
                    "Neither local Ollama nor cloud fallback models responded. "
                    "Please check your API keys and network connection."
                )
            yield sse({"type": "content", "token": error_msg})
            yield sse({"type": "end", "status": "error", "error": "Language model unavailable. Check model connection and retry.", "suggestions": [
                "Switch to Normal mode",
                "How do I start Ollama?",
                "Check system status",
            ]})
            return

        evidence = check_evidence(full_answer, sources, request.query)
        if evidence["status"] in ("unsupported", "conflict"):
            reason = ("The retrieved sources give different values for this field." if evidence["status"] == "conflict"
                      else "A measurement could not be matched to its cited excerpt.")
            warning = "\n\n> Citation check: " + reason + " Verify the original before using this answer."
            full_answer += warning
            yield sse({"type": "content", "token": warning})
        elif citation_issues(full_answer, sources):
            warning = (
                "\n\n> Citation check: the answer omitted a source location or included a page/section reference "
                "that could not be matched to retrieved evidence. Review the source cards before relying on it."
            )
            full_answer += warning
            yield sse({"type": "content", "token": warning})

        suggestions = await generate_suggestions(answer_llm, full_answer, FOLLOWUP_TIMEOUT_SECONDS) if request.include_suggestions else []

        # Automatically persist Q&A to document's conversation history
        if target_document and full_answer and not request.temporary:
            try:
                history_msgs = []
                if request.history:
                    for h in request.history:
                        r = getattr(h, "role", "user") if not isinstance(h, dict) else h.get("role", "user")
                        c = getattr(h, "content", "") if not isinstance(h, dict) else h.get("content", "")
                        if c:
                            history_msgs.append({"role": r, "content": c})
                history_msgs.append({"role": "user", "content": request.query})
                history_msgs.append({"role": "assistant", "content": full_answer})

                save_document_conversation(target_document, {
                    "id": request.session_id or f"doc_{secure_filename(target_document)}",
                    "title": f"Chat with {target_document}",
                    "privacy_mode": active_mode,
                    "updatedAt": datetime.datetime.now().isoformat(),
                    "messages": history_msgs,
                })
            except Exception as save_err:
                logger.warning("Could not auto-save document conversation", exc_info=True)
                yield sse({"type": "warning", "message": "The answer history was not saved. Restore storage and retry."})

        yield sse({"type": "end", "suggestions": suggestions, "evidence": evidence})

    return StreamingResponse(generate_sse(), media_type="text/event-stream")


@app.post("/upload")
async def upload_file(file: UploadFile = File(...), privacy_mode: Optional[str] = None, ocr_languages: Optional[str] = None):
    """Upload and process a document with multimodal extraction."""
    if file.size is not None and file.size > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"File exceeds {MAX_UPLOAD_MB}MB limit.")

    if privacy_mode is not None and privacy_mode != get_privacy_mode():
        raise HTTPException(status_code=409, detail="Workspace mode changed. Refresh before uploading again.")
    set_request_privacy_mode(get_privacy_mode())
    filename = secure_filename(file.filename or "")
    require_safe_normal_content(filename)
    ext = os.path.splitext(filename)[1].lower()

    if ext not in UPLOAD_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported file format. Supported: PDF, DOCX, XLSX, PPTX, MD, TXT, CSV, JPG, PNG, WEBP.")

    try:
        begin_ocr_request(ocr_languages)
        if requested_languages():
            validate_requested_models(requested_languages())
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    await ensure_rag_ready()

    file_path = os.path.join(DATA_DIR, filename)

    if os.path.exists(file_path) and not is_document_allowed_in_current_mode(filename):
        raise HTTPException(status_code=409, detail="This filename is already in use. Choose another filename.")

    async def upload_stream():
        if filename in active_uploads:
            yield sse({"type": "error", "message": "An upload with this filename is already in progress."})
            return
        if os.path.exists(file_path) and not is_document_allowed_in_current_mode(filename):
            yield sse({"type": "error", "message": "This filename is already in use."})
            return
        active_uploads.add(filename)
        current_mode = get_privacy_mode()
        existed = os.path.exists(file_path)
        assigned = False
        try:
            yield sse({"type": "progress", "phase": "upload", "percent": 0,
                       "detail": "Upload received. Preparing document for extraction."})
            with tempfile.TemporaryDirectory(dir=DATA_DIR) as staging_dir:
                staged_path = os.path.join(staging_dir, filename)
                size = 0
                with open(staged_path, "wb") as buffer:
                    while block := await file.read(1 << 20):
                        size += len(block)
                        if size > MAX_UPLOAD_MB * 1024 * 1024:
                            raise HTTPException(413, f"File exceeds {MAX_UPLOAD_MB}MB limit.")
                        buffer.write(block)

                set_file_privacy(filename, current_mode)
                assigned = True
                with tempfile.TemporaryFile(mode="w+", encoding="utf-8", dir=staging_dir) as spool:
                    writer = partial(db_manager.stage_private_batch, spool, file_path)
                    async for event in process_document(staged_path, filename, upload_lock, writer):
                        if json.loads(event[6:]).get("type") == "done":
                            yield sse({"type": "progress", "phase": "saving", "percent": 99,
                                       "detail": "Saving the complete document index."})
                            await to_thread.run_sync(db_manager.publish_upload, spool, staged_path, file_path)
                            clear_knowledge_graph_cache()
                            invalidate_documents_cache()
                        yield event
        except SensitiveContentError:
            yield sse({"type": "error", "code": "private_mode_required", "message": PRIVATE_ONLY_MESSAGE})
        except HTTPException as exc:
            yield sse({"type": "error", "message": str(exc.detail)})
        except Exception:
            logger.exception("Upload failed for %s", filename)
            yield sse({"type": "error", "message": "Failed to index this document."})
        finally:
            if assigned and not existed and not os.path.exists(file_path):
                delete_file_privacy(filename)
            active_uploads.discard(filename)

    return StreamingResponse(
        with_keepalive(upload_stream()), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class DocumentPrivacyUpdate(BaseModel):
    privacy_mode: str  # "private" or "normal"


# ── Documents List Cache for fast UI responsiveness ──
_DOCUMENTS_CACHE = {}  # mode -> (completion time, compact per-file index)
_DOCUMENT_LOADS = {}
_DOCUMENTS_REFRESH = 60.0
_DOCUMENTS_MAX_AGE = 300.0


def invalidate_documents_cache():
    _DOCUMENTS_CACHE.clear()
    # Detach old reads. They cannot publish after upload, deletion or reclassification.
    _DOCUMENT_LOADS.clear()
    clear_knowledge_graph_cache()


async def _refresh_document_index(mode):
    set_request_privacy_mode(mode)
    try:
        index = await asyncio.to_thread(_build_document_index, mode)
        if _DOCUMENT_LOADS.get(mode) is asyncio.current_task():
            _DOCUMENTS_CACHE[mode] = (time.monotonic(), index)
    except Exception as exc:
        logger.warning("Library refresh failed (%s)", type(exc).__name__)
        raise StorageOperationError("Could not load document index") from exc
    finally:
        if _DOCUMENT_LOADS.get(mode) is asyncio.current_task():
            _DOCUMENT_LOADS.pop(mode)


def _start_document_load(mode):
    task = _DOCUMENT_LOADS.get(mode)
    if task is None:
        task = asyncio.create_task(_refresh_document_index(mode))
        _DOCUMENT_LOADS[mode] = task
        # A background refresh may have no waiting HTTP client.
        task.add_done_callback(lambda done: None if done.cancelled() else done.exception())
    return task


async def _document_index(mode):
    while True:
        cached = _DOCUMENTS_CACHE.get(mode)
        if cached:
            age = time.monotonic() - cached[0]
            if age < _DOCUMENTS_MAX_AGE:
                if age >= _DOCUMENTS_REFRESH:
                    _start_document_load(mode)
                return cached[1]
        # Concurrent clients share the read. A disconnect cannot cancel it.
        await asyncio.shield(_start_document_load(mode))
        # Recheck in case a concurrent mutation invalidated the completed read.


@app.post("/documents/{name}/privacy")
async def update_document_privacy(name: str, req: DocumentPrivacyUpdate):
    safe_name = registered_document(name)
    if req.privacy_mode not in ("normal", "private"):
        raise HTTPException(status_code=400, detail="privacy_mode must be 'normal' or 'private'.")
    old_mode = get_file_privacy(safe_name)
    if req.privacy_mode != old_mode:
        raise HTTPException(403, "Documents are locked to their upload mode and cannot be moved between Normal and Private modes.")
    if old_mode != get_privacy_mode():
        raise HTTPException(status_code=404, detail="Document not found in the active mode.")
    if safe_name in active_uploads:
        raise HTTPException(409, "Wait for the document update to finish.")
    active_uploads.add(safe_name)
    try:
        if old_mode != req.privacy_mode:
            await to_thread.run_sync(db_manager.prepare_document_privacy_change, safe_name, req.privacy_mode)
        mode = set_file_privacy(safe_name, req.privacy_mode)
        invalidate_documents_cache()
        return {"name": safe_name, "privacy_mode": mode}
    finally:
        active_uploads.discard(safe_name)


@app.get("/documents")
async def list_documents(mode: Optional[str] = None):
    """List documents with enhanced multimodal metadata, filtered by active privacy mode."""
    await ensure_rag_ready()
    active_mode = get_privacy_mode()
    if mode and mode != active_mode:
        raise HTTPException(409, "Workspace mode changed. Refresh the document library.")

    index = await _document_index(active_mode)
    return await asyncio.to_thread(_enrich_document_index, index, active_mode)


def _build_document_index(active_mode):
    metadatas = db_manager.get_all_documents_metadata()
    allowed = set(get_documents_for_mode(active_mode))
    docs = {}
    for meta in metadatas:
        if not meta:
            continue
        source = meta.get("source")
        if not source:
            continue

        name = os.path.basename(source)
        # Exclude documents that do not belong to the active mode!
        if name not in allowed:
            continue

        if name not in docs:
            docs[name] = {
                "name": name,
                "chunks": 0,
                "pages": set(),
                "size": 0,
                "type": "unknown",
                "uploaded_at": None,
                "source": source,
                "tables": 0,
                "figures": 0,
                "images": 0,
                "visual_pages": 0,
                "text_indexed": False,
                "tables_indexed": False,
                "visual_indexed": False,
                "multimodal_ready": False,
                "chunk_types": set(),
                "privacy_mode": active_mode,
            }

        if "visual_analysis_enabled" in meta:
            docs[name]["visual_analysis"] = {key: meta.get("visual_analysis_" + key, 0) for key in ("enabled", "eligible", "analyzed", "failed")}
        docs[name]["chunks"] += 1
        page = meta.get("page")
        if page is not None:
            docs[name]["pages"].add(page)

        chunk_type = meta.get("chunk_type", "text")
        docs[name]["chunk_types"].add(chunk_type)

        if chunk_type == "table":
            docs[name]["tables"] += 1
        elif chunk_type == "figure":
            docs[name]["figures"] += 1
        elif chunk_type == "image":
            docs[name]["images"] += 1
        elif chunk_type == "visual_page":
            docs[name]["visual_pages"] += 1

    # Collapse chunk metadata before caching it.
    for name, info in docs.items():
        info["pages"] = len(info["pages"])
        info["text_indexed"] = "text" in info["chunk_types"]
        info["tables_indexed"] = "table" in info["chunk_types"]
        info["visual_indexed"] = "visual_page" in info["chunk_types"] or "figure" in info["chunk_types"]
        info["multimodal_ready"] = info["text_indexed"] and (info["tables_indexed"] or info["visual_indexed"])
        info["chunk_types"] = list(info["chunk_types"])  # Convert set to list for JSON

    return docs


def _enrich_document_index(index, active_mode):
    # Never serve cached permissions, conversation excerpts or file stats.
    allowed = set(get_documents_for_mode(active_mode))
    conv_stats = get_document_conversation_stats(active_mode)
    docs = {name: dict(info) for name, info in index.items() if name in allowed}
    for name, info in docs.items():
        d_stat = conv_stats.get(name, {})
        info["conversation_count"] = d_stat.get("session_count", 0)
        info["total_queries"] = d_stat.get("total_queries", 0)
        info["last_active"] = d_stat.get("last_active")
        info["last_query"] = d_stat.get("last_query")

        file_path = os.path.join(DATA_DIR, name)
        if os.path.exists(file_path):
            stat = os.stat(file_path)
            info["size"] = stat.st_size
            info["uploaded_at"] = datetime.datetime.fromtimestamp(
                stat.st_mtime
            ).isoformat()
            info["type"] = os.path.splitext(name)[1].lower()

    return list(docs.values())


@app.get("/ocr/languages")
async def get_ocr_languages():
    return ocr_capabilities()


@app.delete("/conversations")
async def delete_conversations(privacy_mode: str, session_id: Optional[str] = None):
    mode = get_privacy_mode()
    if privacy_mode != mode:
        raise HTTPException(409, "Workspace mode changed.")
    deleted = delete_workspace_conversations(mode, get_documents_for_mode(mode), session_id)
    invalidate_documents_cache()
    return {"status": "deleted", "deleted": deleted}


@app.get("/documents/{name}/conversations")
async def get_document_conversations_endpoint(name: str):
    """Retrieve all past conversation sessions recorded for a specific document."""
    safe_name = registered_document(name)
    mode = get_privacy_mode()
    if not is_document_allowed_in_current_mode(safe_name, mode):
        raise HTTPException(status_code=403, detail="Document not accessible in current mode.")
    conversations = get_conversations_for_document(safe_name, mode)
    require_safe_normal_content(json.dumps(conversations))
    return conversations


class ConversationSessionSave(BaseModel):
    id: str
    title: Optional[str] = None
    messages: List[Dict[str, Any]]
    updatedAt: Optional[str] = None
    privacy_mode: Optional[str] = None


@app.post("/documents/{name}/conversations")
async def save_document_conversation_endpoint(name: str, session: ConversationSessionSave):
    """Save or update a conversation session tied to a specific document."""
    safe_name = registered_document(name)
    if session.privacy_mode and session.privacy_mode != get_privacy_mode():
        raise HTTPException(409, "Conversation mode changed.")
    require_safe_normal_content(session.title, json.dumps(session.messages))
    save_document_conversation(safe_name, {**session.model_dump(), "privacy_mode": get_privacy_mode()})
    return {"status": "saved", "document": safe_name, "id": session.id}


@app.delete("/documents/{name}")
async def delete_document(name: str):
    await ensure_rag_ready()
    safe_name = registered_document(name)
    if not is_document_allowed_in_current_mode(safe_name):
        raise HTTPException(status_code=404, detail="Document not found in the active mode.")
    if safe_name in active_uploads:
        raise HTTPException(409, "Wait for the document update to finish.")
    file_path = os.path.join(DATA_DIR, safe_name)

    # Delete from database
    deleted = db_manager.delete_document(safe_name)
    delete_document_conversations(safe_name)
    delete_file_privacy(safe_name)

    # Delete file
    if os.path.exists(file_path):
        os.remove(file_path)

    # Clean up page images and extracted images
    for subdir in [PAGE_IMAGES_DIR, os.path.join(DATA_DIR, "extracted_images")]:
        if os.path.isdir(subdir):
            safe = artifact_prefix(safe_name)
            for f in os.listdir(subdir):
                if f.startswith(safe):
                    fp = os.path.join(subdir, f)
                    if os.path.isfile(fp):
                        os.remove(fp)

    clear_knowledge_graph_cache()
    invalidate_documents_cache()
    return {"status": "success", "deleted": name, "chunks_deleted": deleted}


@app.get("/files/{name}")
async def get_file(name: str):
    set_request_privacy_mode(get_privacy_mode())
    safe_name = registered_document(name)
    if not is_private_mode():
        await ensure_rag_ready()
        require_safe_normal_content(safe_name)
        await asyncio.to_thread(db_manager.get_document_chunks, safe_name)  # Screens legacy indexed content.
    if not is_document_allowed_in_current_mode(safe_name):
        raise HTTPException(status_code=404, detail="File not found in the active mode.")
    file_path = os.path.join(DATA_DIR, safe_name)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)


@app.get("/search")
async def search_documents(q: str):
    require_safe_normal_content(q)
    await ensure_rag_ready()
    docs_with_scores = await asyncio.to_thread(
        db_manager.similarity_search, q, k=5
    )
    results = []
    for doc, score in docs_with_scores:
        require_safe_normal_content(doc.page_content)
        meta = doc.metadata
        results.append({
            "text": doc.page_content,
            "source": os.path.basename(meta.get("source", "")),
            "page": meta.get("page", 0) + 1 if isinstance(meta.get("page"), int) else 0,
            "score": max(0.0, min(1.0, score)),
            "chunk_type": meta.get("chunk_type", "text"),
        })
    return results


@app.post("/quiz")
async def generate_quiz(request: QuizRequest):
    set_request_privacy_mode(get_privacy_mode())
    registered_document(request.document)
    await ensure_rag_ready()
    def study_context():
        chunks = db_manager.get_document_chunks(request.document)
        if not chunks:
            raise HTTPException(status_code=404, detail="Document chunks not found")
        require_safe_normal_content("\n".join(c.get("content") or "" for c in chunks))
        return select_context(chunks)

    context_str = await asyncio.to_thread(study_context)
    if not context_str:
        raise HTTPException(422, "No readable material was found for study.")
    prompt = study_prompt(request.kind, request.count, context_str)

    try:
        result_obj = await asyncio.to_thread(llm_instance.invoke, prompt)
    except Exception as llm_err:
        logger.error(f"Quiz LLM error: {llm_err}", exc_info=True)
        detail = "Could not reach the language model to generate the quiz."
        if is_private_mode():
            detail += " Private mode is on but Ollama is not running. Start Ollama or switch to Normal mode."
        raise HTTPException(status_code=503, detail=detail)
    result = result_obj.content if hasattr(result_obj, "content") else str(result_obj)

    try:
        return parse_study_output(result, request.kind, request.count, context_str)
    except (ValueError, TypeError):
        if request.kind == "flashcards":
            cards = cloze_cards(context_str, request.count)
            if cards:
                return cards
        raise HTTPException(502, "Could not verify the study answers against the document. Try fewer items.")


def check_map_scope(document, privacy_mode):
    active = get_privacy_mode()
    if privacy_mode is not None and privacy_mode != active:
        raise HTTPException(status_code=409, detail="Workspace changed. Reload the document list.")
    set_request_privacy_mode(active)
    if document is not None:
        registered_document(document)
        require_safe_normal_content(document)


@app.get("/documents/{name}/map")
async def get_document_map(name: str, privacy_mode: Optional[str] = None):
    check_map_scope(name, privacy_mode)
    chunks = await read_map_chunks(name)
    contents = await asyncio.to_thread(build_document_map, name, chunks)
    return JSONResponse(contents, headers={"Cache-Control": "no-store"})


@app.get("/map")
async def get_knowledge_map(document: Optional[str] = None, privacy_mode: Optional[str] = None):
    check_map_scope(document, privacy_mode)
    await ensure_rag_ready()
    from backend.map_projection import project_map
    data = await asyncio.to_thread(db_manager.get_all_with_embeddings)
    if document is not None:
        data = await asyncio.to_thread(document_vectors, document, data)
    return await asyncio.to_thread(project_map, data)


# ═══════════════════════════════════════════════════════════════
# NEW ENDPOINTS
# ═══════════════════════════════════════════════════════════════


@app.get("/documents/{name}/pages/{page_number}")
async def get_page_image(name: str, page_number: int):
    """Serve a rendered page image for the PDF viewer."""
    set_request_privacy_mode(get_privacy_mode())
    source_name = registered_document(name)
    if not is_private_mode():
        await ensure_rag_ready()
        require_safe_normal_content(source_name)
        await asyncio.to_thread(db_manager.get_document_chunks, source_name)
    if not is_document_allowed_in_current_mode(source_name):
        raise HTTPException(status_code=404, detail="Page image not found in the active mode.")
    if not source_name.lower().endswith(".pdf") or page_number < 0:
        raise HTTPException(404, "Page not found.")
    try:
        png = await asyncio.to_thread(document_page_png, os.path.join(DATA_DIR, source_name), max(0, page_number - 1))
    except (IndexError, FileNotFoundError, ValueError):
        raise HTTPException(404, "Page not found.")
    return Response(png, media_type="image/png", headers={"Cache-Control": "no-store"})



@app.get("/documents/{name}/info")
async def get_document_info(name: str):
    """Get detailed processing info for a document."""
    set_request_privacy_mode(get_privacy_mode())
    await ensure_rag_ready()
    chunks = await asyncio.to_thread(db_manager.get_document_chunks, registered_document(name))

    if not chunks:
        raise HTTPException(status_code=404, detail="Document not found")

    info = {
        "name": name,
        "total_chunks": len(chunks),
        "chunk_types": {},
        "pages": set(),
        "sections": set(),
        "tables": [],
        "figures": [],
    }

    for chunk in chunks:
        meta = chunk.get("metadata", {})
        if "visual_analysis_enabled" in meta:
            info["visual_analysis"] = {key: meta.get("visual_analysis_" + key, 0) for key in ("enabled", "eligible", "analyzed", "failed")}
        ct = meta.get("chunk_type", "text")
        info["chunk_types"][ct] = info["chunk_types"].get(ct, 0) + 1

        page = meta.get("page")
        if page is not None:
            info["pages"].add(page)

        section = meta.get("section")
        if section:
            info["sections"].add(section)

        if ct == "table":
            info["tables"].append({
                "title": meta.get("table_title", ""),
                "page": page + 1 if isinstance(page, int) else None,
            })
        elif ct == "figure":
            info["figures"].append({
                "figure_id": meta.get("figure_id", ""),
                "page": page + 1 if isinstance(page, int) else None,
            })

    info["pages"] = sorted(info["pages"], key=lambda p: int(p) if str(p).isdigit() else 0)
    info["sections"] = sorted([str(s) for s in info["sections"] if s])

    return info


# ── Privacy Mode Endpoints ──

def privacy_policy(mode):
    """Report application routing controls, not host-level network isolation."""
    private = mode == "private"
    return {
        "external_search_allowed": not private,
        "cloud_inference_allowed": not private,
        "model_downloads_allowed": not private,
        "local_vector_store": private,
        "host_network_isolation": False,
        "scope": "server-wide",
        "documents_locked_to_upload_mode": True,
        "sensitive_content_requires_private_mode": True,
    }


@app.get("/mode")
async def get_mode():
    """Get the current privacy mode ('normal' or 'private')."""
    mode = get_privacy_mode()
    return {"mode": mode, "policy": privacy_policy(mode), "message": f"System is operating in {mode} mode"}


@app.post("/mode")
async def set_mode(request: ModeRequest):
    """Set the privacy mode at runtime ('normal' or 'private')."""
    # Never let startup publish a chain for the previous workspace.
    initialized = _pipeline_task is None or await asyncio.shield(_pipeline_task)
    try:
        global qa_chain, qa_chain_technical, qa_chain_summary, llm_instance
        previous_mode = get_privacy_mode()
        set_privacy_mode(request.mode)
        try:
            next_llm = create_llm_instance()
            next_qa_chain, _ = create_qa_chain(technical_mode=False)
            next_technical_chain, _ = create_qa_chain(technical_mode=True)
            next_summary_chain, _ = create_qa_chain(summary_mode=True)
        except Exception:
            set_privacy_mode(previous_mode)
            raise
        llm_instance = next_llm
        qa_chain = next_qa_chain if initialized else None
        qa_chain_technical = next_technical_chain
        qa_chain_summary = next_summary_chain
        clear_knowledge_graph_cache()
        logger.info(f"Switched privacy mode to: {request.mode}")

        from backend.llm import _is_ollama_available
        ollama_up = _is_ollama_available()

        if request.mode == "private" and not ollama_up:
            msg = "Switched to private mode (local document storage and local model routing). Ollama is currently offline."
        else:
            msg = f"Successfully switched to {request.mode} mode"

        return {
            "mode": request.mode,
            "message": msg,
            "ollama_available": ollama_up,
            "policy": privacy_policy(request.mode),
        }
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ── Document Version Comparison Endpoint ──

@app.post("/compare")
async def compare_docs(request: CompareRequest):
    """Compare two revisions of a technical manual and identify changed numerical values,
    units, warnings, component labels, and tables.
    """
    active_mode = get_privacy_mode()
    if request.privacy_mode and request.privacy_mode != active_mode:
        raise HTTPException(409, "Workspace mode changed. Refresh before comparing.")
    set_request_privacy_mode(active_mode)
    registered_document(request.doc_a)
    registered_document(request.doc_b)
    if request.doc_a == request.doc_b:
        raise HTTPException(400, "Choose two different documents.")
    # The worker screens exactly the chunks it compares, once per document.
    try:
        return await compare_documents(request.doc_a, request.doc_b)
    except (SensitiveContentError, HTTPException):
        raise
    except Exception as exc:
        logger.exception("Document comparison failed")
        raise HTTPException(500, "Could not compare these documents. Check the index and retry.") from exc


# ── Interactive Engineering Knowledge Graph Endpoint ──

@app.get("/knowledge-graph")
async def get_knowledge_graph(document: Optional[str] = None, privacy_mode: Optional[str] = None):
    """Get the interactive engineering knowledge graph (nodes + explicit relationship edges)."""
    check_map_scope(document, privacy_mode)
    await ensure_rag_ready()
    # The graph reads screened rows once. A second whole-library read here
    # would reject unrelated safe files whenever a legacy record was restricted.
    try:
        return await generate_knowledge_graph(document)
    except (SensitiveContentError, StorageOperationError):
        raise
    except Exception as e:
        logger.exception("Error generating knowledge graph")
        raise HTTPException(status_code=500, detail="Could not build the knowledge map.") from e


# ── NLP Intelligence Analysis Endpoint ──

@app.post("/nlp/analyze")
async def analyze_nlp(request: NLPAnalyzeRequest):
    """Analyze text through the NLP subsystem: tokenization, intent classification,
    NER, relation extraction, semantic similarity, and RRF rank fusion.
    """
    require_safe_normal_content(request.text)
    await ensure_rag_ready()
    try:
        result = await asyncio.to_thread(analyze_nlp_query, request.text)
        return result
    except Exception as e:
        logger.error(f"Error in NLP query analysis: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ── System Architecture Telemetry Endpoint ──

@app.get("/system/architecture")
async def get_system_architecture():
    """Get active enterprise AI pipeline configuration and component telemetry."""
    from backend.retrieval.reranker import reranker
    from backend.config import VECTOR_STORE_BACKEND, PGVECTOR_HOST, PGVECTOR_PORT, PGVECTOR_DB
    return {
        "vector_backend": "chroma" if is_private_mode() else db_manager.active_backend,
        "configured_backend": VECTOR_STORE_BACKEND,
        "pgvector_target": f"{PGVECTOR_HOST}:{PGVECTOR_PORT}/{PGVECTOR_DB}",
        "pgvector_connected": bool(db_manager.pgvector and db_manager.pgvector.is_connected),
        "embedding_model": EMBEDDING_MODEL,
        "cross_encoder_model": reranker.model_name,
        "cross_encoder_enabled": reranker.enabled,
        "cross_encoder_top_n": reranker.top_n,
        "privacy_mode": get_privacy_mode(),
        "retrieval": "Dense + BM25 with reciprocal-rank fusion and cross-encoder reranking",
        "private_storage": "local ChromaDB only",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.api:app", host="127.0.0.1", port=9000, reload=True)
