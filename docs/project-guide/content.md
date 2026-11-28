# The project at a glance
DocuMind AI is a self-hosted engineering document intelligence project. It helps users turn manuals, specifications, tables, drawings and related files into searchable context, source-linked conversations, revision comparisons and study material.

**The core idea:** bring a question to your documents, retrieve relevant evidence, generate an answer, and inspect the underlying source. Indexing a document adds searchable content; it does not retrain the language model.

The public website introduces the experience. The workspace contains seven connected tools. A separate Python service performs document processing, retrieval and model calls. Features depend on that service, the indexed collection and configured models; the frontend remains explorable when the backend is offline.

## Inside this guide
| Page | Chapter |
| --- | --- |
| 03 | Public website, routes and visual identity |
| 04 | Horizontal AI journey map infographic |
| 05 | Workspace, library and shared controls |
| 06 | Conversations, citations and history |
| 07 | Revision comparison and study questions |
| 08 | Knowledge atlas and spatial exploration |
| 09 | Architecture and retrieval pipeline |
| 10 | Supported files and extraction boundaries |
| 11 | Privacy, collections and storage |
| 12 | Local installation and first run |
| 13 | Configuration reference |
| 14 | Backend API reference |
| 15 | Codebase and verification |
| 16 | Troubleshooting and operating limits |
| 17 | Source index and glossary |

**Edition:** 28 November 2026. Based on the current repository implementation. This is a project and user guide, not a promise of production certification, answer accuracy or availability.
<!-- page -->
# Public website and identity
## Beyond the pages
The main website at `/` presents DocuMind through a cinematic book introduction, an interactive horizontal AI journey map, and sequential explanatory sections connected one by one. The book materializes, opens, reveals its pages and transitions into the homepage. The introduction offers skip, pause, replay and optional sound. Reduced-motion and unavailable-WebGL paths use static artwork.

The homepage includes a project overview, evidence-oriented examples, architecture and workflow explanations, questions and a workspace entry point. Demonstration answers are illustrative; they are not live results from the user's documents. Privacy information and terms are separate public pages.

## Navigation map
| Address | Purpose |
| --- | --- |
| / | Main website and cinematic introduction |
| /#overview | Public overview and project guide |
| /workspace/overview | Workspace overview and project guide |
| /workspace/chat | Conversation and evidence |
| /workspace/documents | Document collection |
| /workspace/revision-comparison | Revision comparison |
| /workspace/knowledge-map | Knowledge atlas |
| /workspace/question-generator | Question generation |
| /workspace/architecture | Pipeline and reported configuration |
| /privacy and /terms | Project data-handling and usage notes |

The logo opens the main website. `/workspace` opens Overview; old hash bookmarks and short routes redirect to the named pages above.

## A consistent visual language
Moonlit Silver `#C0C0C0` is the primary surface, Charcoal Grey `#2A2A2A` provides structure and contrast, and Signal Red `#E10600` highlights actions and selected states. The intended composition is approximately 60%, 30% and 10%; individual screens vary with content and theme.

The **Connected Page** logo combines a D, an open book and a red forward bookmark. Motion emphasizes transitions and real activity: scanning accents, progressive entrances, hover feedback and connection paths. A workspace pause control persists the user's preference. Operating-system reduced motion also suppresses decorative effects.
<!-- page -->
# Horizontal AI journey map
## Transforming documents into intelligence
DocuMind AI connects every phase of document intelligence along one continuous left-to-right pipeline, linking each public guide section and workspace tool in sequence.

<!-- image: docs/documind-ai-journey-map.png -->

## Six connected intelligence stations
| Stage | Station | Connected capability |
| --- | --- | --- |
| 01 | Document Upload | Ingests PDFs, Office specs and drawings with privacy-mode policy checks |
| 02 | Content Extraction | Preserves layout structure, Markdown tables, captions and page anchors |
| 03 | AI Processing | Central hybrid retrieval and neural reasoning over grounded chunks |
| 04 | Knowledge Understanding | Builds semantic entity graphs and detects revision parameter deltas |
| 05 | Intelligent Interaction | Streams conversational answers with clickable source-page citations |
| 06 | Smart Insights | Produces verified summaries, executive briefings and study decks |

