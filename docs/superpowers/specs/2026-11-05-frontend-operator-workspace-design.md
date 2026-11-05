# DocuMind Operator Workspace — Frontend Design

## Intent

Transform DocuMind from a visually impressive feature gallery into a calm,
trustworthy workspace for people interrogating technical documents. The upgrade
keeps the existing charcoal, silver, and signal-red visual identity while
making the primary workflow obvious: add a document, ask a grounded question,
inspect evidence, and continue the investigation.

## Goals

- Make chat, document selection, citations, upload status, and privacy state
  consistently legible at first glance.
- Use animation to communicate state changes and hierarchy, while avoiding
  constant motion and excess GPU work.
- Improve keyboard, touch, reduced-motion, and contrast support without adding
  a component framework or replacing the existing React/Vite/Tailwind stack.
- Reduce initial UI work by deferring non-essential atmospheric layers and
  exploratory 3D visuals until they are relevant.
- Preserve the existing backend contracts and page routes (`home`, `chat`,
  `library`, `compare`, `map`, `study`).

## Non-goals

- No authentication, tenancy, persistence-model, or backend security redesign.
- No replacement of the current RAG, citation, graph, or comparison APIs.
- No new visual asset generation or new runtime dependencies.
- No attempt to make WebGL canvases fully screen-reader equivalent; their
  accompanying controls and information panels remain the accessible path.

## Constraints

- Continue using React 19, Vite, Tailwind v4, Framer Motion, and Lucide.
- Keep existing deep-link hash navigation working.
- Respect `prefers-reduced-motion`; default motion must be lightweight.
- Use semantic controls, visible focus states, and accessible names wherever
  an interaction is added or changed.
- Avoid API calls that block navigation or depend on a model being online.

## Approaches considered

### A. Full visual rebrand

Replace the visual system with a new aesthetic and redesign every page. This
would create a visible before/after result, but it would discard a coherent
existing identity and make functional regressions likely across six dense
pages.

### B. Operator-workspace refinement (selected)

Retain the industrial studio style and existing information architecture,
then improve hierarchy, feedback, accessibility, motion behavior, and
component loading around the established workflows. This gives users a more
professional product without severing the backend and frontend integrations
already in place.

### C. Demo-first cinematic upgrade

Add more 3D scenes, transitions, and marketing effects. It would help a
showcase but would make technical analysis less focused and worsen the bundle
and battery profile.

## Design decisions

### Application shell

The application shell remains hash-routed but gains a compact status strip in
the workspace context. It communicates document count, active privacy mode,
and whether the backend is reachable. It must degrade to an unobtrusive
offline state if the health endpoint is unavailable; it must never prevent
use of the current screen.

Atmospheric layers are loaded only after the first contentful view is available
and are disabled or simplified for reduced-motion users. The shell will expose
one shared accessible focus treatment and a consistent token set for panel
depth, borders, and transitions.

### Navigation

The rail keeps its compact desktop layout. On small screens, each route gets a
visible short label, an accessible name, and an active-state indicator; icon
only navigation is not sufficient for a professional technical workspace.
The navigation transition is a short content crossfade/slide, not a competing
full-screen effect.

### Chat workspace

The chat page becomes the central operator surface. Its header will visibly
group document scope, technical mode, privacy state, and conversation actions.
The empty state will explain the next productive action: attach a source,
choose a document, or ask a question. The composer remains fixed but gains
clearer keyboard guidance, attachment feedback, and a focused accessible
state.

Evidence cards will distinguish document evidence from unavailable or
non-page-based sources, show a compact source count, and retain a clear action
to open the document inspector. They will not overstate citation confidence.

### Library, comparison, and map surfaces

The Library remains the source-of-truth screen for document actions. Its
information density is retained, but loading, error, zero-document, and
processing states use the same visual language as chat.

