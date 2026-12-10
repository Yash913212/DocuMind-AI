import assert from "node:assert/strict";
import test from "node:test";

import { shouldRenderAtmosphere } from "../src/utils/motionPreferences.js";

test("workspace pause removes the decorative atmosphere even after startup", () => {
  assert.equal(shouldRenderAtmosphere({ isShellReady: true, reduceMotion: false, paused: true }), false);
  assert.equal(shouldRenderAtmosphere({ isShellReady: true, reduceMotion: false, paused: false }), true);
});

test("does not render decorative atmosphere before the shell is ready", () => {
  assert.equal(
    shouldRenderAtmosphere({ isShellReady: false, reduceMotion: false }),
    false,
  );
});

test("does not render decorative atmosphere when reduced motion is requested", () => {
  assert.equal(
    shouldRenderAtmosphere({ isShellReady: true, reduceMotion: true }),
    false,
  );
});

test("renders decorative atmosphere only after a motion-safe shell is ready", () => {
  assert.equal(
    shouldRenderAtmosphere({ isShellReady: true, reduceMotion: false }),
    true,
  );
});