On the cinematic website, an interactive horizontal map and sticky section-connector rail track your reading position from station **01** through **06** one by one, letting you jump directly between connected stages.
<!-- page -->
# The workspace and library
## Overview
The dashboard provides six tool shortcuts, a source collection summary, document/page/chunk totals, connection status and this guide. Counts come from the document service. Unavailable values are shown as unknown rather than invented activity. Start a conversation or open the library from the main actions.

## Document library
Upload an authorized source through the file picker or supported drag-and-drop area. The interface reports ingestion progress and waits for the backend's indexing completion event before claiming success. Search and file-type filters help locate documents. Open document information, review available past questions, change a document's collection policy, or delete a document using its controls.

A file's presence is not proof that every page, image or table was interpreted correctly. Check the extracted information and original source, especially after an interrupted upload or a complex scanned document.

## Shared controls
| Control | What it does |
| --- | --- |
| Navigation rail / mobile bar | Opens each of the seven workspace sections |
| Connection status and refresh | Reports backend readiness and refreshes the check |
| Command palette | Finds destinations and actions; also available with Command/Ctrl + K |
| Appearance and engine | Offers appearance preferences and backend-related information |
| Motion pause | Stops decorative workspace animation; persists locally |
| Book button | Opens the optional Book of Intelligence drawer |
| Privacy control | Requests a backend-confirmed switch between collections |

The book drawer presents chapter navigation and activity associated with real operations, including upload, question generation, retrieved sources and graph selection. It opens on demand so the working tools keep their space. Escape closes it and returns focus to its launcher.

## Architecture section
Select Extract, Index, Retrieve or Generate to understand the pipeline. The configuration panel reads the running backend's reported storage, embedding and privacy settings. Optional RAG and language-processing demonstrations explain the mechanics. Their educational displays should not be confused with a completed ingestion or a guaranteed answer from the current collection.
<!-- page -->
# Conversations and evidence
## A source-first workflow
1. Add a document in Library or attach it from Chat. Wait for confirmed indexing.
2. Choose a specific source, or use All Indexed Documents for the current collection.
3. Ask a focused question. Include a component, requirement, table or operating condition when useful.
4. Read the streamed answer and inspect the accompanying evidence references.
5. Follow up with a more precise question, or open a new conversation when changing tasks.

**Example prompt:** "In the pump manual, identify the operating-pressure limit and the conditions attached to it. Point me to the supporting page." This is a prompt example, not a claim about an uploaded manual.

## Grounding and technical mode
The client sends the question, conversation history, selected document and technical-mode preference. The backend retrieves context and streams source and content events. Technical mode requests tighter treatment of numerical values, units and supporting references; it does not make an answer automatically correct.

Document citations with valid page numbers can expose page previews. Sources without a valid document page, such as external references, should not be treated as PDF page citations. Source inspection provides the evidence returned by the service, not an independent certification of the answer.

## History and summarization
Conversation controls support creating, reopening, renaming and deleting sessions. The browser keeps workspace conversation history in local storage. Backend routes also support document-centric conversation persistence. Conversation summaries are generated from available history and depend on the configured model.

A generated study question can open Chat with its exact source document and a fresh conversation history. This avoids accidentally mixing the new study question with an unrelated previous discussion.

## Reading failure states
An upload is complete only after an indexing receipt. An answer is complete only after its completion event. If a stream is interrupted, the interface reports the interruption; retry only after checking connectivity and model readiness. The connection indicator distinguishes a reachable retrieval service from model availability.

Normal mode may use configured external search or cloud inference. Private mode changes the routing policy described on page 10. Always distinguish the uploaded document's evidence from any external information included in a response.
<!-- page -->
# Compare revisions. Build understanding.
## Revision comparison
Select two different indexed documents: the baseline revision and the target revision. Start comparison and review the returned summary and structured changes. The interface blocks a comparison of the same selected document against itself.

