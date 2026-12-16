export const INTRO_DURATION = 20;
export const ASSETS = ['/assets/book/rag-cover.svg', '/assets/book/rag-index-page.svg', '/assets/book/rag-answer-page.svg'] as const;
export const CHAPTERS = [
  { at: 0, label: '01 / THE VOID', title: 'Every document holds a universe.', detail: 'A world of knowledge. Waiting to awaken.' },
  { at: 3, label: '02 / THE GATEWAY', title: 'Beyond the surface.', detail: 'Engineering intelligence, unlocked.' },
  { at: 6, label: '03 / THE AWAKENING', title: 'Knowledge awakens.', detail: 'Every diagram. Every table. Every connection.' },
  { at: 10.5, label: '04 / THE DESCENT', title: 'Enter the intelligence.', detail: 'From printed lines to a connected universe.' },
  { at: 16, label: '05 / THE DISCOVERY', title: 'Intelligence begins.', detail: 'Your next discovery begins here.' },
];
export type CinemaMotion = { time: number; scroll: number; close: number; flight: number; reveal: number; leafLift: number; insight: number; bank: number; fan: number; drift: number;
  dockAspect?: number; pitch?: number; yaw?: number; roll?: number; zoom?: number; turnProgress?: number; turnStrength?: number; invalidate?: () => void };
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function ramp(time: number, start: number, end: number) {
  const n = clamp((time - start) / (end - start));
  return n * n * (3 - 2 * n);
}

// During the last shot the atlas returns to its cover. The first scroll opens it
// from that exact pose, including when the visitor skips the intro.
export function coverAngle(motion: CinemaMotion) {
  return ramp(motion.time, 3.2, 6.4) * (1 - ramp(motion.time, 16, 18.5) * (1 - motion.scroll))
    * (1 - motion.close) * (1 - motion.flight * .78);
}
