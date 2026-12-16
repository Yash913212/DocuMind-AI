// Each spread has its own resting camera angle. The hinge closes before
// the canvas changes columns, so it never travels over the copy.
const profiles = {
  hero: [0, 0], anatomy: [.08, -.10], editions: [.14, .12],
  evidence: [-.12, -.05], 'reading-room': [-.06, .10],
  insight: [-.15, -.12], workflow: [.10, .08], shelf: [0, 0],
};
const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

const smooth = t => t * t * (3 - 2 * t);

/** @param {string} name @param {number} phase
 * @param {{from?: string, compact?: boolean, still?: boolean, direction?: number}} options */
export function bookScrollPose(name, phase, { from = 'hero', compact = false, still = false, direction = 1 } = {}) {
  const n = clamp(phase);
  const incoming = n >= .5;
  const [pitch, yaw] = profiles[incoming ? name : from] || profiles.hero;
  const fold = still ? 0 : smooth(1 - Math.abs(2 * n - 1));
  const amplitude = still ? 0 : compact ? .42 : 1;
  const hinge = fold * amplitude;
  const side = (incoming ? -1 : 1) * (Math.sign(direction) || 1);
  return {
    progress: still ? Number(incoming) : smooth(n),
    flight: fold,
    visibility: still ? 1 : smooth(clamp(Math.abs(2 * n - 1) * 4)),
    pitch: pitch * amplitude - .36 * hinge,
    yaw: yaw * amplitude + side * .72 * hinge,
    roll: side * .045 * hinge,
    fan: .32 * hinge,
    zoom: -.07 * hinge,
    turnProgress: still ? 0 : n, turnStrength: .52 * amplitude,
  };
}

export function pageCascade(progress, index, strength) {
  const phase = clamp((progress - .08 - index * .09) / .60);
  return phase === 0 || phase === 1 ? 0 : Math.sin(Math.PI * phase) ** 2 * strength;
}
