# Cinematic experience — phase checkpoints

## Phase 0 — 2026-11-09

Read the entire root README before implementation. The working tree already contains a substantial Next.js migration and workspace redesign; preserve it. This task edits the public hero only. No commit includes unrelated existing changes.

Baseline: 15 pytest tests passed (14 upstream deprecation warnings); 25 Node tests passed; Oxlint and TypeScript passed; Next.js production build passed. The sandbox stalled Turbopack and blocked localhost binding; both work with approved execution. Native Chrome visual review: desktop and 400px responsive viewport. Backend is unavailable in the inspected workspace, so live inference/upload acceptance is not established by these unit checks.

| Area | Code verified | Decision |
| --- | --- | --- |
| Public landing | app/page.tsx → components/landing/LandingPage.tsx | Enhance existing hero; preserve later sections |
| Hero | HeroVisual, DocumentScene, GSAP/ScrollTrigger, Lenis, WebGL boundary and fallback | Reuse and enhance materials, composition, lifecycle |
| Workspace | app/workspace/page.tsx → App.jsx; hash views; legacy redirects | Preserve |
| Ingestion | backend/ingestion/processor.py, pdf_processor.py, office_processor.py | Preserve source anchors and API |
| Retrieval/citations | backend/retrieval/hybrid.py, api.py; Inspector.jsx | Preserve |
| Sessions/summary | chatSessionStore.js, ConversationHistoryDrawer.jsx, ConversationSummaryModal.jsx | Preserve |
| Graph/Atlas | KnowledgeMap.jsx; /knowledge-graph, /map; actual PCA and KMeans in backend/api.py | Preserve real data and interactive inspection |
| Comparison/study | Compare.jsx, StudyMode.jsx; comparison.py, /quiz | Preserve |
| Privacy | UIContext.jsx, PrivacyTransitionHUD.jsx, audioHaptics.js | Record pre-existing defect for phase 7 |

Important existing discrepancy: UIContext.setPrivacyMode optimistically commits the requested state, plays the engaged sound, dismisses after 2.4 seconds, and retains that state on backend errors. The README's backend-confirmed HUD claim does not match this code. Phase 7 must gate completion on backend confirmation and surface rejection. No hero claim suggests host network isolation. Draft benchmark figures and planned SMT/graph-agent functionality are not used in new copy.

Hero weaknesses: mostly dark visual weight, small flat document sheets, unrelated continuous float, generic fade-up title, no meaningful scroll transformation. Strong existing navigation, source-linked copy, fallback and workspace destinations are retained.

## Design and assets

MagicPath project `470557963678027776`, component `470557969071902720`, reviewed revision `470557969071902721`. Responsive silver editorial field / charcoal sculpture stage, native Apple typography in hero, red light and primary action. Existing navigation and copy retained; requested headline replaces hero heading. Mobile stacks copy then stage. No reference image was attached to this turn.

Brand weighting is a composition target: silver field and metal dominate, charcoal provides the architectural stage, red remains an accent; this is not a pixel-count claim for the unchanged whole site.

Higgsfield reports free plan, 0 credits. No trial activated, no jobs submitted, no user documents uploaded. Read-only quotes: Recraft V4.1 standard 2K 16:9 ×1 = 8 credits; Kling 3.0 standard silent 5s 16:9 ×1 = 7.5 credits. Total 15.5 credits if approved and funded; re-quote before generation. Image-to-video quote does not validate inputs; approved still must first exist. AI Influencer free allowances do not cover these assets.

Asset 01 prompt: Monumental precision-machined industrial knowledge core suspended in a vast charcoal architectural chamber. Six engineered silver document-like laminae, chamfered machined edges, concentric inset bearing rings and restrained charcoal structural spacers. Moonlit silver #C0C0C0, charcoal #2A2A2A, one narrow Signal Red #E10600 illuminated internal seam. Photorealistic brushed metal, large softbox reflections, deep shadows, restrained atmospheric red scattering. Three-quarter architectural view, entire sculpture visible, generous negative space, premium editorial composition. No text, letters, logos, watermarks, robots, brains, decorative particles, or confidential document content. 16:9 master, sculpture in the central safe region for responsive cropping.

Asset 02 prompt: Animate the approved knowledge-core image, retaining exact geometry and materials. One uninterrupted five-second shot, extremely slow shallow camera arc, silver document laminae separate by a few millimeters and return, restrained red light propagation inside the seam. No cuts, morphing, added objects, text or audio. End at the starting camera position and mechanical state for a possible seamless loop; inspect endpoint continuity before using as a loop.

Asset 03 (deferred to ingestion phase): Engineering manual with blueprint sheets, structured tables and schematic fragments separating into a precise spatial composition. Silver/charcoal, restrained red linking planes. All content synthetic and illustrative; never upload confidential documents.

Current delivery uses the existing procedural DocumentScene with enhanced silver materials plus a lightweight local SVG fallback. Generated still/video remain pending explicit approval. Future delivery targets: AVIF/WebP responsive stills (640/1280/1920 widths); muted playsInline MP4/WebM with a still poster, no video download on reduced motion/save-data, pause offscreen. No empty video requests are wired now.

## Phase 1

Implementation and verification results appended after checks.
