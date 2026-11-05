import assert from "node:assert/strict";
import test from "node:test";

import { deriveHealthState, readAppHealth } from "../src/utils/appHealth.js";

test("marks a fully initialized backend as ready", () => {
  const state = deriveHealthState({
    status: "ok",
    rag_initialized: true,
    ollama_available: true,
  });

  assert.deepEqual(state, {
    tone: "ready",
    label: "Workspace ready",
    detail: "Grounded retrieval is online · Local model available",
  });
});

test("marks an initializing backend as starting instead of ready", () => {
  const state = deriveHealthState({
    status: "ok",
    rag_initialized: false,
    ollama_available: false,
  });

  assert.deepEqual(state, {
    tone: "pending",
    label: "Workspace starting",
    detail: "Backend connected · Preparing document intelligence",
  });
});

test("treats malformed initialization signals as unavailable instead of ready", () => {
  const stringState = deriveHealthState({
    status: "ok",
    rag_initialized: "true",
    ollama_available: true,
  });
  const missingState = deriveHealthState({
    status: "ok",
    ollama_available: true,
  });

  const unavailable = {
    tone: "unavailable",
    label: "Workspace unavailable",
    detail: "The backend is not ready. You can keep exploring the interface.",
  };

  assert.deepEqual(stringState, unavailable);
  assert.deepEqual(missingState, unavailable);
});

test("does not claim an unavailable local model has a cloud fallback", () => {
  const state = deriveHealthState({
    status: "ok",
    rag_initialized: true,
    ollama_available: false,
  });

  assert.deepEqual(state, {
    tone: "ready",
    label: "Workspace ready",
    detail: "Grounded retrieval is online · Local model unavailable",
  });
});

test("normalizes an unsuccessful health response to an unavailable workspace", async () => {
  const state = await readAppHealth(async () => ({ ok: false }), "http://api.test");

  assert.deepEqual(state, {
    tone: "unavailable",
    label: "Workspace unavailable",
    detail: "The backend is not ready. You can keep exploring the interface.",
  });
});

test("normalizes a rejected health request to an unavailable workspace", async () => {
  const state = await readAppHealth(
    async () => {
      throw new Error("network unavailable");
    },
    "http://api.test",
  );

  assert.deepEqual(state, {
    tone: "unavailable",
    label: "Workspace unavailable",
    detail: "The backend is not ready. You can keep exploring the interface.",
  });
});
