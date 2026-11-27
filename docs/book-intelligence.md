# The Book of Intelligence

The expanded experience uses the user-confirmed composition targets: moonlit silver #C0C0C0 (60%), charcoal #2A2A2A (30%), and signal red #E10600 (10%). These are visual composition targets, not a guarantee of pixel percentages on every viewport.

## Implementation

The existing Next.js frontend, React Three Fiber book, GSAP introduction, and generated book artwork are retained. The introduction adds a platform, an orbiting intelligence core, context beams, and rising typography. The homepage now reads “KNOWLEDGE AWAKENS. INTELLIGENCE BEGINS.” Artwork remains illustrative, never document evidence. Asset provenance is in `Frontend/public/assets/book/README.md`.

A persistent book sidebar gives access to Overview, Document Library, RAG / Chat, Knowledge Map, Generate Questions, Privacy, Architecture, and Experience AI. On smaller screens it opens from the Book of intelligence button. The workspace uses CSS transforms and the existing book image rather than a second continuously running WebGL renderer. It includes pause, reduced-motion support, hidden-tab suspension, keyboard focus styles, and Escape to close.

Activity is based on real application receipts:

- Chat sends the original query to `/chat`. Source events illuminate the book; incoming content activates the core and produces an actual answer excerpt. Full answers, tables, diagrams, and citations stay in the existing readable chat. Animation never delays tokens. Missing completion, stream errors, and missing model connections show errors. SSE records are buffered across arbitrary transport chunks.
- Upload shows actual backend phases and percentages. A chapter is confirmed only on a `done` receipt. Library counts come from `/documents`; visual book thickness reflects that count. The removal animation follows a successful DELETE response.
- Knowledge Map uses the existing `/knowledge-graph` and `/map` data. Selecting a node focuses the 3D camera, highlights existing relationships, and selects its source chapter. The searchable 2D view supports keyboard navigation and identifies incoming/outgoing edges. Old graph data is cleared on privacy changes.
- Generate Questions uses `/quiz` with the chosen document and count. No placeholder cards are injected. Selecting “Ask this question with document evidence” carries the generated question and document into the real chat endpoint. The handoff is consumed once, including under React development-mode effect checks.
- Architecture renders actual `/system/architecture` configuration and explains retrieval-augmented generation without implying weight training.
- Privacy changes wait for a matching successful server response. Failure retains the previous mode. The shield requires server-reported local storage, blocked cloud inference, and blocked external search. `/mode` now reports these application controls explicitly. The interface does not claim host-level network isolation. Private inference still requires a running local Ollama model. Mode is server-wide, not per-user isolation.

An operation identifier prevents a late receipt from overwriting a newer interaction or reviving a failed operation. Leaving an in-progress view stops its response listener; an interrupted upload is not described as successfully cancelled on the server. Privacy switching is blocked during an active operation.

## Verification

- Production build, TypeScript, and lint passed.
- 29 frontend tests passed, including rejected/mismatched privacy receipts, stale operation events, policy evidence reset, SSE fragmentation, and existing palette/source checks.
- Seven focused Python privacy, knowledge graph, and citation tests passed with an isolated temporary data directory.
- Browser checks covered answer tables and sources, failed and confirmed privacy transitions, question-to-chat document scope, graph relationships, architecture, successful/failed upload responses, interrupted chat, reduced motion, and mobile overflow. Browser interaction fixtures are explicitly identified in `qa/book-intelligence/browser-check.json`; their document contents are not product data.
- A real backend was started on a temporary local port with isolated storage, cached embeddings, cloud credentials disabled, and model downloads disabled. Real upload/extraction/indexing, private-mode policy, deletion, and missing-model chat error were verified. See `qa/book-intelligence/live-backend-check.json`.
- Ollama was not running, so successful live model answer generation and live model-generated questions could not be verified. Their frontend workflows were checked with isolated responses; the actual missing-model error path was verified against the backend.

No site was published. Existing unrelated workspace changes were preserved.

Final production browser checks on 12 November 2026 also passed for mobile WebGL pause/skip/replay/Escape, reduced-motion static artwork, unavailable WebGL, missing page imagery, and a single generated-question handoff with its original document and empty prior history. No browser exceptions were recorded. Reproducible checks and results are in `qa/book-intelligence/final-browser-check.cjs` and `final-browser-check.json`.

Visual revision: at the user's request, the floating intelligence sphere and its orbital rings/connecting beams were removed from both the 3D introduction/homepage and the workspace book. The platform, opening pages, chapter navigation, and receipt-driven status remain. Build and lint passed; a production screenshot is stored as `qa/book-intelligence/12-book-without-orb.png`.
