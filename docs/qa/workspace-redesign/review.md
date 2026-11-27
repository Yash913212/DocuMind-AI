# Workspace review and redesign
Captured at 1440 × 1000. Screenshots below are current-run evidence; backend unavailable, so populated model workflows are not claimed from this audit.

1. Overview — needs redesign: nested navigation and a palette specification occupy the first screen; it is a marketing page inside the workspace. Replace with actionable tools and genuine library counts. [Before](before/home.png)
2. Chat — needs redesign: the heading, toolbar and fixed composer leave little room for source setup; controls overlap the empty-state area. Use compact heading/toolbar and normal flex layout for the composer. [Before](before/chat.png)
3. Library — usable but flat: oversized title and low-contrast feature panel bury the collection. Strengthen the collection, actual counts and upload target. [Before](before/library.png)
4. Compare — sparse: a small selector card floats in a mostly empty screen. Explain the two revision inputs and give an actionable empty state. [Before](before/compare.png)
5. Map — weak error state: “Failed to fetch” provides no recovery action; little structure around the list. Add consistent heading, toolbar, retry and source guidance. [Before](before/map.png)
6. Questions — sparse: excessive vertical spacing around a disabled generator. Pair the source/count form with a clear explanation and upload action. [Before](before/study.png)
7. Architecture — basic: four disconnected cards and a raw fetch error. Add an interactive pipeline explanation and honest retryable configuration state. [Before](before/architecture.png)

Shared issues: duplicated chapter navigation consumes 274px; large headers compete with task content; the global connection message is too long; motion has no central control. Accessibility work includes keyboard/focus feedback, reachable mobile controls, reduced motion and a manual motion pause. Screenshots alone do not establish accessibility compliance.

## Delivered redesign — 12 November 2026

All seven sections now use the same compact shell and approved silver/charcoal/red palette. The 60/30/10 split is a composition target, not a claim that every viewport has an exact pixel ratio. The public introduction's removed orb remains absent.

| Section | Final behavior | Desktop | Mobile |
| --- | --- | --- | --- |
| Overview | Dedicated workspace dashboard, real document/page/chunk totals, six tool shortcuts and backend status | [View](after/home.png) | [View](mobile/home.png) |
| Chat | Compact controls, source-first welcome, readable transcript and separate composer | [View](after/chat.png) | [View](mobile/chat.png) |
| Document library | Strong upload feature, collection totals, search/filter and actionable connection state | [View](after/library.png) | [View](mobile/library.png) |
| Revision comparison | Clear baseline/target inputs, same-document guard and structured change results | [View](after/compare.png) | [View](mobile/compare.png) |
| Knowledge map | Searchable nodes, relationship details, 3D entry and retryable error state | [View](after/map.png) | [View](mobile/map.png) |
| Generate questions | Document/count controls alongside study instructions, source-preserving chat handoff | [View](after/study.png) | [View](mobile/study.png) |
| Architecture | Selectable four-stage pipeline, genuine reported configuration and optional interactive demonstrations | [View](after/architecture.png) | [View](mobile/architecture.png) |

The book opens from the header instead of occupying permanent workspace space. Escape closes it and restores keyboard focus. Motion includes staggered card entrances, scanning lines, moving panel accents, hover lift and pointer lighting. A persistent pause control and operating-system reduced-motion preference remove decorative animation while keeping content visible. Mobile command navigation remains available in the top bar.

## Verification and limits

- Production build, lint and TypeScript checks pass. Existing test suite: 29 passing tests.
- Desktop 1440×1000 and mobile 390×844 captures cover all seven sections, with no horizontal document overflow or uncaught browser errors. Tablet 768×1024 and dark appearance were checked separately.
- [Interaction evidence](interactions.json): real-data-shaped browser fixtures verify counts, drawer/focus, persisted motion preference, revision comparison, study generation/card flip/chat handoff, completed upload, map search/selection, architecture/lab and command navigation. [Populated chat](after/chat-populated-fixture.png) and [comparison](after/compare-populated-fixture.png) are explicitly fixture screenshots.
- [Motion evidence](motion.json): animated scan changes over time; cards respond to hover; paused reload retains visible content; paused and reduced-motion states hide decorative effects. [Dark tablet](after/dark-tablet.png).
- The backend at localhost:8000 and live model remain unavailable. Fixtures are isolated to browser checks and are never loaded into the product. Live inference and end-to-end backend workflows are not claimed as verified by this redesign.
- These checks are targeted visual and interaction checks, not an exhaustive accessibility certification.