Changes can be categorized as values, warnings, tables or labels, with severity information and source-page references when available. Filters narrow the results. Source inspection lets the user compare the cited old and new detail rather than relying only on the summary.

**Suggested workflow**
1. Upload both revisions with distinguishable filenames.
2. Confirm that indexing has completed for both.
3. Select older and newer documents in the intended order.
4. Review critical items and then each relevant category.
5. Verify changed values, units and operating conditions in the originals.

Comparison is automated assistance. Page alignment, extraction quality and model behavior can affect the result. It is not a replacement for a formal engineering change review or a guarantee that all changes were found.

## Generate questions
Choose an indexed document and request 3, 5 or 10 questions. The backend returns a flashcard deck with front and back text. Empty or malformed responses are reported as failures instead of displayed as a valid deck.

Flip a card to inspect its answer, then use the study controls to mark progress. Cards can be reviewed by pointer interaction and available buttons. The "Ask this question with document evidence" action transfers the question into document-grounded Chat.

## A practical study loop
| Stage | User action | Result |
| --- | --- | --- |
| Select | Pick the document and question count | A focused generation request |
| Recall | Read the front before revealing the back | Active rather than passive review |
| Investigate | Open a question in Chat | Source-specific explanation and evidence |
| Verify | Inspect the cited document detail | A stronger understanding of the original |

Generated study material can contain omissions or errors. Treat it as a way to revisit source material, not a validated examination or a permanent learner profile. Study completion effects respect the workspace's motion preference.
<!-- page -->
# The knowledge atlas
The Knowledge Map presents document entities and their explicit relationships as an engineering atlas. It helps answer: "What is connected to this component, which document supplied the detail, and where should I look next?"

## Four ways to explore
| View | Best use |
| --- | --- |
| Connection atlas | Read labeled entity cards and follow directed connection paths |
| 3D space | Rotate and zoom around the same entity graph after explicit activation |
| Embedding atlas | Explore document chunks positioned by semantic similarity |
| Entity index | Browse a keyboard-friendly list and open the same source details |

Search across entity labels, source filenames and descriptions. Type filters distinguish components, specifications, warnings, figures, procedures and additional types returned by the service. Zoom changes the diagram scale; reset restores its default view. On smaller screens, the diagram scrolls within its own field without widening the page.

## Follow a thread
Select an entity to open its source file panel. The panel shows the returned description, document and page, followed by labeled incoming and outgoing relationships. Selecting a relationship opens the neighboring entity. The exploration trail lets you return to earlier selections; clearing it does not delete graph data.

Only backend-returned relationships draw connection paths. Filtering removes links whose endpoints are outside the current view. If a selected entity is hidden by filters, the source panel offers a way to show it again. Refresh and collection changes clear previous selection and trail.

## Connection is not the same as similarity
The entity graph encodes extracted relationships. The embedding view reduces document vectors into three dimensions using PCA and groups them with K-means. Nearby points suggest semantic similarity; they do not establish a verified factual relationship, causation or a complete map of the document.

Selected paths animate, and the field uses subtle scanning effects. Pause and reduced-motion preferences suppress decorative motion. WebGL starts only when the user activates the spatial view. Empty and offline states offer a source or connection action instead of invented example entities.
<!-- page -->
# How the system works
## From a file to an answer
| Step | Processing | Main implementation |
| --- | --- | --- |
| 01. Receive | Validate supported format and upload size; associate collection policy | backend/api.py |
| 02. Extract | Read text, tables and available visual or Office structure | backend/ingestion/ |
| 03. Index | Split content, retain metadata, create embeddings and store chunks | processor.py; database.py |
| 04. Retrieve | Search for relevant content using the question and scope | retrieval/hybrid.py |
| 05. Generate | Build the prompt and invoke the configured model | backend/llm.py |
| 06. Inspect | Stream the answer and source events into the workspace | Chat.jsx; Inspector.jsx |

## Retrieval-augmented generation
Dense similarity retrieves semantically related content. Lexical ranking helps with exact terms, part names and identifiers. Query strategy can include table and visual candidates. The retriever fuses ranked candidates, removes duplicates, applies metadata and collection checks, and can use a cross-encoder to rerank the leading results.

