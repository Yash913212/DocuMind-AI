// Each spread has its own resting camera angle. The hinge closes before
// the canvas changes columns, so it never travels over the copy.
const profiles = {
  hero: [0, 0], anatomy: [.08, -.10], editions: [.14, .12],
  evidence: [-.12, -.05], 'reading-room': [-.06, .10],
  insight: [-.15, -.12], workflow: [.10, .08], shelf: [0, 0],
};
const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

// Zero velocity and acceleration at each resting pose, in either direction.
const smooth = t => t * t * t * (10 + t * (6 * t - 15));

/** Interpolate the displayed rectangle without reallocating the WebGL buffer.
 * @param {number} width @param {number} height
 * @param {{left:number,top:number,width:number,height:number}} slot
 * @param {number} progress */
export function dockTransform(width, height, slot, progress) {
  const p = smooth(clamp(progress));
  const w = width + (slot.width - width) * p;
  const h = height + (slot.height - height) * p;
  return {
    transform: `translate3d(${slot.left * p}px,${slot.top * p}px,0) scale(${w / width},${h / height})`,
    aspect: w / h,
  };
}

/** Time-based easing for the note reveal, independent of the display refresh rate.
 * @param {number} value @param {number} target @param {number} elapsedMs */
export function approachNote(value, target, elapsedMs) {
  const gap = (target - value) * Math.exp(-Math.max(0, elapsedMs) / 68);
  return Math.abs(gap) < .001 ? target : target - gap;
}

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

/** Find the last marker above the sightline without reading every DOM rect.
 * @param {number} count @param {number} line @param {(index:number) => number} readTop */
export function readingIndex(count, line, readTop) {
  let start = 0, end = count;
  while (start < end) {
    const mid = (start + end) >>> 1;
    if (readTop(mid) <= line) start = mid + 1;
    else end = mid;
  }
  return start - 1;
}

export function pageCascade(progress, index, strength) {
  const phase = clamp((progress - .08 - index * .09) / .60);
  return phase === 0 || phase === 1 ? 0 : Math.sin(Math.PI * phase) ** 2 * strength;
}
