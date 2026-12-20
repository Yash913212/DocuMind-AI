# 🧭 DocuMind AI: Advanced Multimodal Engineering Document Intelligence

## Local review and verification

This project is prepared for a single-user review on your computer. Keep the
services bound to `127.0.0.1`. Normal and Private mode are separate document
workspaces, not separate authenticated user accounts. See
[the local review guide](docs/local-review.md) for startup, readiness checks,
workflow checks, and known limitations. An [optional account setup](docs/accounts.md)
runs one authenticated server per user with separate local storage.

In the knowledge map, choose **Content** for shared columns, explicit definitions,
dependencies and extracted technical links. **Source order** shows where the
information occurs. The 3D view adapts to sustained frame loss. Run the motion
test to see canvas and browser frame delivery together.

After setup, run `npm run review:start` from the project root and open
[the review website](http://127.0.0.1:3100/). Run `npm run review:check` in
another terminal to verify the compiled API address, browser origin and model
services. The backend listens on `127.0.0.1:9000`. Use this address for
`NEXT_PUBLIC_API_BASE_URL` in `Frontend/.env.local` and rebuild after changes.
The development instructions below use port 3000 for the frontend.

For a shorter walkthrough, open [Presentation mode](http://127.0.0.1:3100/presentation).
It skips the introductory animation, keeps the sample answer and links directly
to the library, chat, comparison and knowledge map. **Full website** returns to
the complete experience.

In the knowledge map, select a file and choose **Content**. Select a node,
then choose **Focus connections** to show its direct neighbors. Hovering in
3D highlights linked paths. On touch screens, tap a node to see its evidence.
**Mentioned together** indicates shared context, not causation.
**Separate clusters** spreads overlapping points for inspection. Switch back
to **Original projection** before interpreting relative distances.

During startup the API can respond before document search is ready. Wait for
**Backend online** before uploading or asking questions. The launcher also
preloads the installed local answer model with an empty prompt. See the
[review guide](docs/local-review.md) for the low-memory option and frame test.

The library starts loading alongside search readiness. Simultaneous requests
share a single index read per workspace. Reopening the library reuses the
per-file summary while checking permissions and conversation information again.
See [library refresh behavior](docs/local-review.md#library-refresh-behavior)
for the timing and storage assumptions.

### Review the website one section at a time

Use two short sample files with one shared sentence and two different measurements. Keep personal information out of the demo. The links below use the local review server.

| Step | Page | What to check |
| --- | --- | --- |
| 1 | [Landing page](http://127.0.0.1:3100/) | Skip the intro or follow the book as you scroll. Try Pause motion and open the workspace. |
| 2 | [Overview](http://127.0.0.1:3100/workspace/overview) | Select a journey stage and check its explanation and destination. |
| 3 | [Document library](http://127.0.0.1:3100/workspace/documents) | Upload both samples and wait for indexing. Check the file names and passage counts. |
| 4 | [Chat](http://127.0.0.1:3100/workspace/chat) | Choose one file, ask about its measurement and open the citation. |
| 5 | [Revision comparison](http://127.0.0.1:3100/workspace/revision-comparison) | Find the shared sentence and check the two measurements side by side. |
| 6 | [Knowledge map](http://127.0.0.1:3100/workspace/knowledge-map) | Select each file in turn. Check the text and graph, then test hovering and selecting a point in 3D. |
| 7 | [Generate questions](http://127.0.0.1:3100/workspace/question-generator) | Generate a question from one sample and check the answer against the source. |
| 8 | [Architecture](http://127.0.0.1:3100/workspace/architecture) | Follow the pipeline stages and check the configured services. |
| 9 | [Privacy](http://127.0.0.1:3100/privacy) and [Terms](http://127.0.0.1:3100/terms) | Check the operating assumptions before demonstrating Private mode. |

For a repeatable Normal and Private mode check, run `npm run review:smoke` from the repository root. It uses an isolated library and synthetic documents.

## Large document uploads

The backend accepts files up to 50 MB by default (`MAX_UPLOAD_MB`), including
10–20 MB PDF, DOCX, XLSX, PPTX, Markdown, TXT, CSV, JPG/JPEG, PNG, and WEBP files.
Large or scanned documents can take several minutes to extract and index. Keep
the upload open until indexing is confirmed; the server sends keepalive events
throughout extraction and publication. Restart the backend after code or
configuration changes.

Visual analysis attempts every eligible PDF page, with no 20-page cap. The
completion message and document inspector show successful and failed page counts.
If the local vision model fails, text can still be indexed; restore the model and
re-upload to retry incomplete visual analysis.

Storage failures return an error instead of reporting a successful delete or save.
Failed index deletion retains the original file and privacy record for retry.
Unreadable conversation history is preserved rather than replaced; restore a valid
backup of `data/.document_conversations.json` before saving again. A failed automatic
conversation save also displays a warning alongside the answer.

If a deployment rejects files at 2 MB, check its reverse proxy or hosting request
body limit as well as `MAX_UPLOAD_MB`. Allow at least 21 MB request bodies for
20 MB files plus multipart overhead, disable response buffering for `/upload`,
and allow long-running streaming responses. A proxy rejection occurs before the
document processor can receive the file.

## 🚀 Quickstart: How to Run This Project

Follow the steps below to set up, install dependencies, and run DocuMind AI on your local machine.

---

### 📦 Prerequisites & System Requirements

Ensure you have the following installed on your system before proceeding:

* **Python 3.10+**: [python.org](https://www.python.org/) *(On Windows, make sure to check "Add Python to PATH" during installation)*
* **Node.js 20.9+ & npm**: [nodejs.org](https://nodejs.org/)
* **Ollama**: [ollama.ai](https://ollama.ai/) *(Required for air-gapped local AI inference and Private Mode)*
* **Git**: [git-scm.com](https://git-scm.com/)

---

### 📚 Packages & Dependencies Overview

DocuMind AI consists of two separate runtime environments (Python backend + Node.js/Next.js frontend):

#### 1. Python Backend Packages (`requirements.txt`)
* **API & Web Server**: `fastapi`, `uvicorn`, `python-multipart`, `pydantic`
* **RAG Orchestration & LangChain**: `langchain`, `langchain-core`, `langchain-community`, `langchain-text-splitters`, `langchain-classic`
* **Model Connectors**: `langchain-ollama` (Local Ollama), `langchain-groq` (Groq cloud fallback), `langchain-openai` (OpenRouter fallback)
* **Embeddings & Vector Databases**: `sentence-transformers` (`all-MiniLM-L6-v2`), `langchain-huggingface`, `langchain-chroma` (ChromaDB for Private Mode), `scikit-learn`, `numpy`
* **Multimodal Document Ingestion & OCR**: `docling` (IBM layout-aware document parser), `pymupdf` (FitZ), `pypdf`, `python-docx` (Word), `openpyxl` (Excel), `python-pptx` (PowerPoint), `Pillow`, `pytesseract`
* **Retrieval & Web Search**: `rank-bm25` (Sparse keyword retrieval for hybrid search), `duckduckgo-search` (Online search augmentation for Normal mode)

#### 2. Frontend Node.js Packages (`Frontend/package.json`)
* **Core Framework**: `next` (v16.4+ with Turbopack), `react` (v19.2+), `react-dom` (v19.2+)
* **3D Visualizations & Canvas**: `three` (v0.186+), `@react-three/fiber` (React Three Fiber), `@react-three/drei`, `postprocessing`
* **UI Styling & Icons**: `tailwindcss` (v4), `@phosphor-icons/react`, `lucide-react`, `@fontsource/manrope`
* **Animations & Physics**: `framer-motion`, `gsap`, `lenis` (smooth scrolling), `canvas-confetti`
* **Markdown & Document Viewers**: `react-markdown`, `remark-gfm`, `react-pdf`, `react-hot-toast`
* **Data Integration**: `@supabase/supabase-js`

#### 3. Local AI Models (Managed via Ollama)
* **`llama3.2:3b`**: Primary language model for generation, procedural reasoning, and Q&A.
* **`moondream:latest`**: Local vision model for engineering diagrams, blueprints, and schematic extraction.

---

### 🛠️ Step-by-Step Installation & Run Guide

#### Step 1: Clone the Repository & Configure `.env`
Open a terminal and navigate to the project directory:
```bash
git clone https://github.com/Yash913212/DocuMind-AI.git
cd DocuMind-AI
```

Create a `.env` file in the root directory (or update the existing one) with the following configuration:
```env
# ── Privacy & Execution Mode ──
# Options: "normal" (cloud hybrid) or "private" (local air-gapped)
DEFAULT_MODE=normal
USE_ONLY_OLLAMA=false

# ── Vector Store Configuration ──
# Options: "supabase" (Cloud), "pgvector" (PostgreSQL), or "chroma" (Local)
VECTOR_STORE_BACKEND=supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
SUPABASE_SECRET_KEY=your_supabase_secret_key
SUPABASE_JWKS_URL=https://your-project.supabase.co/auth/v1/.well-known/jwks.json

# ── Local Models (Private & Normal Mode) ──
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
LLM_PRIMARY=llama3.2:3b
VISION_MODEL=moondream:latest

# ── Cloud LLM Fallback API Keys (Used in Normal Mode) ──
OPENROUTER_API_KEY=your_openrouter_api_key
GROQ_API_KEY=your_groq_api_key
```

---

#### Step 2: Start Ollama & Pull Models
In a separate terminal, start the Ollama service and download the required weights:
```bash
# Start Ollama service (if not already running as a system service)
ollama serve

# Pull the primary language model (2.0 GB)
ollama pull llama3.2:3b

# Pull the vision model for schematics & diagrams (1.7 GB)
ollama pull moondream:latest
```

---

#### Step 3: Install Backend Packages & Start Backend Server

Open **Terminal 1** from the repository root:

##### On Windows (PowerShell):
```powershell
# 1. Create a Python virtual environment
python -m venv venv

# 2. Activate the virtual environment
.\venv\Scripts\Activate.ps1

# 3. Install required Python packages
pip install -r requirements.txt

# 4. (First-time setup only) Pre-cache embedding model weights for offline Private Mode
python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"

# 5. Start the FastAPI backend
python -m uvicorn api:app --reload --host 127.0.0.1 --port 9000
```

##### On Linux / macOS (Bash):
```bash
# 1. Create a Python virtual environment
python3 -m venv venv

# 2. Activate the virtual environment
source venv/bin/activate

# 3. Install required Python packages
pip install -r requirements.txt

# 4. (First-time setup only) Pre-cache embedding model weights for offline Private Mode
python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"

# 5. Start the FastAPI backend
python -m uvicorn api:app --reload --host 127.0.0.1 --port 9000
```

* Backend will be active at: **`http://127.0.0.1:9000`**
* Interactive Swagger API documentation: **`http://127.0.0.1:9000/docs`**

---

#### Step 4: Install Frontend Packages & Start Frontend Server

Open **Terminal 2** from the repository root:

```bash
# 1. Navigate to the Frontend directory
cd Frontend

# 2. Install Node.js packages
npm ci

# 3. Start the Next.js development server
npm run dev
```

* Frontend will be active at: **`http://127.0.0.1:3000`**

---

#### Step 5: Access the Web Application

Open your browser and navigate to:
* **Interactive Engineering Workspace**: [http://127.0.0.1:3000/workspace](http://127.0.0.1:3000/workspace)
* **Chat & Reasoning**: [http://127.0.0.1:3000/workspace/chat](http://127.0.0.1:3000/workspace/chat)
* **Document Library**: [http://127.0.0.1:3000/workspace/documents](http://127.0.0.1:3000/workspace/documents)
* **Revision Drift Comparison**: [http://127.0.0.1:3000/workspace/revision-comparison](http://127.0.0.1:3000/workspace/revision-comparison)
* **3D Knowledge Map**: [http://127.0.0.1:3000/workspace/knowledge-map](http://127.0.0.1:3000/workspace/knowledge-map)

---

### 🧪 Synthetic Demo Data & Automated Evaluation

Run `npm run review:smoke` and `npm run review:benchmark` separately with Ollama
running for isolated checks. The following commands instead use the active
workspace and can add documents and conversation history.

* **Upload Demo Examples**:
  Once the backend is running, upload the included engineering test documents:
  ```bash
  npm run demo:upload
  ```
* **Run Benchmark Evaluation**:
  Execute automated evaluation across test questions for retrieval, citations, and grounded accuracy:
  ```bash
  npm run eval -- --output eval/evaluation-results.json
  ```
* **Run Full Test Suite**:
  Run unit and integration tests across backend and frontend:
  ```bash
  npm test
  ```

---

### 🔒 Important Notes on Normal vs. Private Mode

* **Normal Mode**: Uses cloud Supabase pgvector for storage, allows external web search via DuckDuckGo, and routes to Ollama first with automatic cloud fallbacks (Groq / OpenRouter).
* **Private Mode (Air-Gapped)**: Completely cuts outbound internet traffic (`HF_HUB_OFFLINE=1`). Stored data stays in local ChromaDB (`data/chroma_db/`), web searches are blocked, and all inference runs through local Ollama (`llama3.2:3b` and `moondream:latest`).
* **Note for Fresh Clones**: Always run Step 3 #4 (`python -c "from sentence_transformers import SentenceTransformer..."`) and pull Ollama models (`ollama pull llama3.2:3b`) before switching to Private Mode so the required neural network weights exist on your local disk.


> **An Evidence-Grounded Multimodal Retrieval-Augmented Generation (RAG) Framework for Complex Technical Manuals, Schematics, and Operational Compliance**

[![GitHub Repository](https://img.shields.io/badge/GitHub-DocuMind--AI-181717.svg?logo=github)](https://github.com/Yash913212/DocuMind-AI.git)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)
[![React 19](https://img.shields.io/badge/Frontend-React%2019-61DAFB.svg)](https://react.dev/)
[![Next.js 16](https://img.shields.io/badge/Framework-Next.js%2016-black.svg?logo=nextdotjs)](https://nextjs.org/)
[![Three.js](https://img.shields.io/badge/3D%20Graphics-Three.js-black.svg)](https://threejs.org/)
[![Vector Store](https://img.shields.io/badge/Vector%20Store-Supabase%20%7C%20pgvector%20%7C%20ChromaDB-3ECF8E.svg?logo=supabase)](#-system-architecture--data-flow-maps)
[![Ollama](https://img.shields.io/badge/Local%20Inference-Ollama-white.svg)](https://ollama.ai/)
[![NLP Pipeline](https://img.shields.io/badge/NLP%20Pipeline-SentenceTransformers%20%7C%20Hybrid%20RRF-8A2BE2.svg)](#-natural-language-processing-nlp-pipeline--architecture)

DocuMind AI is an enterprise-grade multimodal document intelligence platform designed specifically for complex engineering manuals, industrial equipment documentation, Piping & Instrumentation Diagrams (P&IDs), technical specifications, and schematics.

Unlike conventional Retrieval-Augmented Generation (RAG) pipelines that strip layout geometry and convert documents into unstructured text chunks, DocuMind AI preserves document hierarchy, extracts tabular data as structured grids, analyzes engineering diagrams, detects changes between document revisions, maintains multi-session conversation histories with cross-session analytical summarization, and constructs interactive 3D visualizations—including both a **3D Engineering Knowledge Graph** and a **3D Semantic Embedding Atlas**—backed by verified page-level citations.

---

## 📑 Table of Contents
1. [Problem Statement & Motivation](#-problem-statement--motivation)
2. [Core Capabilities Overview](#-core-capabilities-overview)
3. [Persistent Multi-Session Chat & History Drawer](#-persistent-multi-session-chat--history-drawer)
4. [Executive Multi-Conversation Intelligence Summarizer](#-executive-multi-conversation-intelligence-summarizer)
5. [Interactive 3D Visual Maps & Representations](#-interactive-3d-visual-maps--representations)
   - [Map A: 3D Engineering Knowledge Graph](#map-a-interactive-3d-engineering-knowledge-graph)
   - [Map B: 3D Semantic Embedding Atlas (PCA & K-Means Latent Space)](#map-b-3d-semantic-embedding-atlas)
   - [Comparative Map: Latent Clustering vs. Relational Graph](#comparative-map-latent-clustering-vs-relational-graph)
6. [Document Version Comparison & Change Detection](#-document-version-comparison--change-detection)
7. [Operational Modes: Normal vs. Private](#-operational-modes-normal-vs-private)
   - [Air-Gapped Vault Transition Animation (Privacy HUD)](#air-gapped-vault-transition-animation-privacy-hud)
8. [Apple Design System & Fluid Motion Aesthetics](#-apple-design-system--fluid-motion-aesthetics)
9. [System Architecture & Data Flow Maps](#-system-architecture--data-flow-maps)
   - [End-to-End System Architecture](#1-end-to-end-system-architecture)
   - [Page-Aware Multimodal PDF Ingestion Pipeline](#2-page-aware-multimodal-pdf-ingestion-pipeline)
   - [Hybrid Intent-Aware Retrieval & Fusion Engine](#3-hybrid-intent-aware-retrieval--fusion-engine)
   - [Document Revision Alignment & Diff Pipeline](#4-document-revision-alignment--diff-pipeline)
   - [Dual Operating Mode Security Boundary](#5-dual-operating-mode-security-boundary)
10. [Natural Language Processing (NLP) Pipeline & Architecture](#-natural-language-processing-nlp-pipeline--architecture)
    - [NLP Subsystem Overview & End-to-End Flow](#1-nlp-subsystem-overview--end-to-end-flow)
    - [Boundary-Aware Tokenization & Semantic Chunking](#2-boundary-aware-tokenization--semantic-chunking)
    - [Dense Semantic Embeddings & Latent Space Geometry](#3-dense-semantic-embeddings--latent-space-geometry)
    - [Sparse Lexical Search (BM25) & Reciprocal Rank Fusion (RRF)](#4-sparse-lexical-search-bm25--reciprocal-rank-fusion-rrf)
    - [Linguistic Intent Classification & Adaptive Prompt Steering](#5-linguistic-intent-classification--adaptive-prompt-steering)
    - [Named Entity Recognition (NER) & Relation Extraction (RE)](#6-named-entity-recognition-ner--relation-extraction-re)
    - [Evidence-Grounded Prompt Engineering & Hallucination Mitigation](#7-evidence-grounded-prompt-engineering--hallucination-mitigation)
    - [Empirical NLP Quantitative Evaluation & Benchmarks](#8-empirical-nlp-quantitative-evaluation--benchmarks)
11. [Technology Stack](#-technology-stack)
12. [Research Contributions & Limitations](#-research-contributions--limitations)
13. [Reproducible Evaluation & Testing Plan](#-reproducible-evaluation--testing-plan)
14. [Quick Start & Local Setup](#-quick-start--local-setup)
15. [Environment Configuration](#-environment-configuration)
16. [Complete API Reference](#-complete-api-reference)
17. [Repository File Structure](#-repository-file-structure)
18. [Academic References](#-academic-references)

---

## 🎯 Problem Statement & Motivation

Technical documentation in engineering, defense, and manufacturing domains presents unique structural challenges that traditional text-based RAG frameworks cannot address:

```
  Traditional RAG Failure Modes                  DocuMind AI Multimodal Solution
 ┌───────────────────────────────┐               ┌───────────────────────────────┐
 │ PDF Flattening:               │               │ Page-Aware Ingestion:         │
 │ • Strips tables to raw text   │ ────────────► │ • Structured Markdown tables  │
 │ • Destroys cell associations  │               │ • Layout coordinates preserved│
 └───────────────────────────────┘               └───────────────────────────────┘
 ┌───────────────────────────────┐               ┌───────────────────────────────┐
 │ Schematic Blindness:          │               │ Visual Diagram OCR:           │
 │ • Ignores electrical circuits │ ────────────► │ • Diagram entity extraction   │
 │ • Drops P&ID fluid schematics │               │ • Flow direction & symbol map │
 └───────────────────────────────┘               └───────────────────────────────┘
 ┌───────────────────────────────┐               ┌───────────────────────────────┐
 │ Numerical Hallucination:      │               │ Constrained Technical Mode:   │
 │ • Approximates tolerances     │ ────────────► │ • Exact numerical match check │
 │ • Conflates voltage ratings   │               │ • Strict citation anchoring   │
 └───────────────────────────────┘               └───────────────────────────────┘
 ┌───────────────────────────────┐               ┌───────────────────────────────┐
 │ Revision Blindness:           │               │ Revision Diff Engine:         │
 │ • Mixes Rev A & Rev B chunks  │ ────────────► │ • Aligns matching sections    │
 │ • No delta tracking           │               │ • Flags 80°C ──► 90°C shifts  │
 └───────────────────────────────┘               └───────────────────────────────┘
 ┌───────────────────────────────┐               ┌───────────────────────────────┐
 │ Cloud Data Leakage:           │               │ Local Private Mode: │
 │ • Sends proprietary manuals   │ ────────────► │ • Local Ollama LLM + Vision   │
 │   to third-party cloud APIs   │               │ • Local model and vector routing│
 └───────────────────────────────┘               └───────────────────────────────┘
```

DocuMind AI addresses these problems with page-aware extraction, source-linked answers, document comparison, and a Private Mode that routes model, vector-search, and model-download work locally when required local assets are installed.

---

## ✨ Core Capabilities Overview

| Module | Implementation Status | Functional Description |
|:---|:---:|:---|
| **Unified Docling Document Ingestion** | **Implemented** | Parses PDF, DOCX, XLSX, PPTX, Markdown, TXT, and CSV via IBM Docling (`DocumentConverter`, layout detection, and `TableFormer`), extracting structured tables, figures, and page images (with PyMuPDF serving on-demand `/pages/{num}` viewer renders). |
| **Structure-Aware Semantic Chunking** | **Implemented** | Uses Docling `HybridChunker` aligned to `all-MiniLM-L6-v2` (`DOCLING_MAX_TOKENS=150`) to keep section headings and table column headers intact across splits. |
| **Diagram & Schematic Analysis** | **Implemented** | Evaluates technical drawings via local Ollama vision (`moondream:latest`) and Hugging Face API (`Llama-3.2-11B-Vision`), plus Docling OCR text extraction on standalone images. |
| **Hybrid Intent-Aware Retrieval** | **Implemented** | Combines sub-query decomposition, per-document cross-file balancing, dense vector search (`TOP_K=8`), BM25 lexical search, Reciprocal Rank Fusion (RRF), and `BAAI/bge-reranker-base` cross-encoder reranking (`RERANK_TOP_K=8`). |
| **Verifiable Citations & Inspector** | **Implemented** | UI citation badges (`[1]`, `[2]`) categorized by element type (📊 Table, 🖼️ Figure, 👁️ Visual, 📝 Text) with `1200`-char source previews and page previews in an inspector drawer. |
| **Persistent Multi-Session Chat** | **Implemented** | Client-side persistent session storage (`chatSessionStore.js`) with isolated session histories, real-time search, dynamic renaming, and state preservation. |
| **Executive Cross-Session Summarizer** | **Implemented** | Comprehensive 3-tab multi-session intelligence synthesizer (`ConversationSummaryModal.jsx`) generating executive briefings, action checklists, and engineering parameters across all past chats. |
| **Document Version Comparison & History** | **Implemented** | Source-based matching portions, different passages, unmatched content, and full indexed contents side by side, with page references and mode-scoped history. |
| **Interactive 3D Knowledge Graph** | **Implemented** | 3D network connecting components, specifications, figures, warnings, and procedures with relationship traversal. |
| **3D Semantic Embedding Atlas** | **Implemented** | Interactive Three.js point cloud projecting 384D MiniLM embeddings into 3D Cartesian coordinates via PCA and K-Means. |
| **Dual Operating Modes (Normal / Private)** | **Implemented** | Private Mode uses local ChromaDB and local Ollama, disables cloud inference fallbacks, and reports when Ollama is unavailable. Network isolation at the operating-system level is not provided. |
| **Air-Gapped Vault Transition (HUD)** | **Implemented** | Immersive cybersecurity transition overlay (`PrivacyTransitionHUD.jsx`) with live encryption cipher stream, frequency waveform visualizer, and Web Audio sound telemetry. |
| **Apple SF Pro Design System** | **Implemented** | Apple San Francisco typography, dark charcoal (`#2A2A2A`), moonlit silver (`#C0C0C0`), signal red (`#E10600`) palette, and fluid micro-animations (`index.css`). |
| **Operator Workspace Motion & Status** | **Implemented** | Non-blocking backend health status, accessible mobile navigation, guided Chat/Library empty states, source-aware citation cues, motion-safe atmosphere, and on-demand 3D map activation. |
| **AI Study & Testing Suite** | **Implemented** | Generates context-grounded multiple-choice quizzes and flashcards for operator training. |
| **Multi-Hop Graph Agent Reasoning** | *Partially Implemented* | Library-wide search active; multi-step automated agent graph reasoning planned. |
| **Automated SMT Solver Verification** | *Planned* | Formal theorem prover verification (Z3) for physical tolerance consistency. |

---

## 💬 Persistent Multi-Session Chat & History Drawer

DocuMind AI provides full persistent session management for technical engineering research, enabling users to maintain isolated multi-turn investigation threads across multiple manuals, schematics, and equipment models.

```
 ┌─────────────────────────────────────────────────────────────────────────────┐
 │                      Multi-Session Architecture Flow                        │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
           ┌────────────────────────────┴────────────────────────────┐
           ▼                                                         ▼
  ┌──────────────────────────────┐                          ┌──────────────────────────────┐
  │  chatSessionStore.js Engine  │                          │ ConversationHistoryDrawer.jsx│
  │  • localStorage persistence  │ ◄──────────────────────► │ • Slide-out drawer with blur │
  │  • Chronological sorting     │                          │ • Real-time debounce search  │
  │  • Dynamic title extraction  │                          │ • Inline session rename (✏️)  │
  │  • Session deletion & clear  │                          │ • One-click "New Chat" (➕)   │
  └──────────────────────────────┘                          └──────────────────────────────┘
```

### Storage Schema & State Lifecycle
Every conversation session is stored as a structured document within the browser's persistent storage (`documind_chat_sessions_v1`), ensuring zero data loss during page reloads or mode toggles:

```json
{
  "id": "session-1718900000000-a1b2",
  "title": "Hydraulic Pump P1 Relief Valve Tolerances",
  "createdAt": "2026-10-22T10:15:00.000Z",
  "updatedAt": "2026-10-22T11:42:30.000Z",
  "messages": [
    { "role": "user", "content": "What is the cracking pressure of RV-101?" },
    { "role": "assistant", "content": "According to Table 3.2 (Page 7)...", "citations": [...] }
  ],
  "metadata": {
    "documentCount": 2,
    "lastDocument": "Hydraulic_System_Manual_RevB.pdf",
    "operatingMode": "private"
  }
}
```

### Key Drawer Capabilities
* **Instant Session Switching**: Smoothly transitions between active investigation threads without re-fetching document context or dropping stream state.
* **Live Debounced Search**: Fast, client-side fuzzy searching across session titles and embedded message contents.
* **Inline Session Renaming**: Double-click or click the edit icon (✏️) to assign custom technical labels (e.g., *"SOP-14 Calibration QA"*).
* **Cross-Session Analytics Trigger**: One-click launcher for the **Executive Multi-Conversation Intelligence Summarizer** modal directly from the drawer header.

---

## ⚡ Executive Multi-Conversation Intelligence Summarizer

When conducting comprehensive engineering reviews across multiple equipment subsystems, information is frequently spread across several conversational threads. DocuMind AI incorporates an **Executive Multi-Conversation Intelligence Summarizer** (`Frontend/src/components/ConversationSummaryModal.jsx` & `Frontend/src/utils/chatSessionStore.js`) that analyzes all stored conversation histories to synthesize a unified executive briefing.

```
 ┌─────────────────────────────────────────────────────────────────────────────┐
 │                 Executive Multi-Session Intelligence Report                 │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
             ┌──────────────────────────┼──────────────────────────┐
             ▼                          ▼                          ▼
 ┌────────────────────────┐ ┌────────────────────────┐ ┌────────────────────────┐
 │  Executive Synthesis   │ │   Action Items & SOPs  │ │  Specs & Safety Alerts │
 │ • Cross-session brief  │ │ • Operational tasks    │ │ • Extracted numerical  │
 │ • Key technical topics │ │ • Open questions       │ │   tolerances (bar, °C) │
 │ • Document usage map   │ │ • Operator checklist   │ │ • Critical warnings    │
 └────────────────────────┘ └────────────────────────┘ └────────────────────────┘
```

### 3-Tier Analytical Synthesis Report
1. **Executive Synthesis (Overview)**:
   - High-level executive briefing summarizing the core technical themes investigated across all sessions.
   - Breakdown of primary document citations and equipment subsystems referenced.
   - Cross-session engagement metrics: Total sessions analyzed, message count, and active operational mode.
2. **Action Items & Operational Checklist**:
   - Automatically identifies unresolved questions, pending maintenance procedures, and required operational verifications.
   - Formatted as an actionable checklist for field technicians and lead engineers.
3. **Engineering Parameters & Critical Alerts**:
   - Synthesizes extracted numerical ratings, continuous voltages, pressure tolerances, and thermal limits into a consolidated reference table.
   - Highlights critical safety warnings (`DANGER`, `WARNING`, `CAUTION`) with source document and page number citations.

### Export & Workflow Integration
* **Header KPI Bar**: Real-time counter displaying Total Sessions, Total Dialogue Turns, Extracted Technical Specs, and Safety Directives.
* **One-Click Markdown Copy**: Copies the full formatted report to clipboard for immediate pasting into Jira, Confluence, or engineering shift logs.
* **File Export**: Direct download of the executive report as a standalone `.md` document.

---

## 🗺️ Interactive 3D Visual Maps & Representations

### How to explore a document

1. Open [Knowledge map](http://127.0.0.1:3100/workspace/knowledge-map). **All documents** shows the current workspace. Select a filename to filter all four views.
2. Use **Connection atlas** to follow links or **Entity index** to search a list. Long names wrap within cards and may be shortened to two lines. Select a card for its full name and source details.
3. In **Document contents**, choose a passage or use the arrows. **Inspect source** opens the indexed text and, when available, the corresponding PDF page. On narrow screens the source panel sits below the map.
4. Choose **3D space** or **Embedding atlas**, then **Enter 3D view**. Drag to rotate and scroll over the active canvas to zoom. Hover highlights a target. Select it to read the details.
5. Switch documents to clear the previous selection, inspector, search and exploration trail. The selected view stays active. Choose **All documents** to return to the library map.

### Map A: Interactive 3D Engineering Knowledge Graph

The graph distinguishes **Source links** from **Other links**. Source links show which document, page or sheet contains an item and which indexed table section follows it. A spreadsheet can have hundreds of source links even when it has no technical relationships. Other links include component mentions, specifications, warnings and procedures. Check the source before drawing an engineering conclusion. Matching names in different files stay separate.

The graph displays relationships extracted from indexed text. Select a file to limit the map and reader to that document. Small maps place related nodes around components. Larger groups spread entities over a sphere. Position is for readability. Only the connecting lines represent extracted relationships.

1. Use **Previous**, **Next** or the group menu to browse up to 60 entities at a time. The total below the map covers the entire selected scope.
2. Search names, documents or details across all groups. Press **Enter** for the next match or **Shift+Enter** for the previous one.
3. Select an entity to focus the 3D camera and see its sources. A relationship or trail link opens the destination group and clears the search and type filter. Only links between currently displayed nodes are drawn.
4. Use **Show contents** to return to the passage you were reading. **Lightweight 3D** reduces resolution, sphere detail and glow effects on slower devices.

| Node | Example |
| --- | --- |
| Document, page or sheet | The source containing an item |
| Table | An indexed table section or range of rows |
| Component | Pump or controller |
| Specification | A pressure rating |
| Safety warning | A caution in the manual |
| Figure | A wiring diagram |
| Procedure | An inspection instruction |

If a selected document has no extracted entities, the map connects the file to its first 24 indexed passages with **Contains** links. The reader still lists every indexed passage. Check the original source before relying on an extracted relationship.

### Map B: 3D Semantic Embedding Atlas

Each point represents an indexed passage. The backend filters the vectors to the selected document before projecting them into three dimensions with PCA. K-means uses up to five groups, depending on the number of distinct vectors. A single vector or a set of identical vectors appears at the origin.

Use the cluster buttons to highlight groups. Labels use a representative filename. Select a point to inspect its text. Points that appear close together may cover similar topics. Their distance alone cannot establish a factual connection.

### Comparative Map: Latent Clustering vs. Relational Graph

| Architectural Dimension | 🧭 3D Semantic Embedding Atlas | 🕸️ 3D Engineering Knowledge Graph |
|:---|:---|:---|
| **Underlying Mathematics** | Unsupervised linear projection (PCA) of dense embeddings | Structured graph topology $\mathcal{G} = (\mathcal{V}, \mathcal{E})$ with typed relations |
| **Edge Semantics** | Projected vector proximity | Explicit directed edges (`HAS_SPEC`, `SHOWN_IN`, `MAINTENANCE`) |
| **Node Granularity** | Indexed text and table passages | Extracted engineering entities (components, ratings, warnings, SOPs) |
| **Primary Use Case** | Broad corpus exploration, finding topical thematic groupings | Operational equipment navigation, maintenance troubleshooting |
| **Layout** | Static 3D Cartesian coordinates from PCA | Component-centered placement with camera focus |

---

## 🔄 Document Version Comparison & Change Detection

Compare any two indexed files in the same workspace. `backend/content_comparison.py` checks every available extracted passage; the result does not depend on generated LLM descriptions or a sample of the first eight sections.

- **Matching portions:** actual source passages present in both files, ignoring letter case and whitespace.
- **Different portions:** closely worded passages shown side by side, including changed numbers and negation.
- **Content without a match:** separate columns for passages without an exact or closely worded counterpart in the other file.
- **Contents side by side:** all readable indexed chunks, with page references. Unrelated files open this view automatically instead of forcing a comparison between unrelated sections.

Repeated extracted passages are counted once in the findings; the content view retains the original indexed chunks. Results are paginated in the browser. Missing extraction is reported as unavailable, never as proof that two files match. This is a textual comparison: it does not certify semantic equivalence, compare original image pixels, or assess the severity of a change. OCR omissions and missing image descriptions limit coverage.

Normal/Private workspace checks and sensitive-content screening apply before comparison. The API accepts `doc_a`, `doc_b`, and optional `privacy_mode`; stale mode requests return 409. New saved histories preserve source content and coverage, while older histories prompt a fresh comparison. Browser quota failures leave existing history intact and show a message that the new result was not saved.

---

## 🔒 Operational Modes: Normal vs. Private

DocuMind AI implements an in-memory dual-mode architecture toggled instantaneously via the navigation rail, settings drawer, or the `POST /mode` endpoint without requiring server restarts or database re-indexing.

```
                          ┌───────────────────────────┐
                          │  DocuMind AI Mode Selector │
                          └─────────────┬─────────────┘
                                        │
                ┌───────────────────────┴───────────────────────┐
                ▼                                               ▼
       🌐 Normal Mode                                  🔒 Private Mode
 ┌──────────────────────────────┐                ┌──────────────────────────────┐
 │ • Local Ollama LLM           │                │ • Local Ollama LLM ONLY      │
 │ • Fallback Chain:            │                │ • ZERO External AI API Calls │
 │   - Groq (Llama-3.3-70B)     │                │ • ZERO Web Search Dispatch   │
 │   - OpenRouter (DeepSeek)    │                │ • ZERO Cloud Vision Calls    │
 │ • Cloud Vision (HF API)      │                │ • Local CPU Sentence-BERT    │
 │ • DuckDuckGo Web Search      │                │ • Local ChromaDB Storage     │
 │ • Local ChromaDB Storage     │                │ • Fail-Closed Error Policy   │
 └──────────────────────────────┘                └──────────────────────────────┘
```

### Detailed Mode Comparison

| Operational Dimension | 🌐 Normal Mode | 🔒 Private Mode |
|:---|:---|:---|
| **Intended Workload** | General technical research, cross-document reasoning, public standards | Confidential manuals, defense blueprints, proprietary schematics |
| **Primary LLM** | Local Ollama (`llama3.2:3b`) | Local Ollama (`llama3.2:3b`) |
| **Cloud Fallback Chain** | Active: Groq (`llama-3.3-70b`) ──► OpenRouter (`deepseek-r1`) | **Disabled**: No fallback instances attached |
| **Vision Analysis** | Local Ollama + Cloud Hugging Face API (`Llama-3.2-11B-Vision`) | **Local-Only**: Ollama (`moondream:latest` or `llama3.2-vision`) |
| **External Web Search** | Active: DuckDuckGo search augmentation (`duckduckgo-search`) | **Disabled**: Web search function returns empty list |
| **Embeddings** | Local PyTorch CPU (`sentence-transformers/all-MiniLM-L6-v2`) | Local PyTorch CPU (`sentence-transformers/all-MiniLM-L6-v2`) |
| **Vector Storage** | Configured backend (Supabase/pgvector when enabled) plus local ChromaDB | Local ChromaDB only |
| **Failure Policy** | Cloud fallback degradation on local error | **Fail-Closed**: Terminates with HTTP 500 error on local failure |
| **Network Isolation** | May use configured cloud services | Application paths use local services; enforce a true air gap with host/network firewall policy |

### Air-Gapped Vault Transition Animation (Privacy HUD)

Switching between public research mode and classified engineering mode requires absolute operator awareness. DocuMind AI implements an interactive, immersive cybernetic Heads-Up Display (HUD) overlay (`Frontend/src/components/PrivacyTransitionHUD.jsx`) accompanied by real-time audio telemetry (`Frontend/src/utils/audioHaptics.js`):

```
  Normal Mode (Hybrid Active)                   Local Private Mode
 ┌───────────────────────────┐                 ┌───────────────────────────┐
 │ Outbound Egress: ENABLED  │                 │ Outbound Egress: 0.00 KB  │
 │ Cloud Fallbacks: ACTIVE   │ ──────────────► │ Cloud Fallbacks: SEVERED  │
 │ Web Search: AVAILABLE     │   Transition    │ Web Search: HARD-BLOCKED  │
 └───────────────────────────┘   Telemetry     └───────────────────────────┘
               │                                             ▲
               └─────────► [Vault HUD Engagement] ───────────┘
                           • Real-time SHA-256 cipher stream
                           • Frequency waveform analyzer
                           • Synthesized sub-bass haptic sound
```

* **Dynamic Cryptographic Stream**: Generates a live hexadecimal entropy stream mimicking the cryptographic lockdown of local vector embeddings and local inference buffers.
* **Frequency Waveform Visualizer**: Real-time animated audio-frequency SVG bars providing visual confirmation of subsystem isolation.
* **Synthesized Audio Telemetry**: Uses the browser's native **Web Audio API** (`AudioContext`) to generate low-frequency sub-bass hums, cybernetic engage chimes, and isolation lock sounds—requiring zero external audio file downloads.
* **Graceful Motion Lifecycle**: Driven by Framer Motion `AnimatePresence` with backdrop blur (`backdrop-blur-md`), pulsating rings, and auto-dismiss upon verified backend mode commitment.

---

## 🎨 Apple Design System & Fluid Motion Aesthetics

DocuMind AI is crafted according to modern Apple Human Interface Guidelines (HIG), combining minimalist elegance with high-density engineering data presentation.

### 1. Typography Hierarchy
DocuMind AI utilizes Apple's native San Francisco typography stack:
```css
font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", 
             "Helvetica Neue", Helvetica, Arial, sans-serif;
```
* **Display Headlines**: SF Pro Display, tracking `-0.025em`, high-contrast moonlit silver (`#FFFFFF` to `#C0C0C0`).
* Body text uses the available system font. The map uses compact labels of at least 11px and 14px passage text.
* **Monospace Data Elements**: SF Mono / JetBrains Mono for alphanumeric part numbers, tolerances (`±0.05 mm`), and coordinates.

### 2. Curated Color Architecture
* ⬛ **Charcoal Canvas (`#2A2A2A` / `#1E1E1E` / `#121212`)**: Deep matte charcoal backgrounds eliminate glare while preserving contrast during extended maintenance shifts.
* ⚪ **Moonlit Silver (`#C0C0C0` / `#A8A8A8`)**: Refined borders (`rgba(192, 192, 192, 0.15)`), muted secondary typography, and subtle card hover rings.
* 🔴 **Signal Red (`#E10600`)**: Precision-focused accent color used for primary interactive buttons, safety hazard alerts, active knowledge graph highlights, and urgent spec changes.

### 3. Motion and interaction

- The active map tab draws a short underline. Changing passages fades in the new text. Nearby selections scroll into view, while distant jumps go directly to the target.
- The connection atlas limits the entrance effect to cards near the start of the diagram. Long labels stay inside the card. Full details appear on selection.
- In 3D, nodes and points brighten on hover without a floating text box. Dragging takes control of the camera. The embedding view resumes automatic rotation three seconds after the interaction ends.
- Use **Pause workspace animations** in the top bar or the system reduced-motion setting to disable these transitions and automatic rotation. Selection, manual rotation and zoom remain available.

---

## 🏛️ System Architecture & Data Flow Maps

### 1. End-to-End System Architecture

```mermaid
flowchart TB

    subgraph CLIENT["Frontend — React 19 + Next.js 16 App Router + Three.js"]
        Landing["Landing Page (Lenis + GSAP Scroll)"]
        Chat["Chat Interface (SSE Stream & Citations)"]
        CompareUI["Revision Comparison (Diff UI)"]
        GraphUI["3D Knowledge Graph & Embedding Atlas"]
        LibraryUI["Document Ingestion Library (Public vs Vault)"]
        SettingsUI["Mode Toggle & Theme Drawer"]
    end

    subgraph API["Backend API — FastAPI (api.py)"]
        ModeRoute["GET / POST /mode"]
        ChatRoute["POST /chat (SSE)"]
        CompareRoute["POST /compare"]
        GraphRoute["GET /knowledge-graph & /map"]
        UploadRoute["POST /upload (SSE)"]
        DocRoute["GET / DELETE /documents & /privacy"]
        SearchRoute["GET /search & /health"]
    end

    subgraph PIPELINES["Intelligence & Processing Layer"]
        PDFProc["Unified Docling Ingestion (Docling, HybridChunker, Vision)"]
        CompEngine["Revision Diff Engine (backend/comparison.py)"]
        KGBuilder["Knowledge Graph Engine (backend/knowledge_graph.py)"]
        HybridRet["Hybrid Retriever (Sub-Query + Dense + BM25 + RRF + Reranker)"]
        LLMOrch["LLM Chain & Router (backend/llm.py)"]
        VisionProc["Diagram / Schematic Analyzer (backend/vision.py)"]
    end

    subgraph STORAGE["Vector Storage & Persistence (Tri-Backend)"]
        SupabaseStore["Cloud Supabase pgvector (HNSW Indexing)"]
        PGVecStore["Local PostgreSQL pgvector"]
        ChromaStore["Local ChromaDB (Private Mode)"]
        FileStore["data/ (PDFs, Office, Page Images, Crops)"]
        PrivacyStore["Privacy & Chat Manifests (.file_privacy.json)"]
    end

    subgraph ENGINES["Inference Providers"]
        OllamaLocal["Local Ollama (llama3.2:3b, moondream)"]
        GroqCloud["Cloud Groq Fallback (openai/gpt-oss-120b)"]
        OpenRouterCloud["Cloud OpenRouter Fallback (openai/gpt-oss-20b)"]
        HFCloud["Hugging Face Vision API (Llama-3.2-11B-Vision)"]
    end

    CLIENT --> API
    API --> PIPELINES
    PIPELINES --> STORAGE
    PIPELINES --> ENGINES
```

---

### 2. Unified Docling Document Ingestion Pipeline

```mermaid
flowchart TB
    Doc["Uploaded Document (PDF, DOCX, XLSX, PPTX, MD, TXT, CSV)"] --> Docling["Docling DocumentConverter (docling_loader.py)"]

    Docling --> Layout["Layout Detection (docling-layout-heron) & Optional OCR"]
    Docling --> TableFormer["TableFormer Structure Extraction"]
    Docling --> ImgExtract["Render Page Images & Embedded Figures"]

    ImgExtract --> PageStore["Store in data/page_images/ & data/extracted_images/"]
    PageStore --> VisionModel["Vision Model (Ollama / HF) for Visual Pages"]
    VisionModel --> FigureChunks["Figure & Visual Chunks (figure_id, page)"]

    Layout --> HybridChunker["Docling HybridChunker (all-MiniLM-L6-v2, max 150 tokens)"]
    TableFormer --> HybridChunker
    HybridChunker --> TextTableChunks["Contextualized Text & Table Chunks (headings, page, chunk_type)"]

    TextTableChunks --> Embed["Local sentence-transformers (all-MiniLM-L6-v2, 384D)"]
    FigureChunks --> Embed

    Embed --> VectorDB[("Supabase pgvector (Normal) / ChromaDB (Private)")]
```

---

### 3. Hybrid Intent-Aware Retrieval & Fusion Engine

```mermaid
flowchart TB
    Query["User Technical Query"] --> Classifier["Query Intent Classifier (backend/llm.py)"]
    Query --> Decomp["Sub-Query Decomposition & Doc Matching (hybrid.py)"]

    Classifier --> Intent{"Classified Intent"}
    Intent -->|"Factual / Spec"| StratSpec["text_k=8, table_k=3..5"]
    Intent -->|"Table Lookup / Comparison"| StratTable["table_k=5..7 + per-doc balance"]
    Intent -->|"Diagram / Multimodal"| StratDiag["visual_k=5..7"]

    Decomp --> ParallelSearch["Parallel Multi-Modal Search (per sub-query & doc)"]
    StratSpec --> ParallelSearch
    StratTable --> ParallelSearch
    StratDiag --> ParallelSearch

    ParallelSearch --> TextSearch["Dense Vector Search (Supabase / ChromaDB)"]
    ParallelSearch --> BM25Search["Sparse BM25 Keyword Search (nlp.py)"]
    ParallelSearch --> TableSearch["Table-Boosted Vector Search (chunk_type='table')"]
    ParallelSearch --> VisualSearch["Visual-Boosted Vector Search (chunk_type='figure'/'visual_page')"]

    TextSearch --> Fusion["Reciprocal Rank Fusion (RRF, k=60) + Page Diversity"]
    BM25Search --> Fusion
    TableSearch --> Fusion
    VisualSearch --> Fusion

    Fusion --> CrossEnc["Cross-Encoder Reranker (BAAI/bge-reranker-base, top-25 pool)"]
    CrossEnc --> Interleave["Round-Robin Interleave (if multi-part) -> Top-8 Context"]

    Interleave --> Synth["Evidence-Grounded Prompt Synthesis"]
    Synth --> Response["SSE Streaming Output with Verified Citations"]
```

---

### 4. Document Content Comparison Pipeline

```mermaid
flowchart TB
    A["File A in active workspace"] --> Read["Read all indexed content and screen privacy"]
    B["File B in active workspace"] --> Read
    Read --> Source["Retain full chunks and page references"]
    Source --> Passages["Split passages and deduplicate repeated text"]
    Passages --> Exact["Find matching text across both files"]
    Exact --> Related["Pair remaining closely worded passages"]
    Related --> Results["Matches, differences, and unmatched passages"]
    Source --> Contents["Independent side-by-side contents"]
    Results --> UI["Paginated comparison UI and mode-scoped history"]
    Contents --> UI
```

---

### 5. Dual Operating Mode Security Boundary

```mermaid
flowchart TB
    subgraph APP["DocuMind AI Application Core"]
        Request["Incoming Request (/chat, /upload, /compare)"]
        ModeCheck{"Check Mode: is_private_mode()"}
    end

    subgraph LOCAL["Local Service Environment"]
        LocalLLM["Local Ollama (llama3.2)"]
        LocalVision["Local Ollama (moondream)"]
        LocalEmbed["Local CPU PyTorch (MiniLM-L6-v2)"]
        LocalDB["Local ChromaDB (data/chroma_db)"]
    end

    subgraph CLOUD["External Cloud Services (Normal Mode Only)"]
        Groq["Groq Cloud API (Llama-3.3-70B)"]
        OpenRouter["OpenRouter API (DeepSeek-R1)"]
        HFAPI["Hugging Face Vision API"]
        DDGS["DuckDuckGo Web Search"]
    end

    Request --> ModeCheck

    ModeCheck -->|"Private Mode"| LocalOnly["Strict Local Enforcement"]
    LocalOnly --> LocalLLM
    LocalOnly --> LocalVision
    LocalOnly --> LocalEmbed
    LocalOnly --> LocalDB

    ModeCheck -->|"Normal Mode"| Hybrid["Hybrid Cloud Enabled"]
    Hybrid --> LocalLLM
    LocalLLM -.->|"On Failure"| Groq
    Groq -.->|"On Failure"| OpenRouter
    Hybrid --> HFAPI
    Hybrid --> DDGS
    Hybrid --> LocalEmbed
    Hybrid --> LocalDB

    style LOCAL fill:#2a2a2a,stroke:#c0c0c0,stroke-width:2px
    style CLOUD fill:#2a2a2a,stroke:#e10600,stroke-width:2px
```

---

## 🧠 Natural Language Processing (NLP) Pipeline & Architecture

Natural Language Processing (NLP) forms the cognitive foundation of DocuMind AI. While generic RAG systems treat engineering documentation as arbitrary strings of unstructured natural text, DocuMind AI implements a specialized NLP pipeline engineered explicitly for alphanumeric part numbers, high-density tabular matrices, tight numerical tolerance envelopes, and topological entity-relationship extraction.

```
                  ┌──────────────────────────────────────────────────────────────┐
                  │                 Unstructured PDF Manual Stream               │
                  └──────────────────────────────┬───────────────────────────────┘
                                                 │
                                                 ▼
                  ┌──────────────────────────────────────────────────────────────┐
                  │      1. Boundary-Aware Tokenization & Layout Segmentation    │
                  │      • PyMuPDF text stream extraction + bounding coordinates │
                  │      • Regex-protected numerical quantities (315 bar ±2.5)   │
                  │      • Preserved Markdown tables & hierarchical heading tree │
                  └──────────────────────────────┬───────────────────────────────┘
                                                 │
                                                 ▼
             ┌───────────────────────────────────┴───────────────────────────────────┐
             │                                                                       │
             ▼                                                                       ▼
┌──────────────────────────────┐                                        ┌──────────────────────────────┐
│  2A. Dense Semantic Branch   │                                        │  2B. Sparse Lexical Branch   │
│  • Sentence-BERT Transformer │                                        │  • Okapi BM25 Indexing       │
│  • all-mpnet-base-v2 (768D)  │                                        │  • Alphanumeric IDs (RV-101) │
│  • L2 Normalized Cosine Space│                                        │  • Sub-word inverted tokens  │
└──────────────┬───────────────┘                                        └──────────────┬───────────────┘
               │                                                                       │
               └───────────────────────────────────┬───────────────────────────────────┘
                                                   │
                                                   ▼
                  ┌──────────────────────────────────────────────────────────────┐
                  │      3. Reciprocal Rank Fusion (RRF) & Candidate Scoring     │
                  │      • RRF(d) = Σ 1 / (60 + r_m(d))                          │
                  │      • Intent-weighted candidate re-ranking (k=60)           │
                  └──────────────────────────────┬───────────────────────────────┘
                                                 │
                                                 ▼
                  ┌──────────────────────────────────────────────────────────────┐
                  │      4. Linguistic Query Intent Classification               │
                  │      • Zero-shot & few-shot intent classifier                │
                  │      • Classes: Factual | Table Matrix | Schematic | SOP     │
                  └──────────────────────────────┬───────────────────────────────┘
                                                 │
                                                 ▼
                  ┌──────────────────────────────────────────────────────────────┐
                  │      5. Named Entity (NER) & Relation Extraction (RE)        │
                  │      • Extracts: Components, Specs, Standards, Warnings      │
                  │      • Triples: [Component] ──(HAS_SPEC)──► [Rating]         │
                  │      • Feeds Interactive 3D Engineering Knowledge Graph      │
                  └──────────────────────────────┬───────────────────────────────┘
                                                 │
                                                 ▼
                  ┌──────────────────────────────────────────────────────────────┐
                  │      6. Evidence-Grounded Synthesis & Constrained Prompting  │
                  │      • Strict negative constraints (anti-hallucination)      │
                  │      • Bounding box page citations [Evidence X]              │
                  │      • SSE streaming via Groq Llama-3.3-70B / Ollama Llama-3 │
                  └──────────────────────────────────────────────────────────────┘
```

### 1. NLP Subsystem Overview & End-to-End Flow
The DocuMind AI NLP subsystem operates across four interconnected tiers:
1. **Linguistic Ingestion & Preprocessing**: Extracts text streams from PDF manuals while preserving structural punctuation, tabular geometries, and bounding coordinate metadata.
2. **Dual-Representation Hybrid Indexing**: Encodes semantic concept spaces through dense vector embeddings while preserving exact lexical alphanumeric identifiers through sparse inverted BM25 indices.
3. **Intent Classification & Adaptive Routing**: Dynamically parses the linguistic intent of incoming engineering queries and steers retrieval weights to optimal context types (narrative text, tabular grids, or schematic diagrams).
4. **Knowledge Triplet Synthesis & Grounded Generation**: Mines entities and directed relational edges to populate topological knowledge graphs while enforcing strict grounding constraints during LLM token generation.

---

### 2. Boundary-Aware Tokenization & Semantic Chunking
Conventional character-based chunking truncates critical technical specs (e.g., splitting `315` and `bar` across chunks, or severing table header rows from data cells). DocuMind AI implements **boundary-aware semantic chunking**:

* **Sliding Window Tokenization**: Dynamic window sizing ($C_{\text{size}} = 600$ to $1000$ tokens) with a sliding overlap ($\Delta_{\text{overlap}} = 100$ tokens) to guarantee contextual continuity across paragraph and section boundaries.
* **Numerical & Unit Protection**: Regular expression lookaheads protect compound engineering values (e.g., `142 MPa (20.6 ksi)`, `400V AC ± 10%`, `3,750 RPM`, `-40°C to +85°C`) from split boundaries.
* **Atomic Markdown Table Preservation**: Extracted tables are converted into structured Markdown representations and treated as single, indivisible semantic blocks with prepended column headers, ensuring row-column associativity is never compromised.
* **Hierarchical Section Anchoring**: Every chunk inherits parent metadata including Document Name, Section Hierarchy (`TOC > Section 3.2 > Subsection A`), and 1-indexed Page Number.

---

### 3. Dense Semantic Embeddings & Latent Space Geometry
DocuMind AI maps technical language into continuous high-dimensional vector spaces using transformer-based Sentence-BERT architectures:

* **Embedding Models**:
  * **Primary (Cloud/Production)**: `sentence-transformers/all-mpnet-base-v2` producing $768$-dimensional dense vectors optimized for semantic sentence similarity.
  * **Edge/Private Mode**: `sentence-transformers/all-MiniLM-L6-v2` producing $384$-dimensional dense vectors running locally on CPU with sub-15ms inference latency.
* **Mathematical Similarity Formulation**:
  All dense vectors are $L_2$-normalized during indexing ($\|v\|_2 = 1$). Semantic proximity between query embedding $q \in \mathbb{R}^d$ and document chunk embedding $d \in \mathbb{R}^d$ is calculated via Cosine Similarity:
  $$\text{Cosine Similarity}(q, d) = \frac{q \cdot d}{\|q\|_2 \|d\|_2} = \sum_{i=1}^{d} q_i d_i$$
* **Latent Dimensionality Reduction & Clustering**:
  To render the **3D Semantic Embedding Atlas**, high-dimensional vector embeddings are projected into 3D Cartesian coordinates $\mathbf{p} = [x, y, z] \in \mathbb{R}^3$ using Principal Component Analysis (PCA):
  $$\mathbf{p} = \mathbf{W}_{\text{PCA}}^T (d - \mu)$$
  Unsupervised $K$-Means clustering ($k = 5$) groups related technical themes (e.g., *Hydraulic Circuits*, *Electrical Ratings*, *Safety SOPs*), with cluster centroid titles summarized by the LLM.

---

### 4. Sparse Lexical Search (BM25) & Reciprocal Rank Fusion (RRF)
While dense vector representations capture semantic intent (e.g., understanding that "thermal limit" relates to "maximum operating temperature"), they notoriously struggle with exact alphanumeric engineering part numbers (e.g., distinguishing between `Relief Valve RV-101` and `Relief Valve RV-102`).

DocuMind AI resolves this via **Hybrid Dense-Sparse Fusion**:

* **Okapi BM25 Lexical Scoring**:
  Queries and document chunks are tokenized with an inverted index. For query $Q$ with terms $q_1, \dots, q_n$ and document $D$:
  $$\text{BM25}(D, Q) = \sum_{i=1}^n \text{IDF}(q_i) \cdot \frac{f(q_i, D) \cdot (k_1 + 1)}{f(q_i, D) + k_1 \cdot \left(1 - b + b \cdot \frac{|D|}{\text{avgdl}}\right)}$$
  Where $k_1 = 1.5$ regulates term frequency saturation and $b = 0.75$ penalizes document length.
  
  $$\text{IDF}(q_i) = \ln \left( \frac{N - n(q_i) + 0.5}{n(q_i) + 0.5} + 1 \right)$$
* **Reciprocal Rank Fusion (RRF)**:
  Rather than attempting linear score normalization across disparate metric scales, DocuMind AI employs **Reciprocal Rank Fusion (RRF)** with constant $k = 60$:
  $$\text{RRF}(d) = \sum_{m \in M} \frac{1}{k + r_m(d)} = \frac{1}{60 + r_{\text{dense}}(d)} + \frac{1}{60 + r_{\text{bm25}}(d)}$$
  Where $r_{\text{dense}}(d)$ is the rank of document $d$ in dense vector retrieval, and $r_{\text{bm25}}(d)$ is the rank in sparse lexical retrieval. This guarantees that candidates ranking high in either dense semantic similarity OR exact alphanumeric match are prioritized.

---

### 5. Linguistic Intent Classification & Adaptive Prompt Steering
Incoming user queries are parsed by an intent classifier (`backend/llm.py` and `backend/nlp.py`) before retrieval execution:

| Intent Class | Linguistic Trigger Patterns | Exemplar Query | Adaptive Retrieval Strategy | Prompt Constraint Policy |
|:---|:---|:---|:---|:---|
| **Factual / Spec** | *"What is"*, *"rated value"*, *"tolerance"*, *"model"* | *"What is the continuous rated voltage of Drive Motor M1?"* | High text vector weight ($k=5$), metadata filter by equipment ID | Exact value lookup, strict citation anchoring |
| **Structured Table** | *"Table"*, *"matrix"*, *"minimum"*, *"maximum"*, *"tensile"* | *"Verify minimum tensile yield strength for 316L at 350°C"* | High table chunk weight ($k=4$), table schema filtering | Preserves matrix rows, checks column units |
| **Schematic / CAD** | *"Schematic"*, *"circuit"*, *"figure"*, *"wiring"*, *"P&ID"* | *"Extract relief valve RV-101 cracking pressure from Figure 6.1"* | High figure/visual chunk weight ($k=4$), OCR visual captions | Visual figure citation, spatial coordinate cross-check |
| **Procedural / SOP** | *"Procedure"*, *"steps"*, *"how to"*, *"calibrate"*, *"SOP"* | *"Explain sequential SOP-14 bearing lubrication protocol"* | High narrative chunk weight ($k=5$), sequential section ordering | Numbered procedural steps, PPE safety warnings |

---

### 6. Named Entity Recognition (NER) & Relation Extraction (RE)
DocuMind AI incorporates a domain-specialized rule and neural extraction engine to automatically construct structured knowledge graphs directly from unstructured technical literature:

```
  [Entity: Drive Motor M1]  ──(HAS_SPEC)──────►  [Entity: 400V AC ± 10%]
            │
            ├──(SHOWN_IN)──────►  [Entity: Figure 4.2 Wiring Schematic]
            │
            ├──(HAS_WARNING)───►  [Entity: DANGER: Residual Capacitance]
            │
            ├──(MAINTENANCE)───►  [Entity: SOP-14 Bearing Lubrication]
            │
            └──(CO_OCCURS)─────►  [Entity: Hydraulic Pump P1]
```

* **Entity Types Identified**:
  * 🟡 `COMPONENT`: Physical equipment, actuators, motors, valves, pumps, PLC controllers (`RV-101`, `Motor M1`, `Pump P1`).
  * 🟢 `SPECIFICATION`: Numerical ratings, operational limits, pressure thresholds (`315 bar`, `400V AC`, `90°C`, `142 MPa`).
  * 🔴 `WARNING`: Hazard classifications, safety directives, PPE rules (`DANGER: High Voltage`, `CAUTION: Thermal Hazard`).
  * 🔵 `FIGURE`: Technical drawings, P&IDs, wiring diagrams, exploded assemblies (`Figure 4.2`, `Schematic 6.1`).
  * ⚪ `PROCEDURE`: Standard Operating Procedures, calibration sequences, maintenance checklists (`SOP-14`, `Calibration Protocol`).
* **Directed Relation Extraction**:
  Entities are synthesized into directed semantic triples:
  $$\langle \text{Subject}, \text{Relation}, \text{Object} \rangle \in \mathcal{E} \times \mathcal{R} \times \mathcal{E}$$
  Where $\mathcal{R} = \{\text{HAS\_SPEC}, \text{SHOWN\_IN}, \text{HAS\_WARNING}, \text{MAINTENANCE}, \text{CO\_OCCURS}, \text{CONTAINS}, \text{NEXT\_TABLE}, \text{GOVERNED\_BY}\}$.
  `CO_OCCURS` means two components appear in one passage. Verify physical connections in the manual. These relationships are rendered dynamically in the **3D Knowledge Graph** (`Frontend/src/pages/KnowledgeMap.jsx`).

---

### 7. Evidence-Grounded Prompt Engineering & Hallucination Mitigation
To ensure zero hallucination in critical engineering environments, DocuMind AI injects retrieved context with rigorous syntactic boundary markers:

```markdown
## Core Rules
1. Answer ONLY from the retrieved evidence. NEVER hallucinate specifications, values, or procedures.
2. Do NOT invent component relationships or fabricate connections not shown in the evidence.
3. Preserve exact numerical values and units from the source material.
4. Distinguish between EXPLICIT facts and INFERRED information. Label inferences clearly.
5. When evidence is insufficient, say: "The available documentation does not contain enough information to answer this."

## Evidence Context
[Evidence 1] 📊 TABLE — Page 4 (ASTM_A240_Spec.pdf)
Table: High Temperature Tensile Data
| Grade | Temp (°C) | Min Yield Strength (MPa) | Tensile Strength (MPa) |
| 316L  | 350       | 142                      | 440                    |
────────────────────────────────────────────────────────────
```

---

### 8. Empirical NLP Quantitative Evaluation & Benchmarks
Run `npm run review:benchmark` to test 110 synthetic questions against 13
files in `eval/documents`. The dataset includes 36 Telugu questions and 14
library-wide searches. See `eval/golden_engineering_benchmark.jsonl`.
English and Telugu scores preserve Unicode letters and combining marks.
A source hit requires a numbered citation to the expected file and location.
Retrieval recall separately checks whether that passage was returned.
Exact measurement extraction can answer simple, unambiguous labels directly.
The benchmark measures the application as a whole, including this extraction step.
The Overview panel reads aggregate results from `Frontend/public/review-metrics.json`.
The isolated runner publishes counts and scores only. It excludes raw questions,
answers, filenames and source passages. Run `npm run review:probes` for separate
comparison and bilingual OCR checks. See [the local review guide](docs/local-review.md).
Numeric matching keeps unit case and signs. Only questions with numeric references
contribute to the numeric score. Measurement checks look for supported values and
units in the cited excerpt. A match alone cannot establish the meaning of a claim.
Token F1 measures word overlap with short references. It does not establish
factual correctness. Numeric scoring recognizes a limited list of units.
Earlier ten-question results in `eval/local-smoke-results.json` predate this dataset.
The small text corpus establishes basic behavior. Measurements for scanned PDFs, complex tables, diagrams, and real document revisions require a representative evaluation set.

---

## 💻 Technology Stack

### Frontend Architecture
* **Core Framework**: React 19 with Next.js 16 (App Router with Turbopack)
* **3D Visualizations & WebGL**: Three.js, `@react-three/fiber` v9, `@react-three/drei` v10, `@react-three/postprocessing`
* **Styling System**: Tailwind CSS v4 + custom CSS design tokens
* **Animation & Motion**: Framer Motion v13, GSAP v3 (ScrollTrigger), Lenis smooth scrolling
* **Iconography**: Lucide React, Phosphor Icons (`@phosphor-icons/react`)
* **Markdown & Tables**: `react-markdown` with `remark-gfm`
* **Document Rendering**: `react-pdf` for browser PDF rendering and citation previews

### Backend Architecture
* **Web Framework**: FastAPI (ASGI) running on Python 3.10+
* **Server**: Uvicorn
* **Data Schemas & Validation**: Pydantic v2
* **Multimodal Document Ingestion**: **IBM Docling** (`DocumentConverter`, `HybridChunker`, `TableFormer`, `docling-layout-heron`, `rapidocr`), PyMuPDF (`fitz` for on-demand page viewer PNG rendering), Pillow (`PIL`)
* **Vector Database (Tri-Backend Architecture)**:
  * **Supabase Cloud pgvector**: Cloud PostgreSQL with pgvector extension, HNSW indexing, and live dashboard management.
  * **Local PostgreSQL pgvector**: Enterprise on-premise PostgreSQL database with pgvector and HNSW cosine distance indexing.
  * **ChromaDB**: Local, zero-configuration embedded vector database for air-gapped Private Mode execution.
* **Dense Embeddings**: `sentence-transformers/all-MiniLM-L6-v2` running locally on CPU via PyTorch (384D)
* **Sparse Lexical Search**: Okapi BM25 (`_rank_lexically` in `backend/nlp.py`) fused with dense vector search via Reciprocal Rank Fusion ($k=60$)
* **Reranking**: Cross-encoder reranker (`BAAI/bge-reranker-base`, enabled by default across top-25 fused candidates)
* **External Web Search**: `duckduckgo-search` (strictly disabled in Private Mode)

### Supported Inference Providers
* **Local Primary LLM**: Ollama (`llama3.2:3b`)
* **Local Primary Vision**: Ollama (`moondream:latest` or `llama3.2-vision`)
* **Normal Mode Fallback 1**: Groq API (`openai/gpt-oss-120b`)
* **Normal Mode Fallback 2**: OpenRouter API (`openai/gpt-oss-20b`)
* **Normal Mode Cloud Vision**: Hugging Face Inference API (`meta-llama/Llama-3.2-11B-Vision-Instruct`)

---

## 🏆 Research Contributions & Limitations

### Verified Contributions
1. **Evidence-Grounded Multimodal Engineering RAG**: Combines page-aware hierarchical parsing, structured tabular indexing, and strict evidence-anchored synthesis to eliminate hallucinations on technical documentation.
2. **Revision-Aware Differential Retrieval**: A dedicated alignment and change detection pipeline that identifies numerical tolerance shifts (e.g., 80°C → 90°C) and safety warning updates across manual revisions with dual-version citations.
3. **Interactive 3D Entity Relationship Exploration**: A relational knowledge graph representation that moves beyond unsupervised embedding clusters to link physical components to their wiring schematics, maintenance SOPs, and operating parameters.
4. **Audited Runtime Privacy Architecture**: An in-memory dual-mode system providing verifiable fail-closed local execution without cloud data leakage.

### Limitations & Ongoing Work
* **Lack of Native OCR-Free Visual Pretraining**: DocuMind AI relies on PyMuPDF text/table extraction and modular vision models rather than end-to-end vision-only pretraining. Severely degraded scanned PDFs require high-accuracy OCR pre-processing.
* **Scale of Entity Extraction**: Knowledge graph generation over very large documents (>200 pages) requires batching and asynchronous processing to manage local LLM latency.
* **Formal Solver Verification**: While DocuMind AI constrains prompt outputs and verifies numbers using regex, integration with automated SMT solvers (e.g., Z3) for mathematical consistency proof remains planned.

---

## 📊 Reproducible Evaluation & Testing Plan

### Recommended Benchmarking Datasets
* **Curated Multi-Revision Manuals**: Industrial equipment guides (e.g., Siemens, Caterpillar, Rexroth hydraulic guides) featuring multi-revision releases (*Rev A* and *Rev B*).
* **Public Reference Benchmarks**: Adaptations of the [TechQA](https://github.com/primeqa/primeqa) technical support dataset and public document visual QA benchmarks (e.g., DocVQA).

### Evaluation Metrics
| Metric | Definition | Target Objective |
|:---|:---|:---|
| **Retrieval Recall@k** | Fraction of ground-truth relevant pages/tables retrieved within top-$k$ candidates | Evaluate hybrid retrieval effectiveness across multi-vector indices |
| **Answer Correctness** | F1 score and ANLS (Average Normalized Levenshtein Similarity) against verified answers | Measure generation fidelity on complex queries |
| **Citation Precision & Recall** | Proportion of generated citations matching exact ground-truth source pages | Guarantee traceable evidence for engineering safety |
| **Numerical Exact Match (N-EM)** | Strict exact-match rate on numerical values and measurement units | Prevent tolerance hallucinations (e.g., 80°C vs 90°C) |
| **Change Detection F1** | Precision and recall on detecting altered numerical limits and warnings between revisions | Validate document version comparison accuracy |
| **Unsupported Answer Rate** | Frequency of generated claims lacking grounding in retrieved context | Target: < 2% (Strict hallucination suppression) |
| **Air-Gap Leakage Rate** | Number of external HTTP requests emitted while operating in Private Mode | Target: **0% (Absolute Zero External Egress)** |

### Reproducible Automated Evaluation & Test Suite Execution

Run the checks from the repository root. The smoke test uses temporary storage and requires the local models described in the [review guide](docs/local-review.md).

```bash
# 1. Check frontend code and types
npm run lint:frontend
npm --prefix Frontend run typecheck

# 2. Run the backend and frontend test suites
npm test

# 3. With the review app running, check the services
npm run review:check

# 4. Exercise document and privacy workflows in an isolated workspace
npm run review:smoke

# 5. Optional retrieval benchmark
npm run review:benchmark
```

---

## 🚀 Quick Start & Local Setup

### 1. Prerequisites
* Python 3.10+
* Node.js 20.9+ and npm
* [Ollama](https://ollama.ai/) installed and running locally
* Optional: API keys for Groq, OpenRouter, or Hugging Face (for Normal Mode cloud fallback)
* Optional: Supabase project credentials (for Cloud pgvector storage)

### 2. Prepare Local Ollama Models
Ensure the Ollama daemon is running, then pull the required models:
```bash
ollama serve
ollama pull llama3.2:3b
ollama pull moondream:latest
```

### 3. Backend Setup
```bash
# Clone the repository
git clone https://github.com/Yash913212/DocuMind-AI.git
cd DocuMind-AI

# Create and activate virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Start FastAPI backend server
python -m uvicorn api:app --reload --host 127.0.0.1 --port 9000
```
Interactive Swagger API documentation will be available at `http://localhost:9000/docs`.

> **Fresh-clone runtime data initialization:** `data/` (including `data/.file_privacy.json`, `data/.document_conversations.json`, `data/chroma_db/`, and uploaded files) and `.env` are excluded via `.gitignore` so personal documents, credentials, and conversation histories are never committed. On startup, the backend automatically creates `data/` (along with `page_images/` and `extracted_images/`) and initializes `data/.file_privacy.json` and `data/.document_conversations.json` with `{}` if they do not exist, without overwriting existing files. No `.env` file is required for local execution (the backend defaults to local ChromaDB + Ollama when Supabase/cloud keys are omitted).

### 4. Frontend Setup
Open a separate terminal session:
```bash
cd Frontend

# Install dependencies
npm ci

# Start Next.js 16 development server
npm run dev
# Open http://127.0.0.1:3000 in your browser
```

Alternatively, from the project root:
```bash
npm run dev:frontend   # Starts Next.js frontend (http://localhost:3000)
npm run dev:backend    # Starts FastAPI uvicorn backend (http://localhost:9000)
```

---

### 5. Automated Verification & Code Hygiene Checks

Run these commands from the repository root:

```bash
# Full stack automated tests; the runner reports current totals
npm test

# Frontend lint
npm run lint:frontend

# Frontend TypeScript check, from the repository root
npm --prefix Frontend run typecheck

# Production build
npm run build:frontend        # Next.js 16 production build
```

To check the workspace enhancements in the running application:

* Visit **Library**, **Compare**, **Map**, or **Study** to view the non-blocking workspace status strip.
* In **Chat** and **Library**, use the empty workspace state to attach a source; page previews are offered only for document sources with a valid page number.
* On **Knowledge Map**, select **3D space** and activate **Enter 3D view** using a click, Enter or Space. WebGL loads on activation.
* Enable `prefers-reduced-motion: reduce` in your browser or operating system to suppress looping decorative effects.

---

## ⚙️ Environment Configuration

Creating a `.env` file in the project root directory is **optional** for local ChromaDB + Ollama execution. Sensible defaults are built in (`DATA_DIR` defaults to `<repo-root>/data` regardless of working directory, and the vector store falls back to local ChromaDB if Supabase/PostgreSQL credentials are not configured). To customize paths, vector backends, or cloud fallback keys, create `.env`:

```env
# ── Server & CORS ──
PORT=9000
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173

# ── Directory Paths ──
DATA_DIR=./data
DEFAULT_MODE=normal  # Set to "private" for default local-only startup

# ── Vector Store Backend (supabase | pgvector | chroma) ──
VECTOR_STORE_BACKEND=supabase

# ── Supabase Cloud pgvector (when VECTOR_STORE_BACKEND=supabase) ──
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_KEY=your_supabase_service_role_key
SUPABASE_SECRET_KEY=your_supabase_service_role_key
SUPABASE_PUBLISHABLE_KEY=your_supabase_anon_key

# ── Local PostgreSQL pgvector (when VECTOR_STORE_BACKEND=pgvector) ──
PGVECTOR_HOST=localhost
PGVECTOR_PORT=5432
PGVECTOR_USER=postgres
PGVECTOR_PASSWORD=postgres
PGVECTOR_DB=documind
PGVECTOR_TABLE=documents

# ── Local AI Models (Ollama) ──
LLM_PRIMARY=llama3.2:3b
VISION_MODEL=moondream:latest
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2

# ── Cloud API Keys (Optional — Normal Mode Fallbacks Only) ──
# Leave blank or omit when running strictly in Private Mode
GROQ_API_KEY=your_groq_api_key_here
OPENROUTER_API_KEY=your_openrouter_api_key_here
HF_TOKEN=your_huggingface_token_here

# ── Docling Ingestion Settings ──
DOCLING_DO_OCR=true
DOCLING_MAX_TOKENS=150

# ── Retrieval & Reranker Parameters ──
TOP_K=8
RERANK_TOP_K=8
ENABLE_TABLE_RETRIEVAL=true
ENABLE_VISUAL_RETRIEVAL=true
ENABLE_TECHNICAL_MODE=true
ENABLE_CROSS_ENCODER=true
CROSS_ENCODER_MODEL=BAAI/bge-reranker-base
CROSS_ENCODER_TOP_N=25
```

---

## 📡 Complete API Reference

| Method | Endpoint | Description |
|:---|:---|:---|
| `GET` | `/health` | System health status, active mode, vector backend, and local/cloud model availability. |
| `GET` | `/mode` | Returns active engine mode (`normal` or `private`). |
| `POST` | `/mode` | Switches operating mode at runtime (`{"mode": "normal" \| "private"}`). |
| `GET` | `/system/architecture` | Detailed system telemetry: active LLMs, vision engine, vector backend, and hardware policy. |
| `POST` | `/upload` | Streaming SSE endpoint for page-aware multimodal ingestion (PDF, DOCX, XLSX, PPTX, TXT, CSV, MD, images). |
| `GET` | `/documents` | Lists all indexed documents with multimodal element counts (pages, tables, figures). |
| `GET` | `/documents/{name}/info` | Retrieves detailed page, table, and figure metrics for a specific document. |
| `DELETE` | `/documents/{name}` | Deletes a document, clears its embeddings, and purges associated image caches. |
| `POST` | `/documents/{name}/privacy` | Returns the existing classification; rejects moving a document between Normal and Private modes. |
| `GET` | `/documents/{name}/conversations` | Retrieves saved conversation history threads for a specific document. |
| `POST` | `/documents/{name}/conversations` | Appends a conversation turn to document-centric memory storage. |
| `GET` | `/documents/{name}/pages/{num}` | Serves high-resolution rendered page images for inspector previews. |
| `GET` | `/files/{name}` | Serves the original raw document file. |
| `GET` | `/search` | Standalone hybrid search endpoint returning ranked chunks without LLM synthesis. |
| `POST` | `/chat` | Server-Sent Events (SSE) streaming chat endpoint with citations, document memory, and technical verification. |
| `POST` | `/compare` | Compares all indexed passages in two files: matches, differences, unmatched content, and side-by-side sources. |
| `GET` | `/knowledge-graph` | Retrieves entity nodes and relationships. Optional `document` limits results to one indexed file in the active workspace. |
| `GET` | `/map` | Returns embedding coordinates and clusters. Optional `document` filters vectors before projection. |
| `GET` | `/documents/{name}/map` | Returns the selected document’s ordered passages and source references. |
| `POST` | `/nlp/analyze` | Full NLP pipeline diagnostics: tokenization, intent classification, NER, relation extraction, and RRF rank fusion. |
| `POST` | `/quiz` | Generates context-grounded multiple-choice quizzes and flashcards for operator training. |
| `POST` | `/clear` | Clears documents, index entries, and document conversations only in the active mode; preserves the other workspace. |

---

## 📁 Repository File Structure

```
DocuMind-AI/
├── api.py                           # Root forwarder exposing FastAPI app from backend.api
├── package.json                     # Root task orchestrator (npm test, npm run eval, dev, lint)
├── requirements.txt                 # Python dependencies
├── .env                             # Environment configuration
├── README.md                        # Master repository documentation
│
├── Frontend/                        # Next.js 16 App Router + React 19 + Tailwind v4 + Three.js
│   ├── package.json                 # Node dependencies & Next.js scripts
│   ├── next.config.mjs              # Next.js 16 App Router configuration
│   ├── postcss.config.mjs           # PostCSS configuration for Tailwind v4
│   ├── tsconfig.json                # TypeScript compiler configuration
│   ├── .oxlintrc.json               # Oxlint high-speed linter rules (103 rules)
│   ├── README.md                    # Detailed frontend workspace documentation
│   │
│   ├── test/                        # Automated frontend unit tests (`node --test`)
│   │   ├── appHealth.test.mjs       # Backend status & model health normalization
│   │   ├── compareHistoryStore.test.mjs # Revision comparison history & privacy isolation
│   │   ├── workspaceStatus.test.mjs # Workspace ready/starting/unavailable state logic
│   │   ├── mapActivation.test.mjs   # WebGL deferred mounting activation guards
│   │   ├── motionPreferences.test.mjs # Reduced motion accessibility checks
│   │   ├── paletteContract.test.mjs # Apple SF charcoal/silver/red palette validation
│   │   ├── railPresentation.test.mjs # Silver/Red navigation rail color contrast
│   │   ├── readEventStream.test.mjs # SSE upload stream reassembly & error bounds
│   │   ├── visualGeometry.test.mjs  # Deterministic 3D neural lattice mathematics
│   │   └── workspaceUi.test.mjs     # Workspace shell and navigation contracts
│   │
│   └── src/
│       ├── app/                     # Next.js 16 App Router (Landing, SEO, Layouts)
│       │   ├── layout.tsx           # Global HTML shell, typography, & fonts
│       │   ├── page.tsx             # High-conversion production landing page
│       │   ├── [view]/page.tsx      # Dynamic workspace view routing & 307 redirects
│       │   ├── workspace/           # Persistent operator shell (`layout.tsx`, `page.tsx`)
│       │   ├── privacy/page.tsx     # Security and privacy documentation
│       │   ├── terms/page.tsx       # Platform terms of service
│       │   ├── globals.css          # App Router global stylesheet
│       │   ├── not-found.tsx        # 404 handler
│       │   └── opengraph-image.tsx  # Dynamic OpenGraph social card generator
│       ├── App.jsx                  # Client workspace shell and view routing
│       ├── index.css                # Global styling, Apple SF typography, & keyframes
│       ├── components/              # Modular UI components (Rail, Drawers, Simulators, Modals)
│       │   ├── landing/             # Landing components & 3D hero document scene
│       │   │   ├── DocumentScene.tsx# Three.js 3D hero document visualizer
│       │   │   └── LandingPage.tsx  # Interactive landing page with Lenis + GSAP scroll
│       │   ├── Rail.jsx             # Left navigation rail with quick mode toggle
│       │   ├── Inspector.jsx        # Slide-over citation & page preview drawer
│       │   ├── CompareHistoryDrawer.jsx      # Persistent revision comparison history drawer
│       │   ├── ConversationHistoryDrawer.jsx # Multi-session persistent chat history drawer
│       │   ├── ConversationSummaryModal.jsx  # Executive multi-conversation intelligence summarizer
│       │   ├── PrivacyTransitionHUD.jsx      # Air-gapped vault cybersecurity transition HUD modal
│       │   ├── CinematicFX.jsx      # Ambient visual noise & background cinematics
│       │   ├── MotionSafeLayer.jsx  # Lazy, reduced-motion-aware cinematic layer
│       │   ├── ParticleNeuralGlobe.jsx       # Three.js interactive neural particle canvas
│       │   ├── WorkspaceEmptyState.jsx # Shared Chat and Library onboarding state
│       │   ├── WorkspaceStatus.jsx  # Backend, mode, and indexed-document status strip
│       │   ├── InteractiveNLPLab.jsx         # Interactive NLP intelligence sandbox
│       │   ├── InteractiveRAGSimulator.jsx   # Live RAG execution pipeline simulator
│       │   ├── InteractiveRevisionDiffPreview.jsx # Spec drift comparator preview
│       │   ├── CommandPalette.jsx   # ⌘K quick launcher and navigation
│       │   ├── ThemeSettings.jsx    # Settings drawer with privacy engine controls
│       │   ├── ThemeTransitionOverlay.jsx    # Smooth theme switch overlay
│       │   ├── BrandIdentity.jsx    # SVG branding components
│       │   └── WorkspaceEntrance.jsx# Workspace transition & onboarding
│       ├── utils/
│       │   ├── appHealth.js          # Health endpoint normalization and timeout handling
│       │   ├── workspaceStatus.js    # Status strip copy and labels
│       │   ├── mapActivation.js      # Explicit WebGL activation guard
│       │   ├── motionPreferences.js  # Decorative-motion preference gate
│       │   ├── railPresentation.js   # Navigation rail visual styles
│       │   ├── readEventStream.js    # Resilient SSE chunk reader
│       │   ├── sourcePresentation.js # Citation source and page-preview presentation
│       │   ├── neuralLattice.js      # Deterministic 3D lattice generation
│       │   ├── compareHistoryStore.js# Revision comparison persistence (normal & private scoped)
│       │   ├── chatSessionStore.js   # Multi-session persistence & document-centric memory
│       │   ├── workspaceMotion.js    # Spring physics & transition presets
│       │   └── audioHaptics.js       # Synthesized Web Audio API sound telemetry
│       ├── pages/
│       │   ├── WorkspaceOverview.jsx # Live workspace and saved evaluation results
│       │   ├── Chat.jsx             # Streaming conversation with citation chips & document memory
│       │   ├── Library.jsx          # Dual-mode Document Library (Public Repository vs Private Vault)
│       │   ├── Compare.jsx          # Side-by-side document revision diff UI
│       │   ├── KnowledgeMap.jsx     # 3D Knowledge Graph & Embedding Atlas (Three.js)
│       │   └── StudyMode.jsx        # Quiz and flashcard practice interface
│       └── context/
│           ├── UIContext.jsx        # Inspector, document library, and privacy mode provider
│           ├── ThemeContext.jsx     # Theme mode and accent color state provider
│           └── ScrollContext.jsx    # Lenis smooth-scroll provider
│
├── backend/                         # Backend Application (FastAPI + LangChain + ChromaDB + pgvector)
│   ├── api.py                       # Complete FastAPI endpoints, SSE streaming, & lifecycle
│   ├── config.py                    # Centralized settings & privacy mode toggle
│   ├── database.py                  # Tri-backend vector store router (Supabase / pgvector / ChromaDB)
│   ├── models.py                    # Pydantic schemas (Chat, Compare, Graph, Quiz, Privacy)
│   ├── llm.py                       # Ollama local inference + fallback chains
│   ├── nlp.py                       # NLP segmentation, intent classifier, NER, & RRF engine
│   ├── vision.py                    # Diagram analysis & multimodal OCR routines
│   ├── comparison.py                # Document revision alignment & diff engine
│   ├── knowledge_graph.py           # Entity extraction & relationship graph engine
│   ├── privacy_manager.py           # Manifest for file privacy mode gating (.file_privacy.json)
│   ├── conversation_manager.py      # Document-centric conversation history (.document_conversations.json)
│   ├── ingestion/
│   │   ├── processor.py             # Main document ingestion & SSE orchestrator (routes to Docling)
│   │   ├── docling_loader.py        # Unified IBM Docling loader, TableFormer, & HybridChunker
│   │   ├── pdf_processor.py         # PyMuPDF on-demand page viewer rendering & artifact helpers
│   │   └── office_processor.py      # Legacy Office parser module
│   ├── retrieval/
│   │   ├── hybrid.py                # Sub-query decomposed dense + BM25 retriever + RRF fusion
│   │   └── reranker.py              # Cross-encoder dense reranking (bge-reranker-base)
│   └── vectorstore/
│       ├── pgvector_store.py        # Local PostgreSQL pgvector provider (HNSW indexing)
│       └── supabase_store.py        # Supabase cloud pgvector provider
│
├── tests/                           # Automated Backend Test Suite (42 unittest tests)
│   ├── test_citation_verification.py# Source citation validity & page anchoring
│   ├── test_comparison.py           # Revision alignment, tolerance drift, safety warnings
│   ├── test_docling_loader.py       # Docling PDF, DOCX, XLSX, PPTX, CSV, and empty-file tests
│   ├── test_document_catalog.py     # Library inventory & catalog streaming checks
│   ├── test_evaluation.py           # Evaluation scoring metric unit tests
│   ├── test_hybrid_retrieval.py     # RRF scoring, sub-query decomposition, interleaving, diversity
│   ├── test_knowledge_graph.py      # Entity extraction, deduplication, edge mapping
│   ├── test_privacy_manager.py      # Air-gapped isolation between normal and private files
│   └── test_upload_revisions.py     # Revision replacement & rollback consistency checks
│
├── eval/                            # RAG Benchmarking Suite
│   ├── evaluate_rag.py              # Repeatable evaluation runner (recall, precision, latency)
│   ├── golden_engineering_benchmark.jsonl # Reviewed ground-truth technical Q&A dataset
│   ├── evaluation_template.jsonl    # Benchmark template for custom corpora
│   └── generate_golden_dataset.py   # Dataset generator utility
│
├── scripts/                         # Database Migration Utilities
│   ├── init_pgvector.sql            # PostgreSQL schema & HNSW index definition
│   └── migrate_to_pgvector.py       # ChromaDB -> pgvector data migration script
│
├── data/                            # Local Data Store & Persistence
│   ├── .file_privacy.json           # File privacy access mode manifest (Normal vs Private)
│   ├── .document_conversations.json # Document-centric questions and answers memory store
│   ├── chroma_db/                   # Persistent ChromaDB vector database
│   ├── page_images/                 # Rendered page images for citation inspection
│   └── extracted_images/            # High-resolution crops of figures & tables
│
└── docs/
    ├── DocLens_Technical_Specification_Document.md  # Detailed research whitepaper
    └── cinematic-workspace-redesign.md              # UI/UX engineering design document
```

---

## 📚 Academic References

1. Reimers, N., & Gurevych, I. (2019). **Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks**. In *Proceedings of the 2019 Conference on Empirical Methods in Natural Language Processing (EMNLP-IJCNLP)*.
2. Cormack, G. V., Clarke, C. L., & Buettcher, S. (2009). **Reciprocal Rank Fusion outperforms Condorcet and individual rank learning methods for informational ad-hoc retrieval**. In *Proceedings of the 32nd International ACM SIGIR Conference on Research and Development in Information Retrieval*.
3. Robertson, S., & Zaragoza, H. (2009). **The Probabilistic Relevance Framework: BM25 and Beyond**. *Foundations and Trends in Information Retrieval*, 3(4), 333–389.
4. Lewis, P., et al. (2020). **Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks**. In *Advances in Neural Information Processing Systems (NeurIPS 2020)*.
5. McKie, J., et al. (2024). **PyMuPDF: High-performance Python library for data extraction and manipulation of PDF documents**. Artifex Software.
6. Chroma Core Team. (2023). **Chroma: The AI-native open-source embedding database**.
7. Touvron, H., et al. (2024). **The Llama 3 Herd of Models**. Meta AI.

---

## Implementation Update: Docling Ingestion, Private Mode, Retrieval, and Evaluation

### Supported Upload Formats & Docling Extraction

The upload API (`POST /upload`) routes **PDF, DOCX, XLSX, PPTX, Markdown, TXT, and CSV** through **IBM Docling** (`backend/ingestion/docling_loader.py`), while standalone **JPG/JPEG, PNG, and WebP** images combine vision-model analysis with Docling OCR text extraction. Legacy `.doc`, `.xls`, and `.ppt` files are not supported; convert them to newer Office formats first.

Docling's `DocumentConverter` and `HybridChunker` (`DOCLING_MAX_TOKENS=150`, aligned to `all-MiniLM-L6-v2`) preserve headings, repeated table headers, and source anchors:

| Format | Indexed content | Citation location |
|:---|:---|:---|
| PDF | Extracted layout text, TableFormer tables, figures, bounded page images; local multilingual Tesseract OCR | Page number / Table / Figure |
| DOCX | Sections, paragraphs, lists, and linearized tables | Passage / Heading / Table number |
| XLSX | Structured worksheet tables | Table / Sheet anchor |
| PPTX | Slide text and tables | Slide number |
| MD / TXT / CSV | Structured text or table chunks | Passage / Table anchor |

Page previews for PDFs (`/documents/{name}/pages/{num}`) are rendered on demand via `PyMuPDF`. Extraction quality should still be verified against the original document for dense formulas, complex merged cells, or degraded scans.

Install the Python requirements with `pip install -r requirements.txt`. Docling downloads its layout and TableFormer weights locally (~505 MB) on first PDF run and operates offline afterward.

### Multilingual PDF and Image OCR

PDF text layers and Unicode document text retain their original language. Scanned PDFs and JPG/JPEG, PNG, and WebP images use local Tesseract OCR with script detection. In Library or Chat, choose **Document language → Telugu + English** for Telugu documents, **English**, or **Auto** for script detection. Other installed script families appear in the selector, including Tamil, Devanagari (Hindi), Arabic, Cyrillic, and Chinese. Language selection affects extraction, not translation.

Install Tesseract 5 on each document server, then prepare the local models **before** uploads or Private mode:

```powershell
# Windows: install the OCR engine
winget install --id UB-Mannheim.TesseractOCR --exact --source winget
# From the repository, with its Python environment activated
python scripts/setup-ocr.py --all-scripts
```

On Linux, install your distribution's `tesseract-ocr` package; on macOS, `brew install tesseract`. Run the same Python setup command afterward. The setup downloads about 346 MB of pinned, checksum-verified official model data into `data/ocr_models`; models are not committed to Git. Omitting `--all-scripts` installs only Telugu, English, Latin script, and orientation detection. OCR itself uses local files and never downloads language models during uploads. Docling layout/table models must also be cached for offline use.

Optional environment settings: `TESSERACT_CMD` (executable path), `OCR_MODEL_DIR` (model directory), and `OCR_DEFAULT_LANGUAGES` (`auto`, `tel+eng`, or another installed combination). Use `--directory` with setup when configuring a custom model directory. `GET /ocr/languages` reports installed choices; `POST /upload?ocr_languages=tel%2Beng` selects languages for one upload. Both PDF and image extraction use the same selection, independently per request, in either workspace mode. Restart the backend after installation and re-upload older documents to extract their text again.

Auto detects the dominant script in each image region. Short text, mixed scripts, handwriting, rotation, and poor scans can reduce accuracy; select the appropriate script explicitly when needed. If detection fails, Telugu + English is used with a warning. Missing models fail visibly instead of silently dropping OCR. No OCR system supports literally every language or guarantees perfect transcription; verify critical names and numbers against the source. Multilingual extraction also does not guarantee equally accurate retrieval or answers from the configured embedding and chat models.

To run the real Telugu/English image and scanned-PDF regression test after installing models:

```powershell
$env:DOCUMIND_OCR_INTEGRATION = "1"
python -m unittest tests.test_multilingual_ocr -v
```

The test uses Windows `Nirmala.ttc` by default. On another system, set `DOCUMIND_TELUGU_FONT` to an installed Telugu-capable font. The ordinary unit suite checks request isolation, model validation, and PDF/image configuration without enabling this optional integration test.

### Private Mode Behavior

Private Mode runs entirely locally (`HF_HUB_OFFLINE=1`, `TRANSFORMERS_OFFLINE=1`): it uses locally cached Docling models, `all-MiniLM-L6-v2`, `BAAI/bge-reranker-base`, ChromaDB (`data/chroma_db/`), and local Ollama (`llama3.2:3b` + `moondream:latest`), disabling Groq/OpenRouter/HuggingFace fallbacks and DuckDuckGo web search. Documents are locked to the mode in which they were uploaded. Normal documents cannot be accessed from Private mode, and Private documents cannot be accessed from Normal mode. The library no longer offers a move-between-modes action. Mode changes wait until active requests, including streamed uploads and answers, finish.

Model weights and other required assets must already be cached locally before switching to Private Mode. The application cannot enforce host-level network isolation or guarantee deletion from cloud provider backups.

### Sensitive Documents and Questions

Normal mode screens locally extracted document text, questions, chat history, and retrieved content for common personal financial records, home records, identifiers, and credentials. Detected sensitive content is refused with guidance to upload or ask in Private mode. It is never moved automatically. Rejected uploads do not publish a file or searchable index; a rejected replacement preserves the previous revision. Raw upload images use local vision only, and unreadable images or scanned pages that cannot be screened are directed to Private mode.

Private mode permits these documents and questions using local models and storage. Pasted personal information can also be processed privately without an uploaded file; answers must rely on the information provided. Local models must be available; a cloud fallback is not used when they are unavailable. Screening uses conservative rules and OCR, so it can miss unfamiliar wording, languages, or text that OCR reads incorrectly, and can reject harmless examples. It does not establish document ownership or authorization. Use Private mode deliberately for personal material rather than relying on automatic detection.

Workspace modes are server-wide controls for a trusted, single-process deployment, not user authentication or separate user accounts. Existing cloud uploads are not retroactively erased; indexed content is screened when retrieved. The mode switch lock is process-local, so run one backend worker for this server-wide mode model.

### Retrieval and Citation Handling

Technical retrieval combines:
1. **Deterministic Sub-Query Decomposition (`decompose_query`)** for multi-part and cross-document questions.
2. **Parallel Dense Vector Search + Okapi BM25 Lexical Search**, plus table- and visual-boosted queries (`TOP_K=8`), with per-document balancing on unfiltered multi-document queries.
3. **Reciprocal Rank Fusion (`k=60`) + Cross-Encoder Reranking (`BAAI/bge-reranker-base`, `CROSS_ENCODER_TOP_N=25`, `RERANK_TOP_K=8`)** with round-robin sub-query interleaving.
4. **`1200`-char source previews** and post-generation citation validation flagging unsupported page/table/passage references.

In addition, the **Compare** page (`/workspace/revision-comparison`) automatically saves completed comparisons per privacy mode in `compareHistoryStore.js` and surfaces them in `CompareHistoryDrawer.jsx`.

### Reproducible Evaluation

Create a reviewed JSONL file using `eval/evaluation_template.jsonl` as a starting point. Each line should include `query`, `reference_answer`, `expected_document`, and optionally `expected_anchor`. With the backend running, execute:

```bash
# Execute evaluation benchmark against the running API
npm run eval
# or directly:
npm run eval -- --output eval/evaluation-results.json
```

The runner reports token F1, normalized exact match, expected-source citation hit rate, and exact numeric/unit match. These are evaluation aids rather than a substitute for expert review. Keep the dataset and output with the project when reporting results; do not reuse draft benchmark percentages without reproducible evidence.
