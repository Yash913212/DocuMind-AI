import test from "node:test";
import assert from "node:assert/strict";
import { renderAdvice, frameStats, focusLayout, indexLinks, neighborhood, separateClusters } from "../src/utils/atlasNavigation.js";

test("automatic quality responds to sustained loss, not isolated stalls", () => {
  assert.equal(renderAdvice([1500, ...Array(50).fill(16)], false), null);
  assert.equal(renderAdvice([1000, 1000], false), null);
  assert.equal(renderAdvice(Array(40).fill(40), false), "light");
  assert.equal(renderAdvice(Array(40).fill(40), true), null);
  assert.equal(renderAdvice(Array(20).fill(80), true), "manual");
  assert.equal(renderAdvice([1000, 1000, 1000], true), "manual");
  assert.equal(frameStats([1000, 1000, 1000]).fps, 1);
});


test("focused groups retain the hub and include distant incoming and outgoing links", () => {
  const entries = Array.from({ length: 82 }, (_, id) => ({ id }));
  const nodes = Object.fromEntries(entries.map(n => [n.id, n]));
  const links = indexLinks(entries.slice(1, 81).map(n => n.id % 2 ? {source:0, target:n.id} : {source:n.id, target:0}));
  const first = neighborhood(nodes, links, 0);
  const second = neighborhood(nodes, links, 0, 1);
  assert.equal(first.length, 60);
  assert.equal(second.length, 22);
  assert.equal(second[0], first[0]);
  assert.equal(new Set([...first,...second]).size, 81);
  assert.deepEqual(neighborhood(nodes, links, "missing"), []);
});

test("separate cluster layout preserves identities and separates overlapping points", () => {
  const points = Array.from({length:50}, (_, id) => ({ id, x:0, y:0, z:0, cluster:id%4 }));
  const view = separateClusters(points);
  assert.deepEqual(view.map(p => p.id), points.map(p => p.id));
  assert.equal(new Set(view.map(p => [p.x,p.y,p.z].join())).size, 50);
  assert.ok(points.every(p => !p.x && !p.y && !p.z));
  assert.deepEqual(separateClusters([]), []);
});

test("focus centers the anchor and keeps all 59 neighbors in view", () => {
  for (const count of [2, 4, 11, 12, 31, 32, 60]) {
    const [center, ...neighbors] = focusLayout(Array.from({ length: count }, (_, id) => ({ id })));
    assert.deepEqual(center, { id: 0, x: 0, y: 0, z: 0 });
    assert.ok(neighbors.every(n => Math.hypot(n.x, n.y, n.z) < 1.4));
    assert.equal(new Set(neighbors.map(n => [n.x,n.y].join())).size, count - 1);
  }
});
