# DocuMind Operator Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make DocuMind’s frontend feel like a focused, accessible engineering workspace with trustworthy status feedback and performance-aware motion.

**Architecture:** Add a small tested health-state utility and surface it through the existing UI context. Build reusable status and motion-safe components around the current application shell, then refine navigation, chat, source cards, library feedback, and 3D activation without changing backend API contracts.

**Tech Stack:** React 19, Vite 8, Tailwind CSS v4, Framer Motion, Lucide, Node’s built-in test runner.

**Spec:** `docs/superpowers/specs/2026-11-05-frontend-operator-workspace-design.md`

## Global Constraints

- Preserve the existing hash view IDs and FastAPI endpoint contracts.
- Add no runtime dependency and make no backend changes.
- Respect `prefers-reduced-motion` and provide visible `:focus-visible` states.
- Keep health/status feedback non-blocking; an unavailable backend must not break navigation.
- Use the current workspace, as explicitly requested by the user, rather than create a separate checkout.

## Review Focus

- Health endpoint timeout or malformed payload must render a neutral unavailable state; covered by Task 1 tests.
- A ready API must require both `status: "ok"` and `rag_initialized: true`; covered by Task 1 tests.
- Mobile navigation labels must remain compact without losing button names; covered by production build and manual DOM review in Task 3.
- Reduced-motion users must not receive looping atmospheric animation; covered by the CSS media rule and production build in Task 3.
- Non-document sources must not imply a page preview is available; covered by source-card rendering changes and lint/build validation in Task 4.

---

### Task 1: Health-state utility and regression tests

**Files:**
- Create: `Frontend/src/utils/appHealth.js`
- Create: `Frontend/test/appHealth.test.mjs`
- Modify: `Frontend/package.json`

**Interfaces:**
- Produces: `deriveHealthState(payload)`, `readAppHealth(fetchImpl, apiBase)`, and `APP_HEALTH_TIMEOUT_MS` for Task 2.

- [x] **Step 1: Write the failing Node tests**

Cover a fully ready payload, a degraded payload, non-OK responses, and fetch rejection. Expect a stable object with `tone`, `label`, and `detail`.

- [x] **Step 2: Run the focused test to verify it fails**

Run: `node --test test/appHealth.test.mjs` from `Frontend/`.
Expected: failure because `appHealth.js` does not exist.

- [x] **Step 3: Implement the minimal health utility and `npm test` script**

Use a timeout-backed request and normalize every error case to the neutral unavailable state. Do not throw from the utility.

- [x] **Step 4: Run focused and full frontend tests**

Run: `npm test` from `Frontend/`.
Expected: all health-state tests pass.

### Task 2: Non-blocking workspace status

**Files:**
- Create: `Frontend/src/components/WorkspaceStatus.jsx`
- Modify: `Frontend/src/context/UIContext.jsx`
- Modify: `Frontend/src/App.jsx`

**Interfaces:**
- Consumes: Task 1’s `readAppHealth(fetchImpl, apiBase)`.
- Produces: `appHealth` and `refreshAppHealth` from `useUI()`, plus the `WorkspaceStatus` presentation component.

- [x] **Step 1: Extend the failing health test with the exact ready/degraded payload semantics used by the context**

Expected ready payload: `{ status: "ok", rag_initialized: true, ollama_available: true }`; degraded payload must not be labelled ready.

- [x] **Step 2: Run the focused test to verify the new assertion fails**

Run: `npm test` from `Frontend/`.
Expected: failure until the utility’s exact state contract is complete.

- [x] **Step 3: Implement health refresh in `UIContext` and the status strip**

Fetch in parallel with the existing bootstrap requests; status refresh failures are retained as local state and never bubble into route rendering. Present current privacy mode, document count, and concise API status using semantic text and an accessible refresh button.

- [x] **Step 4: Run frontend tests and lint**

Run: `npm test && npm run lint` from `Frontend/`.
Expected: health tests pass and no new lint errors.

### Task 3: Accessible, motion-safe application shell and navigation

**Files:**
- Create: `Frontend/src/components/MotionSafeLayer.jsx`
- Modify: `Frontend/src/App.jsx`
- Modify: `Frontend/src/components/Rail.jsx`
- Modify: `Frontend/src/index.css`

