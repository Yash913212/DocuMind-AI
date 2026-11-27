# Intro transition refinement

Completed 21 November 2026. Local preview: http://127.0.0.1:3100/ (use Replay experience on a return visit).

The five-chapter introduction retains the existing book artwork and silver, charcoal and red identity. Page turns now curve and overlap in sequence; blueprint panels rise from the spread into a connected diagram. A restrained rectangular archive passage replaces the spinning tunnel treatment. The circular platform and remaining tunnel sphere have been removed.

Abrupt book/platform/diagram visibility switches were replaced with continuous fades. Captions and chapter indicators now follow the same timeline as the scene, so pause freezes the full composition. The camera fits the open book to portrait and landscape proportions. The same canvas remains mounted while docking into the homepage. Its drawing buffer is synchronized during resizing, and docking styles are cleared only after the fixed-to-absolute layout change. This removes the last-frame full-screen jump. The homepage heading no longer starts a second entrance animation after the reveal. Intro controls fade before the website navigation enters.

Validation:

- Production build, lint and TypeScript checks pass.
- Eight browser workflow checks pass without uncaught page errors (`results.json`): synchronized pause, keyboard focus containment, full desktop playback, retained canvas, replay/Escape/return visits, full mobile playback, reduced motion, failed artwork and unavailable WebGL.
- Per-frame docking samples show a maximum width difference of approximately 10.1 px during a 806 px resize, consistent with a single animation frame; the previous final-frame jump was approximately 806 px (`dock-samples.json`).
- Desktop 1440 × 900 and mobile 390 × 844 screenshots were inspected for framing, typography and handoff behavior.
- A focused final mobile check covers the navigation timing adjustment (`handoff-check.json`).

The interface retains skip, pause/resume, optional sound and replay. Reduced-motion preferences and rendering failures reveal the static artwork and usable website. A loading timeout prevents a stalled renderer from holding the introduction indefinitely. Global paused motion disables replay until motion is enabled.

`check.cjs` runs the workflow checks against `PREVIEW_URL` (default local development port 3200); set it to http://127.0.0.1:3100 for the production preview. `handoff.cjs` checks the final mobile transition at port 3100. Set `PLAYWRIGHT_PATH` when Playwright is not available at the existing local installation path. No AI backend is required for these presentation checks.
