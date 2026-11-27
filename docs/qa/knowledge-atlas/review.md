# Knowledge atlas redesign — 16 November 2026

The target was the existing Knowledge Map & Graph section. The new design uses an engineering atlas: explicit entity cards arranged by type, directed connection paths, and a source dossier. It preserves the approved silver/charcoal/red identity and the existing service contracts.

## Visual review

1. **Previous graph — weak hierarchy and recovery.** The current-run [before screenshot](before.png) shows a small floating control panel, a distant empty-state message, and disconnected type filters. The graph is not useful while the backend is unavailable.
2. **Connection atlas — redesigned.** The [offline view](offline-desktop.png) explains the missing connection and offers retry/library actions. The [populated fixture](populated-desktop-fixture.png) shows only API-returned nodes and edges, searchable entity types, zoom controls, and the selected source. Long relationships route beneath intermediate cards so they are not mistaken for connections to those cards.
3. **Source exploration — working.** Selection exposes the actual document/page/details supplied by the backend. Related entities have labeled incoming/outgoing relationships and append to an exploration trail. Filters can be cleared to reveal a selected entity hidden from the current diagram. [Mobile source dossier](dossier-mobile-fixture.png).
4. **Alternative views — retained.** The [entity index](index-fixture.png) supports native keyboard navigation; the [3D graph](spatial-fixture.png) mounts only after activation. Embedding clusters have their own controls and explain that semantic proximity does not establish a factual relationship.
5. **Mobile and empty state — verified.** [Mobile atlas](populated-mobile-fixture.png) scrolls within its field without widening the page. Mobile defaults to a readable diagram scale. [Private empty collection](empty-private-mobile.png) does not show the preceding collection's entities.

## Motion and data behavior

Selected paths animate in the direction of their relationship. Cards enter progressively; a faint scan moves across the field. Global pause and reduced-motion preferences suppress this decoration. Requests are aborted when replaced, on unmount and on collection changes. Refresh clears old selection, hover data and trail. Embedding data refreshes after document updates as well.

## Verification

- Production build, lint and type checking pass; 29 existing tests pass.
- [Browser results](results.json): 13 checks, zero uncaught exceptions. Coverage includes search, type filtering, zoom/reset, source inspection, direction-aware navigation, exploration trail, manual motion pause, index, on-demand WebGL, embedding controls, mobile overflow, failed refresh and an empty private collection.
- Populated screenshots and behavior checks use browser-only fixture responses. No sample entities or documents are added to the product or backend.
- The local backend remains unavailable. Live extraction and model-generated graph quality are not verified by these interface checks.
- This is targeted visual and interaction verification, not an accessibility certification or performance benchmark on large graphs.

## Connected Page logo

A new image-generated logo is applied through the shared DocuMind logo component, public navigation/footer, chat and browser metadata. The symbol combines the initial D with an open book and a signal-red forward bookmark. The project asset is `Frontend/public/assets/brand/documind-connected-page.png`; it has a transparent background and is supplied as a PNG, not an editable vector. The rejected glowing ball motif is absent.
