# Workspace redesign roadmap
1. Capture and inspect all seven current sections; record usability issues.
2. Update shared shell, navigation, typography, motion and optional book drawer.
3. Redesign the overview and each existing tool; preserve service contracts.
4. Inspect desktop/mobile screenshots, check motion controls and representative real-data-shaped interaction fixtures, run build/lint/types and existing relevant tests.
5. Deliver the local preview with explicit model/backend availability limits. Preserve unrelated uncommitted work.

Status: implementation and desktop/mobile review complete. Build, lint, types and 29 existing tests pass; interaction and motion browser checks pass. Current evidence is in docs/qa/workspace-redesign/review.md. Local preview: http://127.0.0.1:3100/workspace. Live backend/model verification remains unavailable; interface fixtures are documented separately.

Knowledge atlas increment (16 November 2026): complete. Added 2D relationship atlas, source dossier, navigation trail, entity index, filter/zoom controls and retained optional 3D/embedding views. New Connected Page logo applied to the site. Build/lint/types, 29 tests and 13 browser checks pass. Evidence: docs/qa/knowledge-atlas/review.md.

Logo navigation and project guide increment (20 November 2026): complete. Both workspace brand links open the public website; Overview navigation remains internal. A shared document card appears in public and workspace Overview with a cover, metadata, Read guide and Download PDF. Published a 16-page implementation-based guide covering the complete website, workspace tools, architecture, privacy, setup, configuration, APIs and operating limits. All PDF pages visually reviewed; eight browser checks pass with no uncaught errors. Build, lint and type checks pass. Evidence: docs/qa/project-guide/review.md.

Intro transition refinement (21 November 2026): complete. Continuous scene and caption fades, curved sequential page turns, lifting blueprint panels, restrained archive passage, responsive camera fitting and synchronized canvas docking. Removed circular platform/tunnel sphere, final-frame size jump and repeated homepage text entrance. Intro controls exit before site navigation enters. Build/lint/types and eight browser workflow checks pass; final mobile handoff timing checked separately. Evidence: docs/qa/intro-refinement/review.md.

RAG atlas content increment (21 November 2026): complete. Replaced mechanical book illustrations with separate RAG indexing and answering flowchart textures and a matching cover. Updated turning/floating pages, scroll story, workspace book and related decorative artwork. Build/lint/types and five browser checks pass; desktop/mobile and static-cover renders visually reviewed. Evidence: docs/qa/rag-book/review.md.

## Local review readiness

1. Unify API configuration, provide a review launcher and check the compiled website against the live server.
2. Test Unicode scoring and grounded answers across selected files and library-wide retrieval.
3. Improve the landing experience, document progress, chat evidence, privacy controls and map responsiveness.
4. Verify the production build, regression tests, isolated workflows and the desktop and mobile browser experience. Record results in the local review guide.

## Animation performance

Reduce full-screen rendering cost, tune scroll and workspace transitions, then exercise replay, reverse scrolling, motion controls and the running build at desktop and phone widths.

## Engineering review follow-up

1. Reproduce review cases in regression tests and share measurement validation between scoring, comparison and chat.
2. Separate evaluation and generation, add over 100 cases and run the local suite.
3. Protect chat history, support temporary sessions, ground study cards and implement evidence, dashboard and comparison controls.
4. Adjust the landing layout, verify desktop and phone behavior and rerun the isolated service checks.

## Reading transitions and responsiveness
Verify privacy and read counts, move map projection off the event loop, improve the scroll controller and evidence cues, then check both automated suites, isolated workflows and the local production UI.

## Filter the original atlas by document

1. Reuse mode-checked single-file text and projection filters.
2. Wire the selector into all four atlas views and the source panel.
3. Verify file isolation, 3D switching, and full library reset with synthetic files and regression checks.

## Contained map labels and motion review

1. Check the public and workspace routes for text overflow, hover and motion problems.
2. Contain long labels and simplify hover behavior. Bound entrance effects and verify rotation, selection and reduced motion.
3. Update review steps and code descriptions, test and verify the live build.

## Local review improvements

1. Measure cold initialization, move model loading off the API startup path and coordinate requests.
2. Add large-map navigation, lighter rendering, a local frame benchmark and legible interface typography.
3. Exercise routes, filters, privacy, uploads and generation. Document measurements and limitations.

## Review reliability

1. Compact and coalesce metadata reads, invalidate on mutations and verify isolation.
2. Map table rows, pages and documents with source-scoped identities. Test navigation and meaningful links.
3. Adapt the renderer to Three.Timer, then verify builds, workflows, live performance and documentation.

## Workspace responsiveness and recovery

1. Bound workspace reads and avoid duplicate map work without sharing content between modes.
2. Defer the spatial renderer and limit animation to visible active controls. Add gentle transition feedback.
3. Verify with automated checks, isolated workflows and live desktop and mobile interactions.

## Review follow-up for motion, evidence and account isolation

1. Compare renderer samples with browser frame delivery. Batch geometry and adapt quality without hiding stalls.
2. Extract documented field, definition and dependency links per source, improve evidence navigation, and separate answer text from copied citations.
3. Exercise real generated documents, protected workspaces and regression cases. Verify the live UI, local AI workflows, metrics and service readiness.

## Evidence and presentation improvements

1. Test and implement deterministic comparisons, refusal handling and evidence extraction.
2. Add connected focus, hover and cluster controls plus a compact presentation path.
3. Run unit, OCR, document and AI checks, then test the production UI at desktop and mobile sizes.
