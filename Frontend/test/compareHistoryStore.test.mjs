import assert from "node:assert/strict";
import test from "node:test";
import {
  clearCompareHistory,
  deleteCompareEntry,
  loadCompareHistory,
  saveCompareEntry,
} from "../src/utils/compareHistoryStore.js";

function installMemoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
  };
}

test("compareHistoryStore saves, isolates by privacyMode, deletes, and clears entries", () => {
  installMemoryStorage();

  const { entry: normalEntry, entries: normalList } = saveCompareEntry({
    doc_a: "manual_v1.pdf",
    doc_b: "manual_v2.pdf",
    privacyMode: "normal",
    result: {
      aligned_sections: 12,
      summary: "Updated pressure thresholds.",
      similarities: [{ category: "value", item: "Rated Voltage", shared_value: "480 V" }],
      changes: [{ topic: "Max Pressure", severity: "critical", impact: "Raised to 16 bar" }],
    },
  });

  assert.ok(normalEntry?.id);
  assert.equal(normalEntry.similarities.length, 1);
  assert.equal(normalList.length, 1);
  assert.equal(loadCompareHistory("private").length, 0);

  const { entry: privateEntry } = saveCompareEntry({
    doc_a: "secret_v1.pdf",
    doc_b: "secret_v2.pdf",
    privacyMode: "private",
    result: {
      aligned_sections: 4,
      summary: "Private spec revision.",
      changes: [],
    },
  });

  assert.ok(privateEntry?.id);
  assert.equal(loadCompareHistory("normal").length, 1);
  assert.equal(loadCompareHistory("private").length, 1);

  const afterDelete = deleteCompareEntry(normalEntry.id, "normal");
  assert.equal(afterDelete.length, 0);
  assert.equal(loadCompareHistory("private").length, 1);

  saveCompareEntry({
    doc_a: "a.pdf",
    doc_b: "b.pdf",
    privacyMode: "normal",
    result: { aligned_sections: 1, summary: "Test", changes: [] },
  });
  assert.equal(loadCompareHistory("normal").length, 1);

  clearCompareHistory("normal");
  assert.equal(loadCompareHistory("normal").length, 0);
  assert.equal(loadCompareHistory("private").length, 1);
});

test("saves source contents, unmatched passages and coverage in the correct workspace", () => {
  installMemoryStorage();
  const result = {
    comparison_version: 2, relationship: 'different', summary: 'No matching content.',
    content_a: [{ content: 'An orchard harvest.', page: 1 }],
    content_b: [{ content: 'Turbine maintenance.', page: 3 }],
    only_a: [{ content: 'An orchard harvest.', page: 1 }],
    only_b: [{ content: 'Turbine maintenance.', page: 3 }],
    passages_a: 1, passages_b: 1, coverage_note: 'All indexed passages.',
  };
  saveCompareEntry({ doc_a: 'first.pdf', doc_b: 'second.pdf', privacyMode: 'private', result });
  const saved = loadCompareHistory('private')[0];
  for (const key of Object.keys(result)) assert.deepEqual(saved[key], result[key]);
  assert.deepEqual(loadCompareHistory('normal'), []);
});

test("does not pretend a comparison was saved when browser storage is full", () => {
  installMemoryStorage();
  saveCompareEntry({ doc_a: 'old.pdf', doc_b: 'other.pdf', result: { summary: 'Previous result' } });
  const previous = loadCompareHistory('normal');
  globalThis.localStorage.setItem = () => { throw new Error('Quota exceeded'); };
  const saved = saveCompareEntry({ doc_a: 'new.pdf', doc_b: 'other.pdf', result: { summary: 'New result' } });
  assert.equal(saved.entry, null);
  assert.deepEqual(saved.entries, previous);
  assert.deepEqual(loadCompareHistory('normal'), previous);
});
