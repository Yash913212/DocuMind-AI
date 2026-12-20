import test from "node:test";
import assert from "node:assert/strict";
import { renderAdvice, frameStats } from "../src/utils/atlasNavigation.js";

test("automatic quality responds to sustained loss, not isolated stalls", () => {
  assert.equal(renderAdvice([1500, ...Array(50).fill(16)], false), null);
  assert.equal(renderAdvice([1000, 1000], false), null);
  assert.equal(renderAdvice(Array(40).fill(40), false), "light");
  assert.equal(renderAdvice(Array(40).fill(40), true), null);
  assert.equal(renderAdvice(Array(20).fill(80), true), "manual");
  assert.equal(renderAdvice([1000, 1000, 1000], true), "manual");
  assert.equal(frameStats([1000, 1000, 1000]).fps, 1);
});
