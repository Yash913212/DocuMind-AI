import test from 'node:test';
import assert from 'node:assert/strict';
import { copyText } from '../src/utils/clipboard.js';

test('copy completes only after the clipboard confirms the write', async () => {
  let confirm;
  let completed = false;
  const pending = copyText('answer', { writeText(text) {
    assert.equal(text, 'answer');
    return new Promise(resolve => { confirm = resolve; });
  } }).then(() => { completed = true; });
  await Promise.resolve();
  assert.equal(completed, false);
  confirm();
  await pending;
  assert.equal(completed, true);
});

test('denied clipboard permission returns an actionable error', async () => {
  await assert.rejects(copyText('answer', { writeText: async () => { throw new Error('NotAllowedError'); } }), /Allow clipboard access/);
});

test('unavailable clipboard returns an actionable error', async () => {
  await assert.rejects(copyText('answer', null), /copy it manually/);
});
