# DocuMind palette application

- Moonlit Silver `#C0C0C0` — 60%: primary page and workspace surfaces.
- Charcoal Grey `#2A2A2A` — 30%: navigation, evidence panels, technical visuals, and typography.
- Signal Red `#E10600` — 10%: calls to action, selected states, and fine schematic accents.

The percentages are composition targets across the experience, not measurable quotas for every viewport. Content, responsive layouts, and user-selected dark mode change the visible distribution. Neutral shades and white on red controls support legibility. All three canonical colors live in `Frontend/src/styles/brand.css`.

Implementation: update shared surface tokens; adapt public sections and technical panels; default new workspace sessions to silver while retaining saved choices; show the exact 60/30/10 ratio in the existing brand identity strip; verify desktop/mobile, frontend tests, types, lint, and build.

## Verification — 10 November 2026

- Existing frontend tests: 26 passed. Lint and TypeScript checks passed.
- Final production build passed with all seven generated pages.
- Chrome at 1440 × 1000 and 390 × 844: inspected homepage, workspace, and mobile navigation screenshots; no horizontal overflow or browser exceptions.
- Confirmed computed homepage and fresh workspace canvas `rgb(192, 192, 192)` and text `rgb(42, 42, 42)`.
- Sample evidence topic switching worked. Saved dark preference remained active after reload. Privacy and terms also use the silver canvas.
- Screenshots: `docs/qa/palette-60-30-10/`.
- Backend was unavailable; live uploads and retrieval were not verified. Existing working-tree edits were preserved and left uncommitted.
