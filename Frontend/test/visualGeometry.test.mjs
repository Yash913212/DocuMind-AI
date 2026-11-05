import assert from "node:assert/strict";
import test from "node:test";

import { createNeuralLatticePositions } from "../src/utils/neuralLattice.js";

test("generates identical neural lattice positions for identical inputs", () => {
  const first = createNeuralLatticePositions(6, 7103);
  const second = createNeuralLatticePositions(6, 7103);

  assert.deepEqual([...first], [...second]);
  assert.equal(first.length, 18);
});

test("changes the neural lattice positions when the seed changes", () => {
  const first = createNeuralLatticePositions(6, 7103);
  const second = createNeuralLatticePositions(6, 7104);

  assert.notDeepEqual([...first], [...second]);
});