Whole-document summaries use a distinct strategy that samples representative content across the selected document rather than only retrieving a few similar passages. Retrieval still has a context budget: an answer may omit material that was not selected.

## Technology layers
The frontend uses Next.js App Router and React, with Tailwind/CSS for presentation, Framer Motion and GSAP for motion, and Three.js/React Three Fiber for spatial views. The backend uses FastAPI, LangChain-related integrations, SentenceTransformers, document-processing libraries and configurable vector stores.

The default embedding identifier in configuration is `sentence-transformers/all-MiniLM-L6-v2`. Local answer generation uses Ollama with a configurable primary model. Normal-mode cloud fallbacks require the corresponding provider settings. The configuration screen reports the active service rather than assuming that the configured preference connected successfully.

## Important distinction
The animation illustrates processing and navigation. It is not the processing engine. Uploading, indexing and retrieving do not update the model's trained weights. A successful visual transition is not evidence that a backend operation succeeded; the interface relies on service responses and completion events.
<!-- page -->
# Files, extraction and provenance
## Supported inputs
| Format | What the implementation processes |
| --- | --- |
| PDF | Page-aware text, tables, page images and available figure analysis |
| DOCX | Paragraphs and tables with document location metadata |
| XLSX | Worksheets and cell/table content, including formula text where present |
| PPTX | Slide text and tables with slide references |
| MD and TXT | Text split into searchable chunks |
| CSV | Tabular text content through the text-processing path |
| JPG, JPEG, PNG, WEBP | Image processing and configured vision analysis |

The upload endpoint enforces an extension allowlist and a configurable size ceiling. `MAX_UPLOAD_MB` defaults to 50. Uploading under that limit does not guarantee successful extraction from a damaged, encrypted or unusually complex file.

## What travels with a chunk
Content can carry document name or identifier, source path, page or source anchor, chunk type, section and related metadata. The exact fields depend on the file and extraction path. Retaining this provenance enables citations, filtered retrieval, document information and comparison references.

PDF text and table content are handled differently from figures and image descriptions. Diagram interpretation depends on enabled flags and the available vision model. Scanned-PDF OCR also requires a working Tesseract executable; the Python package alone is not the OCR engine.

## Current extraction boundaries
Office embedded images, charts, comments, speaker notes, headers and footers, and advanced spreadsheet formatting are not currently extracted as complete first-class content. XLSX formulas may be indexed as formulas; cached calculated results are not guaranteed. Merged cells, unusual layouts, poor scans and mathematical notation need source-level checks.

The graph is derived from extracted content, so missing or incorrect extraction can propagate to its entities and relationships. A sparse graph does not prove that the original document contains few connections.

## Good source preparation
Use clear filenames that distinguish revisions. Prefer readable originals over compressed screenshots. Check important pages immediately after indexing. Keep the authoritative source available and re-index when its content changes. A new upload with the same filename can affect stored material; use intentional naming when retaining multiple revisions.
<!-- page -->
# Privacy, collections and storage
## Two application policies
| Area | Normal mode | Private mode |
| --- | --- | --- |
| Visible collection | Files labeled normal | Files labeled private |
| Model routing | Local inference and configured cloud fallbacks | Local Ollama routing |
| External search | May be available | Disabled by policy |
| Model downloads | May be available | Disabled by policy |
| Vector operations | Configured active provider with local storage support | Local ChromaDB |
| Host network isolation | Not provided | Not provided |

The service reports privacy scope as **server-wide**. This is a shared application setting, not a separate authenticated vault for each browser user. Request-scoped handling helps carry the policy through operations, but does not turn the deployment into a multi-tenant access-control system.

The interface waits for a successful backend receipt before presenting a completed mode switch. Private routing can be configured while the local model is unavailable; generation then needs Ollama restored. A policy label is not a guarantee that a model is ready.

## Where information lives
Uploaded originals and generated page/figure assets live under `DATA_DIR`. Local ChromaDB is stored beneath that directory. A file-privacy manifest records collection labels. Document-centric conversation data is kept in a local JSON store. Browser conversation history, active-session state and appearance/motion preferences are stored separately in local storage.

