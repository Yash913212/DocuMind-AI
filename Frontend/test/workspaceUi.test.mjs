import assert from "node:assert/strict";
import test from "node:test";

import { getSourcePresentation } from "../src/utils/sourcePresentation.js";

test("enables page preview for a document source with a positive page number", () => {
  assert.deepEqual(
    getSourcePresentation({
      document: "Hydraulic_Manual.pdf",
      page_number: 7,
      chunk_type: "table",
    }),
    {
      kind: "document",
      canPreviewPage: true,
      locationLabel: "Page 7",
      actionLabel: "Inspect Page 7 in Hydraulic_Manual.pdf",
    },
  );
});

test("does not offer a page preview for an external reference even when it has a page-like value", () => {
  const presentation = getSourcePresentation({
    document: "Web: Pump safety guidance",
    page_number: 3,
    chunk_type: "text",
  });

  assert.equal(presentation.kind, "reference");
  assert.equal(presentation.canPreviewPage, false);
  assert.equal(presentation.locationLabel, "External reference");
});

test("does not offer a page preview when a document source has no positive page number", () => {
  const presentation = getSourcePresentation({
    document: "Checklist.docx",
    page_number: null,
    source_anchor: "Paragraph 12",
  });

  assert.equal(presentation.canPreviewPage, false);
  assert.equal(presentation.locationLabel, "Paragraph 12");
});
