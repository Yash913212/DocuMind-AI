# DocuMind project guide

The 21 November 2026 edition documents the implemented public website and workspace, all tools, architecture, ingestion, privacy policies, local setup, configuration, APIs, verification and operating limits. It is a static public document; it contains no environment secrets or uploaded user files.

- Editorial source: `content.md`
- PDF builder: `build_guide.py`
- Published PDF: `Frontend/public/documents/documind-ai-project-guide.pdf`
- Deliverable copy: `output/pdf/DocuMind-AI-Project-Guide.pdf`
- Cover and UI metadata: `Frontend/public/documents/project-guide-cover.png` and `Frontend/src/data/projectGuide.json`

To revise, update the content and edition in the builder and validator, then run the builder with Python and ReportLab installed. The current builder uses the macOS Arial fonts in `/System/Library/Fonts/Supplemental`. Run `verify_pdf.py` with PyMuPDF and Pillow installed to check page bounds, bookmarks and matching published bytes, and to regenerate the cover and review sheets. The current edition intentionally uses 16 pages; update the validator if the chapter layout changes.

Review every rendered page under `tmp/pdfs/` after regeneration. These temporary previews are excluded from Git. The UI reads metadata from the generated JSON. Rebuild the frontend when metadata changes. Browser verification and screenshots are in `docs/qa/project-guide/`.