Normal-mode vector storage can use Supabase pgvector, direct PostgreSQL/pgvector or local ChromaDB, depending on configuration and connection success. Private mode routes vector access locally. Moving a document between policies requires the backend's migration/deletion logic; a label change is not evidence that historical provider backups or logs were erased.

## Operating responsibly
Back up the document directory, local metadata and any configured external database together. Browser history requires separate handling. Deleting a file or clearing a chat should not be interpreted as deleting all copies across backups and providers. Choose deployment access controls and retention policies appropriate to the documents being processed.
<!-- page -->
# Install and run locally
## Requirements
Use Python 3.10 or newer with a virtual environment, npm and Node.js compatible with the installed Next.js package. This checkout's Next.js engine requires **Node.js 20.9.0 or newer**. The older README's Node 18 guidance is not sufficient for this installed frontend.

For local inference, install and run Ollama. Prepare the configured text and vision models while network downloads are permitted. OCR needs Tesseract on PATH. Optional database providers need their own service, schema and credentials.

## 1. Backend - from the repository root
```
python3 -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
```
On Windows, activate with `venv\Scripts\activate` instead. Create a root `.env` file for configuration; a simple local choice is:
```
VECTOR_STORE_BACKEND=chroma
USE_ONLY_OLLAMA=true
DEFAULT_MODE=normal
```
Start Ollama in its own terminal if it is not already running, then prepare models:
```
ollama serve
# In another terminal:
ollama pull llama3.2:latest
ollama pull moondream:latest
```
Start the API from the activated project environment:
```
python -m uvicorn api:app --reload --host 127.0.0.1 --port 8000
```
## 2. Frontend - in a separate terminal
```
cd Frontend
npm ci
npm run dev
```
Open `http://localhost:3000`. Backend documentation is at `http://localhost:8000/docs`. If the API is elsewhere, set `NEXT_PUBLIC_API_BASE_URL` in the frontend environment before starting or building. The current local design preview uses port 3100; this is not the default package-script port.
<!-- page -->
# Configuration reference
These are implementation defaults or configuration keys, not a record of any secret values in a deployed environment. Keep private provider credentials on the backend. The frontend API base is a public build-time setting.

| Setting | Default / meaning |
| --- | --- |
| DATA_DIR | ./data; originals, metadata and generated assets |
| MAX_UPLOAD_MB | 50; upload ceiling |
| CHUNK_SIZE / CHUNK_OVERLAP | 500 / 50; text splitting controls |
| TOP_K / RERANK_TOP_K | 5 / 5; retrieval and final selection counts |
| EMBEDDING_MODEL | sentence-transformers/all-MiniLM-L6-v2 |
| LLM_PRIMARY | llama3.2:latest; local text model identifier |
| VISION_MODEL | moondream:latest; vision model identifier |
| VECTOR_STORE_BACKEND | supabase preference; can select pgvector or chroma |
| USE_ONLY_OLLAMA | false; true disables normal-mode cloud inference fallback |
| DEFAULT_MODE | normal; initial collection policy |
| ENABLE_CROSS_ENCODER | true; reranking when the model is available |
| CROSS_ENCODER_MODEL | BAAI/bge-reranker-base |
| CROSS_ENCODER_TOP_N | 20; candidate reranking budget |
| NEXT_PUBLIC_API_BASE_URL | Frontend override; otherwise localhost:8000 |

## Optional capabilities
`ENABLE_VISUAL_RETRIEVAL`, `ENABLE_TABLE_RETRIEVAL` and `ENABLE_DIAGRAM_ANALYSIS` control document and retrieval paths. `PAGE_IMAGE_DPI` and `MAX_IMAGE_DIMENSION` affect generated visual assets. `CORS_ORIGINS` configures allowed deployment origins; local development origins are handled separately by the service.

Cloud inference uses configured `GROQ_API_KEY` and/or `OPENROUTER_API_KEY` paths. Provider model identifiers are configurable; credentials and model availability must be checked for the deployment. Merely specifying a fallback name does not guarantee that it can be called.

