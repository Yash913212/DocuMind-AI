# Logo navigation and project guide review

Verified 20 November 2026 in local Chrome at http://127.0.0.1:3100.

The workspace navigation logo and conversation header logo now link to `/`, the public website. The Overview navigation item continues to select the workspace dashboard. A shared guide card appears in both workspace Overview and public Overview, with the actual PDF cover, page count, file size, edition, Read guide and Download PDF actions.

Eight browser checks passed with no uncaught page errors; see `results.json`. The saved download matches the published PDF byte for byte and uses the expected filename. Read guide opens the PDF in a new tab. Navigation was checked from both workspace logos. Desktop (1440 × 1000) and mobile (390 × 844) screenshots show the cover, text and both actions without horizontal overflow.

All 16 PDF pages were rendered and visually reviewed. Text remains within page bounds, all 15 chapter bookmarks are present, and the delivered and public PDF copies match. See `docs/project-guide/pdf-checks.json`. Lint, TypeScript checking and the production build passed. These checks concern navigation and static documentation; they do not establish live backend/model performance.

To rerun browser checks, start the frontend on port 3100 and run `node docs/qa/project-guide/check.cjs` with Playwright available, or set `PLAYWRIGHT_PATH` to its installed module. `PREVIEW_URL` can override the local URL.
