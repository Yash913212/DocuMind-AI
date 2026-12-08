import test from 'node:test';
import assert from 'node:assert/strict';
import { readOptionalStorage, writeOptionalStorage } from '../src/utils/optionalStorage.js';

test('blocked browser storage does not crash preference reads or writes', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    assert.equal(readOptionalStorage('localStorage', 'themeMode'), null);
    assert.equal(writeOptionalStorage('localStorage', 'themeMode', 'dark'), false);
  } finally { delete globalThis.localStorage; }
});

test('quota errors do not prevent navigation hint cleanup', () => {
  globalThis.sessionStorage = { getItem: () => 'nlp', setItem() { throw new Error('QuotaExceededError'); }, removeItem() {} };
  try {
    assert.equal(readOptionalStorage('sessionStorage', 'lab'), 'nlp');
    assert.equal(writeOptionalStorage('sessionStorage', 'lab', 'rag'), false);
    assert.equal(writeOptionalStorage('sessionStorage', 'lab', null), true);
  } finally { delete globalThis.sessionStorage; }
});
