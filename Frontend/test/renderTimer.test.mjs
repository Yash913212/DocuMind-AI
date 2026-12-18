import assert from "node:assert/strict";
import { test } from "node:test";
import { Timer } from "three";
import adaptFiberClock from "../fiber-timer-loader.cjs";
import { buildWorkspaceStatus } from "../src/utils/workspaceStatus.js";

test("only Fiber's clock constructor is replaced, without filtering warnings", () => {
  for (const namespace of ["THREE", "THREE__namespace"]) {
    const source = `clock: new ${namespace}.Clock(), other: new ${namespace}.Mesh()`;
    const adapted = adaptFiberClock(source);
    assert.ok(adapted.includes(`new ${namespace}.Timer()`));
    assert.ok(!adapted.includes(".Clock()"));
    assert.ok(adapted.includes(`new ${namespace}.Mesh()`));
  }
});

test("renderer timer supports auto-start, manual frames, stop and restart", () => {
  const clock = adaptFiberClock.createFrameClock(new Timer());
  assert.equal(clock.getDelta(), 0);
  assert.equal(clock.running, true);
  clock.elapsedTime = 2;
  assert.ok(clock.getElapsedTime() >= 2);
  clock.stop();
  assert.equal(clock.getDelta(), 0);
  assert.equal(clock.running, false);
  clock.start();
  assert.equal(clock.elapsedTime, 0);
  assert.ok(Number.isFinite(clock.getDelta()));
});

test("a loading document count is distinct from an unavailable library", () => {
  assert.equal(buildWorkspaceStatus({ loading: true }).documentLabel, "Loading documents");
  assert.equal(buildWorkspaceStatus({ loading: false }).documentLabel, "Document count unavailable");
});
