# DocuMind security review and remediation

Originally reviewed November 24, 2026. Conversation-deletion status updated December 16, 2026. Historical dependency results below have not been re-audited in this update. The whole-project source review identified 14 findings before the changes below. The main deployment assumption is a single user running DocuMind on their own computer. Normal and Private are inference and storage policies. A shared installation also needs user identity and access controls.

## Priorities for a shared deployment

1. **Protect accounts and administrative actions.** Put the frontend and API behind authenticated access. Authorize every document operation against its workspace and reserve deletion, mode changes and library-wide clearing for appropriate roles. Keep the API on loopback until these controls exist.
2. **Contain document processing.** Run parsing, image decoding, OCR and model jobs in bounded workers. Limit request bytes at ingress, expanded Office content, PDF pages, decoded pixels, concurrent jobs and processing time. Verify that over-budget jobs terminate and release temporary files.
3. **Preserve deletion across storage layers.** Server and browser history deletion now share session IDs and the active workspace scope. Keep the persistence-failure and mode-isolation regression checks when changing these paths. Per-user authorization remains required for shared deployments.
4. **Coordinate remote writes across processes.** Run migrations only while ingestion and classification changes are paused. Before enabling multiple workers, introduce per-document locks and versioned writes shared by the API and migration process. Confirm removal from each previously used remote store before acknowledging a Private transition.

## Source findings

| Finding from the original review | Changes made and remaining work |
| --- | --- |
| Network clients could administer the workspace | Default launch commands now bind to loopback. The API rejects unrecognized browser origins. Authentication and role-based controls remain open for shared use. |
| Internal records could be reached through document routes | File reads, deletion, previews, conversation routes and privacy changes now require a registered document in the active mode. Keep registry and conversation backups in protected storage. |
| Classification failures could expose private files | Missing classifications now have unknown visibility. Invalid manifests fail closed. Updates write a temporary file and atomically replace the registry. Recover lost labels from a trusted backup. |
| PDF previews could be shared between similarly named documents | The preview endpoint renders the requested page from the authorized original. New ingestion artifacts use the exact filename's hash and a revision ID. Old cached preview files are no longer used by the page endpoint. |
| Migration could export private chunks | Migration rejects Private mode and verifies each batch against Normal registrations. Coordinate concurrent migrations and privacy changes before shared deployment. |
| Database passwords could appear in logs | The identified connection and migration log messages no longer include the PostgreSQL URI. Review access to historical logs and rotate credentials if exposed. |
| Remote index operations matched other filenames | The Supabase and direct PostgreSQL adapters now match the exact stored document name. Check remote rows created by older tools for missing or incorrect document names before enabling remote mutations. |
| Graph and library caches could cross visibility changes | Graph keys now include mode, cache invalidation isolates in-flight writes, and the library validates mode before cache hits. Cross-process invalidation is required if multiple workers are introduced. |
| Conversation writes and statistics could cross modes | Writes validate the document and requested mode. Stored session matching and library statistics are scoped by mode. Per-user session ownership requires authentication. |
| Uploaded documents could exhaust host resources | PDF page and OCR render sizes are now bounded before rasterization. Ingress and worker budgets for pages, Office expansion and embedded image decoding remain open. |
| Deleted conversations could reappear | Chat deletion now calls `DELETE /conversations` for the active mode and session before clearing browser records. Workspace-wide deletion uses the same endpoint without a session ID. Server failures keep browser history available for retry; persistence tests cover failed writes and preserving the other mode. |
| Untrusted Markdown could load external images | Chat and summary Markdown suppress images. The source inspector permits only page preview URLs on the configured DocuMind API. |
| A mode switch could redirect private map excerpts | A map request now captures its privacy context and inference client before computing cluster labels. |
| Concurrent ingestion could republish private chunks | In-process document updates and uploads now reject conflicts during a privacy change. The direct PostgreSQL path refuses to confirm a purge when its store is unavailable. Shared-worker and migration coordination remains open. |

## Dependency checks

The frontend lockfile audit reported zero advisories, including development dependencies. The Python checks compared 148 installed packages reachable from the declared requirements against version-specific PyPI records. Pillow, pypdf, certifi, filelock, OAuthLib, setuptools and the OpenTelemetry family were updated. The installed packages passed the dependency consistency check.

ChromaDB 1.5.9 remained flagged under four distinct CVE identifiers. The eight returned advisory entries include aliases. PyPI listed no fixed release at review time. DocuMind uses embedded local Chroma. Reachability of each upstream issue through that configuration was not verified. Restrict access to the API and index directory, avoid importing untrusted indexes, and test the first compatible patched release on a copy of the index. [PyPI release advisory data](https://pypi.org/pypi/chromadb/1.5.9/json)

## Verification and scope

Synthetic uploads and real local Ollama inference exercised the empty library, Normal and Private document lists, per-document summaries, a follow-up summary, one selected file, citations and an authorized PDF preview. Checks also covered workspace-mode mismatches, unregistered files and browser origins. Frontend tests, the production build and backend tests were run locally.

The findings describe source behavior. Production network exposure, historical credential access, deployed database permissions and the behavior of live remote deletion were not tested. Advisory checks identify known affected versions and do not establish exploitability in this application.
