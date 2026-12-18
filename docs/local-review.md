# Local project review

Run commands from the repository root. This application currently targets a
single-user local workspace. Mode selection is shared by the backend process;
it is not authentication or isolation between multiple users.

## Prepare once

1. Create `venv` with `python -m venv venv`, then install dependencies with
   `venv\Scripts\python.exe -m pip install -r requirements.txt` on Windows.
   On macOS/Linux use `venv/bin/python` instead.
2. Install the frontend dependencies with `npm --prefix Frontend ci`.
3. Install and start Ollama, then pull the configured chat and vision models
   (defaults: `ollama pull llama3.2:3b` and `ollama pull moondream:latest`).
4. Install Tesseract and run `venv\Scripts\python.exe scripts/setup-ocr.py --all-scripts`.
   See the README's multilingual OCR section for other operating systems.
5. Cache the embedding, Docling layout/table, and any enabled reranker models
   while online. Complete a sample PDF upload before demonstrating offline
   Private mode. OCR language packs alone do not cache these other models.

## Start the app

Run `npm run review:start` from the repository root after the one-time setup.
The launcher uses cached models, starts missing services and builds the production
website if port 3100 is free. It reuses existing listeners. Restart the services
after code or configuration changes so you see the new build. Keep the terminal
open. Ctrl+C stops the services the launcher started.

