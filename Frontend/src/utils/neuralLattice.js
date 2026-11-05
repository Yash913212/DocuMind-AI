const DEFAULT_LATTICE_SEED = 7103;

function createSeededRandom(seed) {
  let state = seed >>> 0;

  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates a stable Fibonacci-sphere particle field. Keeping this pure means
 * React re-renders cannot reshuffle the scene or cause visual flicker.
 */
export function createNeuralLatticePositions(count, seed = DEFAULT_LATTICE_SEED) {
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));
  const safeSeed = Number.isFinite(Number(seed)) ? Number(seed) : DEFAULT_LATTICE_SEED;
  const random = createSeededRandom(safeSeed);
  const positions = new Float32Array(safeCount * 3);

  for (let index = 0; index < safeCount; index += 1) {
    const phi = Math.acos(-1 + (2 * index) / safeCount);
    const theta = Math.sqrt(safeCount * Math.PI) * phi;
    const radius = 2.2 + (random() - 0.5) * 0.4;
    const offset = index * 3;

    positions[offset] = radius * Math.cos(theta) * Math.sin(phi);
    positions[offset + 1] = radius * Math.sin(theta) * Math.sin(phi);
    positions[offset + 2] = radius * Math.cos(phi);
  }

  return positions;
}
