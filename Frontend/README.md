# 🖥️ DocuMind AI — Unified Next.js 16 Frontend Architecture & UI Workspace

> **Modern, High-Performance Multimodal Technical Document Intelligence Interface**  
> Built natively on **Next.js 16 (App Router with Turbopack)**, **React 19**, **Three.js / React Three Fiber**, and **Tailwind CSS v4**.

---

## ⚡ Overview & Unified Next.js Architecture

The DocuMind AI frontend is a unified **Next.js 16 App Router** application combining high-conversion landing page delivery, server-side rendering, and a client-side technical engineering workspace within a single consolidated build system:

```
                            ┌───────────────────────────────────────────┐
                            │      DocuMind AI Frontend (Next.js 16)    │
                            └─────────────────────┬─────────────────────┘
                                                  │
                 ┌────────────────────────────────┴────────────────────────────────┐
                 ▼                                                                 ▼
┌─────────────────────────────────┐                             ┌─────────────────────────────────┐
│     Next.js Public Routes       │                             │    Persistent Operator Shell    │
├─────────────────────────────────┤                             ├─────────────────────────────────┤
│ • `/` — High-Speed Landing Page │                             │ • `/workspace` Workspace Shell  │
│ • `/[view]` — Smart URL Routing │                             │ • `Chat` (Streaming RAG & Cites)│
│ • `/privacy` & `/terms` Legal   │                             │ • `Library` (Public vs Private) │
│ • OpenGraph & Metadata Engine   │                             │ • `Compare` (Revision Drift)    │
│ • Lenis + GSAP Scroll Engine    │                             │ • `Map` (3D Force-Directed KG)  │
│ • 3D Document Hero Canvas       │                             │ • `Study` (Adaptive Flashcards) │
└─────────────────────────────────┘                             └─────────────────────────────────┘
```

1. **Public Marketing & Legal Routes** (`src/app/`):
   - Fast static generation and server-side optimization.
   - Smooth Lenis scrolling and GSAP ScrollTrigger timeline animations.
   - Interactive 3D document hero canvas powered by `@react-three/fiber`.

2. **Unified Operator Workspace Shell** (`src/app/workspace/`):
   - Client-side workspace shell housing the **Chat**, **Document Library**, **Revision Compare**, **3D Knowledge Map**, and **Study Mode** engines.
   - Each workspace tool has a named URL and page title. The shared layout preserves workspace providers during navigation.
   - `/workspace` opens `/workspace/overview`; old short routes and hash bookmarks redirect to the corresponding canonical page.

| Workspace page | Canonical URL |
| --- | --- |
| Overview | `/workspace/overview` |
| Chat & reasoning | `/workspace/chat` |
| Document library | `/workspace/documents` |
| Revision comparison | `/workspace/revision-comparison` |
| Knowledge map | `/workspace/knowledge-map` |
| Generate questions | `/workspace/question-generator` |
| Architecture | `/workspace/architecture` |

Public pages remain `/`, `/privacy`, and `/terms`. Homepage section anchors remain on `/`. The shared route registry is `src/utils/workspaceRoutes.js`.

---

## 🎨 Design System & Fluid Motion Aesthetics

- **Color Palette**: Apple-inspired industrial dark/light design system:
  - Deep Ink (`#0a0a0c`), Indigo Vault (`#121217`), Moonlit Silver (`#c0c0c0`), and Signal Red (`#e10600`) accent tokens.
  - High-contrast silver navigation glyphs with focused red active-rail destination indicators.
- **Accessibility & Motion Preferences**:
  - Full support for `prefers-reduced-motion: reduce`. Decorative background particles and looping animations are automatically suppressed when requested.
  - Interactive 3D WebGL maps use deferred mounting (`mapActivation.js`), only spinning up GPU contexts when explicitly activated by the user.
- **Micro-Interactions & Audio-Haptics**:
  - Web Audio synthesized haptic clicks on navigation, switching operational modes, and toggling privacy vaults.

---

## 📂 Directory Structure