Comparison keeps its existing result layout, with motion limited to result
entry and severity changes. The map page remains an exploratory tool, but WebGL
rendering and pointer-interaction overlays must be deferred until the user
activates the map. Its control panel remains available before activation.

### Motion system

Motion is semantic:

- Navigation: 160–220 ms fade/translate.
- Panels and drawers: 180–260 ms spring or ease-out.
- Streaming, indexing, and mode transitions: indeterminate but low-amplitude
  progress feedback.
- No decorative animation when reduced motion is requested.

The implementation uses CSS custom properties plus Framer Motion variants;
it avoids timers for purely decorative state and avoids animating layout-heavy
properties where opacity or transform will communicate the same change.

## Resolved implementation details

- The status strip calls the existing `GET /health` endpoint. It reports a
  reachable/ready state only when the response has `status: "ok"` and
  `rag_initialized: true`; any timeout, network error, or different response
  is rendered as a non-blocking offline/starting state.
- Privacy mode and document count remain sourced from `UIContext`'s existing
  `/mode` and `/documents` data. The strip shows the exact active mode already
  exposed by the app (`Normal` or `Private`), not an inferred security claim.
- “Attach a source” invokes Chat's existing hidden file input and existing
  streaming `/upload` workflow. It does not introduce a second upload API or
  redirect a user away from their active conversation.

### Performance and maintainability

Non-essential global visual components are lazy-loaded. Heavy 3D components
remain scoped to their page and should use visibility/activation gating. Small
reusable components will own status display, motion variants, and accessible
icon-button behavior rather than duplicating patterns in page files.

Known lint-only issues directly affected by edited files are cleaned up. The
project should retain a passing production build, while the remaining bundle
size is measured after the targeted code-splitting changes.

## File-level change map

| File | Responsibility |
| --- | --- |
| `Frontend/src/App.jsx` | Defer non-essential shell effects; preserve stable view transitions and app accessibility. |
| `Frontend/src/index.css` | Add shared tokens for focus, motion, panel hierarchy, status indicators, and reduced-motion fallbacks. |
| `Frontend/src/components/Rail.jsx` | Provide labelled mobile navigation and accessible desktop controls. |
| `Frontend/src/components/WorkspaceStatus.jsx` | New non-blocking backend/privacy/document status display. |
| `Frontend/src/components/MotionSafeLayer.jsx` | New lazy, reduced-motion-safe atmospheric wrapper. |
| `Frontend/src/pages/Chat.jsx` | Refine header hierarchy, empty state, composer guidance, source-card labelling, and interaction feedback. |
| `Frontend/src/pages/Library.jsx` | Align loading/error/empty and processing feedback with the workspace system. |
| `Frontend/src/pages/KnowledgeMap.jsx` | Gate WebGL activation more deliberately and make the activation control semantic and keyboard accessible. |
| `Frontend/src/components/ParticleNeuralGlobe.jsx` | Make particle generation stable and motion-aware. |
| `Frontend/src/context/UIContext.jsx` | Fetch optional health state without blocking existing document/mode loading. |

## Acceptance criteria

- The desktop and mobile navigation clearly identify the current view and have
  keyboard-accessible labels.
- A user can understand backend availability, privacy mode, and document count
  without opening settings.
- Chat has explicit useful states for no documents, upload/processing, model
  connection failure, and grounded citation inspection.
- All new or changed controls have accessible names and visible `:focus-visible`
  treatment.
- `prefers-reduced-motion: reduce` suppresses decorative and long-running
  transitions.
- Production build and lint complete without new errors; targeted warnings in
  changed components are removed where practical.
- The main flow remains: open app → navigate to Chat → attach/select a
  document → send a question → inspect a source card.

## Builder choices

- Use small local components instead of a new UI library.
- Status health checks use a short timeout and a non-blocking stale/offline
  state; backend changes are out of scope.
- Preserve existing copy where it is accurate, but simplify labels that compete
  with primary engineering tasks.
