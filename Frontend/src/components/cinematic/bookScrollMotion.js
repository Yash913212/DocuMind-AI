// Scroll position owns the entire pose: reversing or jumping never queues animations.
const neutral = { lift: 0, sway: 0, pitch: 0, yaw: 0, roll: 0, fan: 0, turn: 0, restPitch: 0, restYaw: 0, dolly: 0 };
const profiles = {
  hero: neutral,
  anatomy: { ...neutral, lift: .13, sway: -.035, pitch: .32, yaw: -.45, roll: -.12, fan: .32, turn: .65, restPitch: .08, restYaw: -.10, dolly: .04 },
  editions: { ...neutral, lift: .19, sway: .045, pitch: -.18, yaw: .72, roll: .15, fan: .95, turn: 1, restPitch: .14, restYaw: .12, dolly: -.035 },
  evidence: { ...neutral, lift: .07, sway: -.025, pitch: .38, yaw: -.28, roll: -.06, fan: .20, turn: .45, restPitch: -.12, restYaw: -.05, dolly: -.04 },
  'reading-room': { ...neutral, lift: .12, sway: .035, pitch: -.24, yaw: .42, roll: -.13, fan: .5, turn: .75, restPitch: -.06, restYaw: .10, dolly: .05 },
  insight: { ...neutral, lift: .18, sway: -.045, pitch: .22, yaw: -.6, roll: .14, fan: .85, turn: 1, restPitch: -.15, restYaw: -.12, dolly: .055 },
  workflow: { ...neutral, lift: .11, sway: .035, pitch: -.16, yaw: .58, roll: -.12, fan: .95, turn: 1, restPitch: .10, restYaw: .08, dolly: .025 },
  shelf: { ...neutral, lift: .055, sway: -.025, pitch: .30, yaw: -.40, roll: .08, fan: .16, turn: .35, dolly: .035 },
};
const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
const mix = (a, b, t) => a + (b - a) * t;

/** @param {string} name @param {number} phase
 * @param {{from?: string, compact?: boolean, still?: boolean, direction?: number}} options */
export function bookScrollPose(name, phase, { from = 'hero', compact = false, still = false, direction = 1 } = {}) {
  const target = profiles[name] || profiles.anatomy;
  const source = profiles[from] || neutral;
  const n = clamp(phase);
  const t = still ? Number(n >= .5) : n * n * n * (n * (n * 6 - 15) + 10);
  const pulse = still || t === 0 || t === 1 ? 0 : Math.sin(Math.PI * t) ** 2;
  const amplitude = still ? 0 : compact ? .42 : 1;
  return {
    progress: t, flight: pulse,
    lift: target.lift * pulse * amplitude,
    sway: target.sway * Math.sin(t * Math.PI * 2) * pulse * amplitude,
    pitch: (mix(source.restPitch, target.restPitch, t) + target.pitch * pulse) * amplitude,
    yaw: (mix(source.restYaw, target.restYaw, t) + target.yaw * pulse * (Math.sign(direction) || 1)) * amplitude,
    roll: target.roll * pulse * amplitude,
    fan: target.fan * pulse * amplitude,
    zoom: -target.dolly * pulse * amplitude,
    turnProgress: still ? 0 : t, turnStrength: target.turn * amplitude,
  };
}

export function pageCascade(progress, index, strength) {
  const phase = clamp((progress - .08 - index * .09) / .60);
  return phase === 0 || phase === 1 ? 0 : Math.sin(Math.PI * phase) ** 2 * strength;
}