**Interfaces:**
- Consumes: `WorkspaceStatus` from Task 2.
- Produces: a shell that defers atmospheric effects and a labelled compact mobile rail.

- [x] **Step 1: Add a failing utility assertion for the unavailable health label used by the status strip**

Assert an unreachable backend produces `"Workspace unavailable"`, protecting the offline copy introduced in Task 2.

- [x] **Step 2: Run the focused test to verify it fails**

Run: `npm test` from `Frontend/`.
Expected: failure until the prescribed unavailable label is implemented.

- [x] **Step 3: Implement motion-safe shell, rail labels, focus styles, and reduced-motion CSS**

Lazy-load decorative effects after the shell has rendered. Keep all route content and existing hash navigation intact. Give rail buttons names/tooltips and visible mobile labels; use transform/opacity-only view transitions.

- [x] **Step 4: Run frontend tests, lint, and production build**

Run: `npm test && npm run lint && npm run build` from `Frontend/`.
Expected: commands exit 0; note pre-existing lint warnings separately if retained.

### Task 4: Chat and Library workflow refinement

**Files:**
- Create: `Frontend/src/components/WorkspaceEmptyState.jsx`
- Modify: `Frontend/src/pages/Chat.jsx`
- Modify: `Frontend/src/pages/Library.jsx`
- Modify: `Frontend/src/index.css`

**Interfaces:**
- Consumes: `WorkspaceStatus` context state and existing upload/document callbacks.
- Produces: a reusable operator-oriented empty state and clearer citation/processing presentation.

- [x] **Step 1: Add a failing unit assertion for the source-type classifier**

Extend `appHealth.test.mjs` or create `workspaceUi.test.mjs` to assert page-preview eligibility is true only for document sources with a positive page number.

- [x] **Step 2: Run the focused test to verify it fails**

Run: `node --test test/workspaceUi.test.mjs` from `Frontend/`.
Expected: failure because the classifier utility does not exist.

- [x] **Step 3: Implement source classification and workflow visual refinements**

Introduce a small pure utility, a shared empty state, concise attachment guidance, document source-count/preview cues, and consistent library zero/error/processing treatments. Reuse the existing hidden file input and `/upload` flow.

- [x] **Step 4: Run frontend tests, lint, and production build**

Run: `npm test && npm run lint && npm run build` from `Frontend/`.
Expected: commands exit 0.

### Task 5: Stable 3D activation and visual-performance pass

**Files:**
- Modify: `Frontend/src/components/ParticleNeuralGlobe.jsx`
- Modify: `Frontend/src/pages/KnowledgeMap.jsx`
- Modify: `Frontend/src/index.css`

**Interfaces:**
- Consumes: shared reduced-motion CSS from Task 3.
- Produces: deterministic particle positions and semantic keyboard-operable map activation.

- [x] **Step 1: Add a failing deterministic-position test**

Export a pure `createNeuralLatticePositions(count, seed)` helper and assert identical inputs generate identical arrays.

- [x] **Step 2: Run the focused test to verify it fails**

Run: `node --test test/visualGeometry.test.mjs` from `Frontend/`.
Expected: failure because the helper does not exist.

- [x] **Step 3: Implement stable lattice generation and map activation control**

Replace render-time randomness with deterministic seeded generation. Convert the map activation overlay to a labelled button with keyboard activation, keeping the canvas gated until intentional user interaction.

- [x] **Step 4: Run the complete verification suite**

Run: `npm test && npm run lint && npm run build` from `Frontend/`, then `venv/bin/python -m compileall -q api.py backend` from repository root.
Expected: all commands exit 0.

## Self-review

- Spec coverage: Tasks 2–5 cover status clarity, mobile navigation, chat/library workflow, motion safety, accessibility, and 3D performance. The explicit non-goals leave backend/API work untouched.
- Type consistency: Task 1 exports the only data contract consumed by Task 2; Task 4 and Task 5 use isolated pure helpers and do not change backend types.
- Proportion: five testable tasks keep changes focused on the approved frontend-first scope.
