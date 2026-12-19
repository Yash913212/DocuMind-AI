import { test } from "node:test";
import assert from "node:assert/strict";
import { workspaceRead } from "../src/utils/workspaceRead.js";

const stalled = signal => new Promise((_, reject) => {
  signal.throwIfAborted();
  signal.addEventListener("abort", () => reject(signal.reason), { once: true });
});

test("a stalled body times out and permits retry with the same scope", async t => {
  const { signal } = new AbortController();
  const read = t.mock.method(globalThis, "fetch", async (_, options) => ({
    ok: true, json: () => stalled(options.signal),
  }));
  await assert.rejects(workspaceRead("/documents", signal, 10), /too long/);
  assert.equal(signal.aborted, false);
  read.mock.mockImplementation(async () => Response.json([]));
  assert.deepEqual((await workspaceRead("/documents", signal)).data, []);
});

test("navigation cancels a pending fetch without reporting a timeout", async t => {
  const scope = new AbortController();
  t.mock.method(globalThis, "fetch", (_, options) => stalled(options.signal));
  const pending = workspaceRead("/map", scope.signal);
  scope.abort();
  await assert.rejects(pending, { name: "AbortError" });
});

test("a restricted response never reads or renders a body", async t => {
  t.mock.method(globalThis, "fetch", async () => ({ ok: false, status: 403 }));
  const { response, data } = await workspaceRead("/map", new AbortController().signal);
  assert.equal(response.status, 403);
  assert.equal(data, null);
});
