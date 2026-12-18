import test from "node:test";
import assert from "node:assert/strict";
import { GROUP_SIZE, indexLinks, indexNodes, layoutGroup, searchNodes, groupFor, nextMatch, frameStats } from "../src/utils/atlasNavigation.js";

const nodes = Array.from({ length: 601 }, (_, id) => ({
  id, type: id % 2 ? "component" : "warning", label: "Entity " + id,
  document: "Pump.pdf", details: id === 578 ? "Overheat" : "Standard",
}));
const links = indexLinks([{ source: 0, target: 600 }, { source: 600, target: 0 },
  { source: 1, target: 1 }, { source: 1, target: "missing" }]);
const index = indexNodes(nodes, links);

test("large groups keep neighbors close without duplicates, even with broken links", () => {
  const all = searchNodes(index, "all", "");
  assert.equal(all.length, 601);
  assert.deepEqual(new Set(all), new Set(nodes));
  assert.equal(all[1].id, 600);
  assert.equal(groupFor(all, 599), 10);
  assert.equal(groupFor(all, all[GROUP_SIZE].id), 1);
  assert.equal(groupFor(all, "unknown"), 0);
  assert.equal(groupFor(all, 0), 0);
});

test("full search, type filters and wraparound remain independent of rendered group", () => {
  assert.deepEqual(searchNodes(index, "all", " HEAT "), [nodes[578]]);
  assert.deepEqual(searchNodes(index, "component", "heat"), []);
  const hits = searchNodes(index, "component", "pUMP");
  assert.equal(hits.length, 300);
  assert.equal(nextMatch(hits, hits.at(-1).id, false), hits[0]);
  assert.equal(nextMatch(hits, hits[0].id, true), hits.at(-1));
  assert.equal(nextMatch(hits, null, false), hits[0]);
  assert.equal(nextMatch([], null, false), undefined);
});

test("frame stats include slow frames and use elapsed time", () => {
  assert.deepEqual(frameStats([10, 10, 15, 45]), { fps: 50, p95: 45, slow: 25 });
  assert.equal(frameStats([]), null);
});

test("each group uses the whole scene and its node IDs remain searchable", () => {
  const group = layoutGroup(nodes.slice(420, 480), links);
  assert.deepEqual(group.map(n => n.id), nodes.slice(420, 480).map(n => n.id));
  for (const axis of ["x", "y", "z"]) {
    const values = group.map(n => n[axis]);
    assert.ok(Math.max(...values) - Math.min(...values) > 1.8);
  }
  assert.ok(layoutGroup(nodes.slice(0, 5), links).every(n => Number.isFinite(n.x)));
});
