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

Keep Ollama running. In separate terminals at the repository root run:

```sh
npm run dev:backend
```

```sh
npm run dev:frontend
```

Open `http://127.0.0.1:3000`. The backend uses `http://127.0.0.1:8000`.
Wait for document search to become ready; first startup can take longer while
models load. Use `npm run review:check` to check services, OCR, and Ollama models.
Custom ports can be supplied directly to `scripts/review-check.py` using
`--base` and `--frontend`.

For a frontend production build, stop the frontend development server, run
`npm run build:frontend`, then `npm --prefix Frontend start`.

## Verify before the review

```sh
npm test
npm run lint:frontend
npm --prefix Frontend run typecheck
npm run build:frontend
```

With the services running, `npm run review:smoke` exercises real upload, search,
comparison, chat, study, image/PDF processing, and privacy workflows. It creates
synthetic documents, temporarily switches the shared workspace mode, and attempts
to remove its own fixtures afterward. Run it when no other operations are active.
It requires the local models and can take several minutes. A failure or interrupted
run can leave synthetic review files; inspect them before removal.

Manually check Library upload and source preview, source-linked Chat answers,
Compare matching/different passages and side-by-side contents, Study generation,
Knowledge Map, and Architecture. Verify Normal files are hidden in Private mode
and Private files are hidden in Normal mode. Test a synthetic credential document
in both modes. Check the pause button, keyboard navigation, and a narrow viewport.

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
