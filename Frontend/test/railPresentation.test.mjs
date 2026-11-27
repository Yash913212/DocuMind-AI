import assert from "node:assert/strict";
import test from "node:test";

import { getRailNavigationPresentation } from "../src/utils/railPresentation.js";

test("uses high-contrast silver icons for inactive rail destinations", () => {
  assert.deepEqual(getRailNavigationPresentation(false), {
    buttonClass: "bg-white/[0.035] border border-white/10 text-[#d8d8d4] hover:bg-white/[0.11] hover:text-white hover:border-white/25",
    iconClass: "text-[#d8d8d4] group-hover:text-white",
  });
});

test("keeps the signal-red active rail destination distinct from inactive destinations", () => {
  assert.deepEqual(getRailNavigationPresentation(true), {
    buttonClass: "bg-brass/15 border border-brass/70 text-brass shadow-lg shadow-brass/25",
    iconClass: "text-brass",
  });
});
