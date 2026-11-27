import test from 'node:test';
import assert from 'node:assert/strict';
import { activityReducer, idleActivity, requestPrivacyMode } from '../src/utils/intelligenceActivity.js';

test('late receipts cannot replace the current question or revive a failed operation', () => {
  let state = activityReducer(idleActivity, { type: 'begin', id: 1, payload: { kind: 'chat', phase: 'pending' } });
  state = activityReducer(state, { type: 'begin', id: 2, payload: { kind: 'upload', phase: 'pending' } });
  assert.equal(activityReducer(state, { type: 'update', id: 1, payload: { phase: 'done' } }), state);
  state = activityReducer(state, { type: 'update', id: 2, payload: { phase: 'error' } });
  assert.equal(activityReducer(state, { type: 'update', id: 2, payload: { phase: 'done' } }), state);
});
test('a policy switch clears evidence from the previous collection', () => {
  const state = { ...idleActivity, sources: [{ document: 'private.pdf' }], detail: 'private answer' };
  const reset = activityReducer(state, { type: 'reset' });
  assert.deepEqual(reset.sources, []); assert.equal(reset.detail, undefined);
});
test('privacy mode requires a successful matching server receipt', async () => {
  for (const response of [{ ok: false, body: { mode: 'private', detail: 'Local policy unavailable' } }, { ok: true, body: { mode: 'normal' } }, { ok: true, body: {} }]) {
    await assert.rejects(requestPrivacyMode(async () => ({ ok: response.ok, json: async () => response.body }), '', 'private'));
  }
  await assert.rejects(requestPrivacyMode(async () => { throw new Error('offline'); }, '', 'private'), /offline/);
  const receipt = { mode: 'private', policy: { cloud_inference_allowed: false } };
  await assert.rejects(requestPrivacyMode(async () => { throw new TypeError('Failed to fetch'); }, '', 'private'), /check that the backend is running/i);
  assert.deepEqual(await requestPrivacyMode(async () => ({ ok: true, json: async () => receipt }), '', 'private'), receipt);
});
