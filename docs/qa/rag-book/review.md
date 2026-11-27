# RAG atlas artwork review

Completed 21 November 2026. Replaced the book's mechanical illustration with three original SVG textures: a matching RAG cover, indexing page and answering page. These are explanatory diagrams authored as editable native vector assets, with no external image or font dependencies.

The left page presents ingestion/extraction, context chunks and overlap, embedding vectors, indexing and provenance. The right page presents the query, semantic and lexical retrieval, fusion/reranking, context assembly, generation and source citations. Flow terminology was checked against the repository's ingestion and hybrid retrieval implementation.

The 3D book uses distinct left/right pages, alternating turning leaves and matching floating/tunnel sheets. Related scroll-story, workspace book, Overview and Library artwork now use the same RAG assets. The visible label is THE RAG ATLAS. Animation timings and the approved palette remain in place.

Verified the artwork directly and in rendered desktop/mobile screenshots. Five browser checks pass with no uncaught errors: full intro to retained homepage canvas; mobile display and controls; reduced-motion cover; Overview artwork; and no requests for the old mechanical page or old cover. Production build, lint and type checking pass. See results.json and screenshots in this directory. The earlier mechanical WebP files remain unused for historical preservation.

Regenerate source artwork with `python3 docs/artwork/build_rag_book.py`. Browser check: `node docs/qa/rag-book/check.cjs`, using the existing Playwright installation or `PLAYWRIGHT_PATH`. The preview runs at http://127.0.0.1:3100.