Supabase requires its URL and backend key. Direct pgvector requires the PostgreSQL connection settings and the repository's database setup. The database manager can fall back to local ChromaDB; inspect `/system/architecture` to distinguish **configured** from **active** storage.

## Production build
Run `npm run build` and `npm run start` inside Frontend for a production frontend. Operate the FastAPI process separately. The project guide is a static public asset and remains readable without the AI backend.
<!-- page -->
# Backend API map
The FastAPI service exposes the following main surfaces. Request/response schemas and interactive details are available in the running service at `/docs`. All paths below are API paths, not frontend routes.

| Method and path | Purpose |
| --- | --- |
| GET /health | Backend initialization and local-model availability |
| POST /upload | Multipart upload; progress/done/error event stream |
| GET /documents | List documents; accepts collection mode |
| GET /documents/{name}/info | Extracted metadata and document information |
| DELETE /documents/{name} | Delete a document through the backend |
| POST /documents/{name}/privacy | Change a document's collection policy |
| GET /files/{name} | Read an allowed original file |
| GET /documents/{name}/pages/{page_number} | Return a source-page image |
| GET or POST /documents/{name}/conversations | Read or save document conversation data |
| POST /chat | Grounded conversation; streamed sources/content/end |
| GET /search | Search document content |
| POST /compare | Compare doc_a and doc_b |
| POST /quiz | Generate a requested document study deck |
| GET /knowledge-graph | Extracted entities and explicit edges |
| GET /map | Embedding coordinates and clusters |
| GET or POST /mode | Read or request the collection/routing policy |
| POST /nlp/analyze | NLP analysis for the supplied text |
| GET /system/architecture | Report the active pipeline configuration |
| POST /clear | Destructive database-clearing operation; use intentionally |

## Representative requests
```
POST /chat
{"query":"Explain the startup procedure", "history":[],
 "document":"Pump_manual.pdf", "technical_mode":true}

POST /quiz
{"document":"Pump_manual.pdf", "count":5, "kind":"flashcards"}
```
SSE events carry upload progress or streamed answers. The reader reassembles split transport messages and requires explicit completion. Source metadata identifies evidence; inspect it before relying on the answer.
<!-- page -->
# Codebase and verification
## Where to work
| Location | Responsibility |
| --- | --- |
| Frontend/src/app/ | Public routes, metadata and workspace entry |
| Frontend/src/App.jsx | Workspace view routing and shared shell |
| Frontend/src/pages/ | Overview, Chat, Library, Compare, Map, Study, Architecture |
| Frontend/src/components/knowledge/ | 2D connection-atlas presentation |
| Frontend/src/components/cinematic/ | Book introduction, story and optional drawer |
| Frontend/src/context/ | UI state, privacy, theme, motion and scrolling |
| Frontend/src/utils/ and test/ | Streaming, sessions, health helpers and tests |
| backend/api.py and models.py | Service endpoints and request models |
| backend/ingestion/ | PDF, Office, image and text processing |
| backend/retrieval/ | Candidate retrieval, fusion and reranking |
| backend/database.py and vectorstore/ | Vector storage and provider routing |
| backend/llm.py and vision.py | Text/vision model integration |
| backend/knowledge_graph.py | Entity and relationship extraction |
| tests/ and eval/ | Backend checks and retrieval evaluation material |

## Developer checks
```
# From Frontend:
npm run lint
npm run typecheck
npm test
npm run build

# From the repository root, in the Python environment:
python -m pytest tests
python eval/evaluate_rag.py eval/golden_engineering_benchmark.jsonl
```
Backend checks and evaluation can require test dependencies, indexed data, models or provider services. Run them in your configured environment.

Recorded redesign verification includes 29 passing frontend tests and 13 successful knowledge-atlas browser checks without uncaught exceptions. Other browser checks cover navigation, streaming fixtures, mobile layout and motion controls.