```
Frontend/
├── package.json               # Scripts, React 19, Next.js 16, Three.js, Tailwind v4
├── next.config.mjs            # Next.js 16 configuration
├── postcss.config.mjs         # PostCSS configuration for Tailwind v4
├── tsconfig.json              # TypeScript configuration
├── .oxlintrc.json             # High-speed Oxlint rules (103 rules)
│
├── src/
│   ├── app/                   # Next.js 16 App Router
│   │   ├── layout.tsx         # Root layout with fonts & metadata
│   │   ├── page.tsx           # High-conversion production landing page
│   │   ├── [view]/page.tsx    # Dynamic workspace view routing & 307 redirects
│   │   ├── workspace/         # Persistent operator workspace shell
│   │   ├── privacy/page.tsx   # Privacy documentation
│   │   └── terms/page.tsx     # Terms of service
│   │
│   ├── components/
│   │   ├── landing/           # Landing page components & 3D hero scene
│   │   ├── Rail.jsx           # Left destination rail & mode indicator
│   │   ├── Inspector.jsx      # Slide-over page preview & citation inspector
│   │   ├── WorkspaceStatus.jsx# Live backend & model health telemetry
│   │   ├── WorkspaceEmptyState.jsx # Onboarding empty states
│   │   ├── CommandPalette.jsx # ⌘K keyboard command center
│   │   ├── ThemeSettings.jsx  # Engine & theme customization drawer
│   │   ├── PrivacyTransitionHUD.jsx # Cybersecurity air-gap vault HUD
│   │   ├── ConversationHistoryDrawer.jsx # Multi-session persistent drawer
│   │   ├── ConversationSummaryModal.jsx  # Executive AI conversation synthesis
│   │   ├── InteractiveNLPLab.jsx         # Live NLP tokenization & NER lab
│   │   ├── InteractiveRAGSimulator.jsx   # Live RAG execution pipeline simulator
│   │   └── InteractiveRevisionDiffPreview.jsx # Parameter drift comparator
│   │
│   ├── pages/                 # Unified Workspace Views
│   │   ├── Chat.jsx           # Multimodal streaming RAG chat
│   │   ├── Library.jsx        # Document library & file management
│   │   ├── Compare.jsx        # Revision drift & safety warning diffing
│   │   ├── KnowledgeMap.jsx   # 3D Force-Directed Graph & Semantic Atlas
│   │   └── StudyMode.jsx      # Flashcards & quiz generation
│   │
│   ├── context/
│   │   ├── ThemeContext.jsx   # Light/Dark & accent state
│   │   └── UIContext.jsx      # Document library, privacy mode, inspector state
│   │
│   └── utils/
│       ├── appHealth.js       # Backend health normalization & timeout guards
│       ├── workspaceStatus.js # Workspace ready/starting/unavailable state logic
│       ├── mapActivation.js   # Deferred WebGL activation guard
│       ├── motionPreferences.js # Motion reduction accessibility gates
│       ├── sourcePresentation.js# Page preview & citation URL formatting
│       ├── neuralLattice.js   # Deterministic 3D lattice generation
│       ├── chatSessionStore.js# Multi-session localStorage persistence
│       └── audioHaptics.js    # Web Audio micro-interaction sound telemetry
│
└── test/                      # Automated Frontend Test Suite (25 unit tests)
    ├── appHealth.test.mjs
    ├── workspaceStatus.test.mjs
    ├── mapActivation.test.mjs
    ├── motionPreferences.test.mjs
    ├── paletteContract.test.mjs
    ├── railPresentation.test.mjs
    ├── readEventStream.test.mjs
    ├── visualGeometry.test.mjs
    └── workspaceUi.test.mjs
```

---

## 🛠️ Development & Build Commands

All commands can be executed from the `Frontend/` directory:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the **Next.js 16** development server at `http://localhost:3000`. |
| `npm run build` | Builds the optimized production **Next.js** bundle with Turbopack. |
| `npm start` | Runs the production **Next.js** server at `http://localhost:3000`. |
| `npm run lint` | Runs **Oxlint** across all 66 files (instant verification, 0 warnings). |
| `npm run typecheck` | Validates TypeScript types (`tsc --noEmit`, 0 errors). |
| `npm test` | Runs the automated test suite via Node.js native test runner (25 tests). |

---

## 🧪 Automated Testing Suite

The frontend includes **25 automated unit tests** executing under Node's native test runner (`node --test test/*.test.mjs`), ensuring strict reliability across core interfaces:

1. **`appHealth.test.mjs`**: Validates backend health signals (`ready`, `starting`, `unavailable`), handles malformed payloads gracefully, and confirms air-gapped local model fallbacks.
2. **`workspaceStatus.test.mjs`**: Tests workspace state derivations across private and normal modes.
3. **`mapActivation.test.mjs`**: Ensures 3D WebGL contexts are never mounted without explicit operator activation, saving GPU resources.
4. **`motionPreferences.test.mjs`**: Verifies decorative backgrounds and particles are completely disabled under reduced motion requests.
5. **`paletteContract.test.mjs`**: Enforces strict dark/light palette contracts, silver navigation glyphs, and signal-red active indicators.
6. **`railPresentation.test.mjs`**: Guarantees high-contrast silver styling for inactive rails and distinct Signal Red indicators for active views.
7. **`readEventStream.test.mjs`**: Validates resilient SSE stream chunking, UTF-8 boundary reassembly, heartbeat filtering, and error handling.
8. **`visualGeometry.test.mjs`**: Proves mathematical determinism and seed consistency in 3D neural lattice generation.
9. **`workspaceUi.test.mjs`**: Validates workspace view transitions, dynamic routing redirects, and citation preview logic.

```bash
# Run tests
npm test
```
Result: **25 passed, 0 failed, 0 errors**.
