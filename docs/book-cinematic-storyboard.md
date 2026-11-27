# Beyond the pages — cinematic implementation

## Scope and palette
Extend the existing DocuMind homepage. Preserve its functional examples, workspace routes, and 60% silver / 30% charcoal / 10% red visual hierarchy. The intro is a dark cinematic exception; red replaces the prompt's cyan. No unsupported security claims.

## Choreography
| Time | Shot | Implementation |
| --- | --- | --- |
| Assets | Initializing intelligence | Actual completed image loads, then renderer readiness. No timer-based loading percentage. |
| 0–3s | Void → materialization | Silver particles converge around the book, cover resolves, camera advances. |
| 3–7s | Book opens | Thick hardback with spine, cover pivot, individual curved page geometry; silver rim lighting. |
| 7–11s | Knowledge awakens | Engineering page textures, floating diagram planes, source nodes and connected structures lift above the spread. |
| 11–16s | Dive | Continuous perspective camera crosses the page into dimensional schematic rings and connected nodes. |
| 16–20s | Homepage reveal | Silver aperture softens the passage, camera settles onto the book/network, same WebGL canvas smoothly docks in existing hero. Navigation and typography appear. |
| Scroll | Six chapters | Sticky technical visual fragments/reassembles, retrieves evidence, compares revisions, protects local knowledge, returns to original book. |

## Components
- `BookExperience`: asset lifecycle, accessible skip/replay/pause/audio, reduced motion, error recovery, animation clock and full-screen-to-hero docking.
- `BookScene`: one persistent R3F canvas; geometry-based hardback, turning pages, particles, diagram layers, tunnel, knowledge network. Procedural geometry is appropriate for all animated 3D elements; generated images supply cover/page materials.
- `KnowledgeStory`: scroll-driven six-chapter narrative, existing homepage content remains below.
- `cinematic-book.css`: responsive composition, controls, captions, static fallback.

## Performance and accessibility
Lazy-load the renderer, cap device pixel ratio, reduce particles on mobile, avoid heavyweight post-processing, use on-demand rendering once paused/settled and offscreen. Skip and pause are keyboard accessible. Honor reduced-motion and data-saver preferences, keep audio user initiated, make errors non-blocking, support replay, and restore scroll/focus. Remember completed intro in session storage. Avoid a reload or canvas remount at the reveal.

## Sources checked
- User-supplied cinematic brief (10 November 2026).
- Existing project README and installed Next.js lazy-loading guide.
- Three.js texture documentation: https://threejs.org/manual/pages/textures.html
- GSAP timeline: https://gsap.com/docs/v3/GSAP/Timeline/
- ScrollTrigger: https://gsap.com/docs/v3/Plugins/ScrollTrigger/
- Reduced motion: https://gsap.com/docs/v3/GSAP/gsap.matchMedia/

Higgsfield image generation was attempted but rejected because the account requires a Basic plan or higher. Built-in image generation is used instead; generated assets are original, not downloaded book photographs.

## Verification — 11 November 2026

- Production build and TypeScript: passed. Lint: passed without warnings. Existing frontend suite: 26 tests passed.
- Production Chrome captures at 1440 × 1000: materialization, opening pages, knowledge layers, tunnel dive, homepage reveal, and scroll-driven evidence chapter.
- Same canvas element remained mounted from intro through reveal and replay. Browser exceptions: none. Horizontal overflow: none in checked desktop/mobile states.
- Replay, skip, pause/resume, and keyboard Escape passed. Pause was checked by comparing the animation clock before and after a 400ms wait.
- Mobile 390 × 844: WebGL intro, controls, static reduced-motion view, and scroll chapter checked.
- Reduced motion mounted no WebGL canvas. Simulated unavailable WebGL and failed page-image loading both returned the usable static homepage.
- Fixed mirrored page backs with separate reverse-side UV mapping; moved the book above captions; corrected cover/page depth ordering; compressed original artwork to approximately 722 KiB of WebP.
- Final screenshots are in docs/qa/book-cinematic/. The local production preview runs on port 3100. Nothing was published. Existing workspace/backend behavior was preserved; live document processing was outside this animation task.