Open [DocuMind](http://127.0.0.1:3100/) or go straight to the
[document library](http://127.0.0.1:3100/workspace/documents). In another
terminal, run `npm run review:check`. This verifies model availability, OCR,
the library, the URL compiled into the website and the backend's response to
the browser origin. Wait for **Backend online** and an enabled **Add document**.
Use the refresh control to reconnect after restarting the API.

The launcher builds the site while the backend loads document search. A
successful response from `/health` with `warming_up: true` means initialization
is still running. Check for `rag_initialized: true` before the demonstration.
Requests that need search wait for the shared initialization task.

When starting the backend, the launcher also sends an empty prompt to the
installed local Ollama model on loopback and requests a five-minute keep-alive.
On a computer with limited memory, set `$env:DOCUMIND_PREWARM = "0"` in
PowerShell before starting the review to load it on the first question instead.

If the targets differ, check `NEXT_PUBLIC_API_BASE_URL` in `Frontend/.env.local`
and the legacy `VITE_API_BASE_URL`. Both should point to
`http://127.0.0.1:9000` for this setup. Rebuild after editing them. For
development, run `npm run dev:backend` and `npm run dev:frontend` separately
and use `npm run review:check -- --frontend http://127.0.0.1:3000`.

## Library refresh behavior

The server prepares the active library after search starts. It keeps a compact
summary per workspace and combines concurrent reads. After one minute the next
request refreshes the summary in the background. After five minutes a request
waits for fresh data. Uploads, deletions and privacy changes invalidate the
cache immediately. File permissions, statistics and history are checked on
each response. A failed refresh keeps the last usable summary within that
five-minute window. An unavailable remote database can still delay a cold read.

## Verify before the review

With Ollama running, run these one at a time. On low-memory machines, stop the
preview first to avoid loading two copies of the document models.

```sh
npm test
npm run lint:frontend
npm --prefix Frontend run typecheck
npm run review:smoke
npm run review:benchmark
npm run review:probes
```

The last three commands use isolated local data and synthetic files.
They leave the active library and its privacy mode alone. Smoke testing includes
a single-page PDF with an embedded payload to exercise the 20 MB upload path.
A dense scanned book can take much longer. The benchmark uses 13 text files,
110 questions including 36 in Telugu, and 14 searches across the whole library.
It separately measures retrieval, citations, numbers with recognized units,
word overlap and response time. The first model call may take several minutes.
For the real Telugu OCR integration test in PowerShell, set
`$env:DOCUMIND_OCR_INTEGRATION = "1"` before running `npm test`.

## Check motion on the review computer

1. Open Knowledge map, select a file, choose **3D space** and enter the 3D view.
2. Leave the map rotating with no node selected. Click **Test 5s of motion**.
   Keep the tab visible. Switching tabs or changing groups resets the sample.
3. Repeat with **Lightweight 3D** toggled, keeping the same file, group and
   window size. The lighter setting starts enabled when the browser reports
   at most four logical processors or 4 GB of device memory.
4. Compare frame rate, the 95th percentile frame interval and the share of
   frames longer than 33 ms. Lower frame intervals mean smoother motion.
   The test samples the canvas render loop after a half-second warm-up.
   Results stay in the page and depend on hardware, display and current load.

The Next.js Turbopack build uses a small adapter in `Frontend/fiber-timer-loader.cjs`
for React Three Fiber 9. It replaces the deprecated clock constructor with a
Three.js Timer while retaining pause, restart and frame timing. Recheck the
book and both 3D views after upgrading Fiber and remove the adapter when the
renderer no longer uses the old clock.

## Suggested demonstration

1. Show the book, then use **Skip intro** or **Lightweight view** on slow hardware.
2. In Normal mode, upload both pump revisions from `eval/documents`. Check
   indexing progress and any warnings. Compare the matching lines and the
   changed pressure, 12 bar in A and 15 bar in B. Show the print or PDF option.
3. Upload `demo-water-te.txt`, select it in Chat, and ask **ట్యాంకు సామర్థ్యం ఎంత?**
   The supporting line reads **600 లీటర్లు**. Open the citation. For a separate
   scanned PDF, select Telugu + English and inspect the original page.
4. Generate study questions from an indexed file. Open Knowledge map and pick
   a spreadsheet. Select a sheet, follow **Contains**, then **Next table in
   source order**. These links describe source structure. Switch to a technical
   manual to demonstrate extracted ratings or warnings. A restricted file
   stays hidden in Normal mode. Open Architecture to explain the pipeline.
5. Use synthetic examples for the privacy demonstration. Show that Normal mode
   declines a bank statement, then switch to Private mode and upload it there.
   Switch back to confirm separation. Web search is opt-in in Normal mode.
   Dictation appears only in browsers supporting on-device recognition and
   needs a local speech pack and microphone permission.

6. Open **Chat tools → Temporary chat**. Ask a question and inspect the source.
   Closing the dialog or leaving it idle for 15 minutes clears its conversation.
   Web search stays off. Configured Normal mode model providers still apply.
   Use Private mode for personal records. Temporary chat does not delete files.
7. In **Overview**, expand the language and method section. Show the measured
   scores and explain the difference between retrieval, citation and answer checks.
   The saved reports update after successful benchmark and probe runs.

## Limits to explain accurately

- The default upload limit is 50 MB; document complexity and available memory
  determine processing time. Scanned documents also depend on OCR quality.
- Telugu and English extraction have a real integration test. Installed script
  models broaden OCR coverage, but accuracy varies by language, scan, and layout.
- Extracted text, retrieval quality, and generated answer quality are separate
  concerns. Verify names, numeric values, and citations against the original.
- Sensitive-content screening can miss unfamiliar wording or imperfect OCR.
  Select Private mode deliberately for personal documents.
- Private mode requires cached local models. Generated answers can be incorrect.
- See `docs/security-review.md` for the recorded dependency risks and deployment
  assumptions. Public hosting requires additional authentication and user isolation.

## Local verification on 18 December 2026

The isolated run retrieved and cited the expected passage on 110 of 110
questions. Of the 110 questions, 96 selected a file in advance and 14 searched
the entire library. Mean retrieval precision was 90.45%. The normalized short
answer matched in 102 cases, including all 36 Telugu questions. Overall token
F1 was 0.9398. Numeric lists matched in 103 of 104 numeric cases. In the
remaining case, the answer gave the expected three seconds and included an
additional product identifier in a copied source heading.

All 104 recognized unit-bearing claims appeared in their cited excerpts.
This is a literal check. A number may occur in a different row or apply under
different conditions. Mean response time was 0.543 seconds with the local
service running, excluding indexing and suggested follow-ups. Many of the
questions use direct field extraction. The average is unsuitable for estimating
long-form generation time or cold startup.

In the browser at 1366 × 820, a synthetic file with 481 entities and 3,309
relationships produced nine groups. The first group displayed 60 entities.
The five-second test measured 142 FPS in standard mode and 141 FPS in
lightweight mode. Both had a 10 ms 95th-percentile frame interval. This
single-machine sample shows no measurable advantage for either setting here.
Performance on a separate low-power device remains unverified.

The separate comparison suite passed 13 tests. One bilingual OCR test used
the same sample in JPEG and scanned PDF form and checked selected words and
numbers. This does not establish accuracy on arbitrary scans. See the latest
saved results in `Frontend/public/review-metrics.json` and
`Frontend/public/review-probes.json`.