Fixture tests do not establish live model accuracy, extraction quality, production capacity or storage durability. Keep samples out of the product and record live-service evidence separately.
<!-- page -->
# Troubleshooting and limits
| Symptom | Check and next step |
| --- | --- |
| Backend offline | Start the API on the expected host/port; inspect /health and the frontend API base |
| Backend starting | Read startup logs; embeddings, storage or model initialization may still be pending |
| Model unavailable | Confirm Ollama is running and the configured model is installed; check provider setup in normal mode |
| Upload never completes | Look for an error event, file limit, unsupported format, extraction problem or broken connection |
| Missing scanned text | Confirm Tesseract is installed and check the source scan quality |
| Empty library after switching mode | The selected collection may have no files; verify labels and the backend's confirmed mode |
| Empty graph | Confirm documents are indexed and the graph endpoint succeeds; inspect extraction quality |
| No atlas search matches | Clear the search and type filters; a selected entity may be hidden by the current view |
| Wrong or incomplete answer | Narrow document scope, inspect citations and rephrase; check retrieval and source quality |
| Lost browser history | Check the browser/profile and local-storage retention; it is separate from backend files |

## What the project does not guarantee
The implementation does not guarantee error-free generated answers, exhaustive revision detection or complete entity extraction. Embedding proximity is not proof of a relationship. Private mode is not an operating-system air gap. This project does not provide a complete authenticated multi-tenant product, billing system or managed service-level agreement.

No universal speed, accuracy, recall or concurrency figure is claimed in this guide. Those require a defined dataset, hardware and repeatable evaluation. Accessibility checks here are targeted, not certification of every possible state.

## Sensible next development steps
These are possible improvements, **not currently promised features**: broader extraction coverage, evaluation on representative manuals, clearer live-model diagnostics, large-graph performance testing, deployment authentication, and deployment-specific retention/backup controls. Prioritize them against actual usage and measured failure cases.

For a demonstration, prepare a small approved source set, verify indexing, rehearse a sourced question, compare two known revisions and inspect a graph connection. Keep a clear distinction between illustrative frontend examples and live backend results.
<!-- page -->
# Source index and glossary
This guide was written from the repository implementation, not from the appearance of the interface alone. Source paths are relative to the project root and provide the starting points for verifying or updating the corresponding chapter.

| Guide topic | Primary source files |
| --- | --- |
| Public website and routes | Frontend/src/components/landing/LandingPage.tsx; Frontend/src/app/ |
| Identity and shared navigation | DocuMindLogo.jsx; Rail.jsx; styles/brand.css |
| Workspace tools | Frontend/src/pages/; components/Inspector.jsx |
| Atlas and graph behavior | pages/KnowledgeMap.jsx; components/knowledge/ConnectionAtlas.jsx |
| Ingestion and format support | backend/api.py; backend/ingestion/processor.py; office_processor.py; pdf_processor.py |
| Retrieval and model routing | backend/retrieval/hybrid.py; reranker.py; backend/llm.py; backend/vision.py |
| Storage and privacy | backend/database.py; config.py; privacy_manager.py; conversation_manager.py |
| Browser persistence and streams | Frontend/src/utils/chatSessionStore.js; readEventStream.js |
| Configuration and installation | requirements.txt; Frontend/package.json; backend/config.py |
| Recorded verification | docs/qa/workspace-redesign/; docs/qa/knowledge-atlas/ |

Frontend paths in the table that begin with pages/, components/ or styles/ are under `Frontend/src/`. Ingestion filenames are under `backend/ingestion/`; reranker.py is under `backend/retrieval/`. Defaults can change; consult active configuration and the source when updating a deployment.

## Terms used in this guide
**RAG:** retrieval-augmented generation; the model receives selected source context before producing an answer.

**Chunk / embedding:** a searchable portion of content and its numerical representation for similarity retrieval.

**Provenance:** metadata identifying where evidence came from, such as a document and page or slide.

**Reranking:** a second pass that reorders candidate evidence for relevance to the question.

**Entity / edge:** a named item extracted from content and an explicit relationship connecting items.

**SSE:** Server-Sent Events, used here to deliver incremental upload or answer events over an HTTP response.

**Maintenance note:** regenerate the PDF when features, routes, configuration or operating assumptions change. The published download is a versioned snapshot of the project as described in this edition.
