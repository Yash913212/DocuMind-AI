import assert from "node:assert/strict";
import test from "node:test";

import { buildWorkspaceStatus } from "../src/utils/workspaceStatus.js";

test("summarizes a private workspace without claiming a starting backend is ready", () => {
  const summary = buildWorkspaceStatus({
    appHealth: {
      tone: "pending",
      label: "Workspace starting",
      detail: "Backend connected · Preparing document intelligence",
    },
    privacyMode: "private",
    documentCount: 3,
  });

  assert.deepEqual(summary, {
    modeLabel: "Private workspace",
    documentLabel: "3 documents indexed",
    ariaLabel: "Private workspace · 3 documents indexed · Workspace starting",
    health: {
      tone: "pending",
      label: "Workspace starting",
      detail: "Backend connected · Preparing document intelligence",
    },
  });
});

test("uses a neutral unavailable status when health data is absent", () => {
  const summary = buildWorkspaceStatus({
    appHealth: null,
    privacyMode: "normal",
    documentCount: 1,
  });

  assert.equal(summary.modeLabel, "Normal workspace");
  assert.equal(summary.documentLabel, "1 document indexed");
  assert.equal(summary.health.label, "Workspace unavailable");
});
