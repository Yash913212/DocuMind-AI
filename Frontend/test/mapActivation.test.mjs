import assert from "node:assert/strict";
import test from "node:test";

import { shouldMountInteractiveMap } from "../src/utils/mapActivation.js";

test("defers WebGL map mounting until the operator activates the graph", () => {
  assert.equal(shouldMountInteractiveMap(false), false);
  assert.equal(shouldMountInteractiveMap(true), true);
});
