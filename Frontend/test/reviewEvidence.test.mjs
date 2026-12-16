import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingSentence, evidenceLabel, comparisonReport } from '../src/utils/reviewEvidence.js';
import { getSourcePresentation } from '../src/utils/sourcePresentation.js';

test('highlight only the repeated sentence in the source', () => {
  const text = 'First reading. నీటి పంపు ఒత్తిడి 25 బార్. Last reading.';
  assert.equal(matchingSentence(text, 'నీటి పంపు ఒత్తిడి 25 బార్. [1]'), 'నీటి పంపు ఒత్తిడి 25 బార్.');
  assert.equal(matchingSentence(text, 'నీటి పంపు ఒత్తిడి 35 బార్.'), '');
});

test('a citation warning takes precedence over a source count', () => {
  assert.equal(evidenceLabel({sources: []}), 'No sources returned');
  assert.equal(evidenceLabel({content: '> Citation check: review', sources: [{}]}), 'Check citation references');
  assert.equal(getSourcePresentation({document:'text.docx',page_number:1}).canPreviewPage, false);
});

test('print includes unmatched content and all findings beyond the first screen', () => {
  const report = comparisonReport({doc_a:'A', doc_b:'B', only_b:[{content:'Added row'}],
    changes:Array.from({ length: 12 }, (_, n) => ({old_value: 'before', new_value: 'value ' + n}))});
  assert.match(report, /value 11/);
  assert.match(report, /Only in B\n\nAdded row/);
});
