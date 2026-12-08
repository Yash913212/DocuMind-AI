import { useLayoutEffect, type RefObject } from 'react';
import type { LeafId } from './atlasWalkthrough';
import { clamp, ramp, type CinemaMotion } from './timeline';

// Arc height in viewport units, banking angle multiplier, and how far the loose leaves fan.
const crossings: Record<string, [number, number, number]> = {
  anatomy: [.08, .62, .05], editions: [.16, .75, .78], evidence: [.045, 1.4, .12],
  'reading-room': [.14, -.4, .1], insight: [.18, -.65, .35], workflow: [.09, 1, .9], shelf: [.035, .45, .03],
};
const mix = (a: number, b: number, n: number) => a + (b - a) * n;

export function useBookDock(
  slot: RefObject<HTMLDivElement | null>, stage: RefObject<HTMLDivElement | null>,
  motion: RefObject<CinemaMotion>, active: boolean, still: boolean, onStep: (step: LeafId) => void,
) {
  useLayoutEffect(() => {
    const origin = slot.current, scene = stage.current;
    const page = origin?.closest<HTMLElement>('.landing');
    const ending = page?.querySelector<HTMLElement>('.atlas-ending');
    const shelf = ending?.querySelector<HTMLElement>('.atlas-shelf');
    if (active || !page || !origin || !scene || !ending || !shelf) return;
    const stops = Array.from(page.querySelectorAll<HTMLElement>('[data-camera-stop]')).map(chapter => ({
      anchor: chapter, aperture: chapter.querySelector<HTMLElement>('.atlas-aperture')!,
      name: chapter.dataset.cameraStop!,
    }));
    stops.push({ anchor: ending, aperture: shelf, name: 'shelf' });
    const markers = Array.from(page.querySelectorAll<HTMLElement>('[data-atlas-step]'));
    const thread = page.querySelector<SVGPathElement>('.living-thread path');
    let lastStep: string | undefined;
    let frame = 0, previous = '';

    const place = () => {
      frame = 0;
      if (document.hidden) return;
      const height = innerHeight;
      const sightline = height * (innerWidth <= 800 ? .58 : .54);
      let marker = markers[0];
      for (const candidate of markers) {
        if (candidate.getBoundingClientRect().top > sightline) break;
        marker = candidate;
      }
      const picked = page.dataset.pickedStep;
      if (picked) {
        const focused = document.activeElement?.closest<HTMLElement>('[data-atlas-step]');
        const choice = focused?.dataset.atlasStep === picked ? focused : markers.find(el => el.dataset.atlasStep === picked);
        const rect = choice?.getBoundingClientRect();
        if (choice && rect && rect.bottom > 80 && rect.top < height) marker = choice;
        else delete page.dataset.pickedStep;
      }
      const id = marker.dataset.atlasStep as LeafId;
      if (lastStep !== id) { lastStep = id; onStep(id); }

      // Walk backwards so a hash jump or a fast scroll needs no intermediate frames.
      let index = stops.length - 1;
      while (index >= 0 && stops[index].anchor.getBoundingClientRect().top > height * .92) index--;
      const dest = stops[index];
      const source = index > 0 ? stops[index - 1].aperture : origin;
      const from = source.getBoundingClientRect();
      const to = dest?.aperture.getBoundingClientRect() ?? from;
      const chapter = dest?.anchor.getBoundingClientRect();
      const phase = chapter ? ramp(height - chapter.top, height * .08, height * .83) : 0;
      const t = still ? Number(phase >= .5) : phase;
      const flight = still ? 0 : Math.sin(Math.PI * t);
      const [lift, bank, fan] = crossings[dest?.name ?? 'anatomy'];
      const direction = Math.sign(to.left - from.left);
      const progress = chapter ? clamp((height * .5 - chapter.top) / chapter.height) : 0;
      const drift = still || dest?.name === 'shelf' ? 0 : Math.sin(progress * Math.PI * 2) * t;
      const shelving = dest?.name === 'shelf';
      const travel = index === 0 ? t : Number(index > 0);
      const close = shelving ? t : 0;
      const aperture = (key: 'left' | 'top' | 'width' | 'height') => mix(from[key], to[key], t);
      const x = aperture('left'), y = aperture('top') - flight * Math.min(140, height * lift);
      const w = aperture('width'), h = aperture('height');
      const emerging = ramp(sightline - marker.getBoundingClientRect().top, -12, height * .19);
      const reveal = still ? travel * (1 - close) : travel * (1 - close) * (1 - flight) * (.3 + .7 * emerging);
      const elevated = (name?: string) => Number(name === 'insight' || name === 'reading-room');
      const insight = mix(elevated(stops[index - 1]?.name), elevated(dest?.name), t);
      const pose = [reveal, insight, id, x, y, w, h, flight, direction, travel, close, drift].join(',');
      if (thread) {
        const selected = page.dataset.readingStep ?? id;
        const target = page.querySelector<HTMLElement>('[data-thread-target="' + selected + '"]')?.getBoundingClientRect();
        const visible = target && target.top > 82 && target.top < height * .91 && innerWidth > 800 && reveal > .65;
        thread.style.opacity = visible ? String(reveal * .65) : '0';
        if (visible && target) {
          const sx = x + w * .52, sy = y + h * .30;
          const tx = target.left > sx ? target.left : target.right, ty = target.top + target.height / 2;
          const mid = (sx + tx) / 2;
          thread.setAttribute('d', `M${sx} ${sy} C${mid} ${sy},${mid} ${ty},${tx} ${ty}`);
        }
      }
      if (pose === previous) return;
      previous = pose;
      // Only this controller writes the portal's screen coordinates and scene pose.
      // oxlint-disable-next-line react/immutability
      scene.style.setProperty('left', '0px');
      scene.style.setProperty('top', '0px');
      scene.style.setProperty('transform', `translate3d(${x}px, ${y}px, 0)`);
      scene.style.setProperty('width', w + 'px');
      scene.style.setProperty('height', h + 'px');
      scene.style.setProperty('--book-close', String(1 - travel * (1 - close)));
      scene.style.setProperty('--extract', String(reveal));
      scene.style.setProperty('--book-bank', (direction * flight * 13 + drift * 2) + 'deg');
      // The portal is positioned imperatively between React commits.
      // oxlint-disable-next-line react/immutability
      scene.dataset.dock = !travel ? 'hero' : close === 1 ? 'shelf' : flight > .01 ? 'travel' : 'reader';
      scene.dataset.scene = dest?.name ?? 'hero';
      Object.assign(motion.current, { scroll: travel, close, bank: direction * flight * bank, fan: flight * fan, drift, flight, reveal, leafLift: still ? 0 : (1 - emerging) * travel * (1 - close), insight });
      motion.current.invalidate?.();
    };
    function schedule() { if (!frame) frame = requestAnimationFrame(place); }
    const observer = new ResizeObserver(schedule);
    observer.observe(page); observer.observe(origin);
    stops.forEach(({ anchor, aperture }) => { observer.observe(anchor); observer.observe(aperture); });
    function releaseChoice() { if (page?.dataset.pickedStep) { delete page.dataset.pickedStep; schedule(); } }
    function keyScroll(event: KeyboardEvent) {
      if (['PageDown','PageUp','Home','End','ArrowDown','ArrowUp',' '].includes(event.key)) releaseChoice();
    }
    window.addEventListener('wheel', releaseChoice, { passive: true });
    window.addEventListener('touchmove', releaseChoice, { passive: true });
    window.addEventListener('hashchange', releaseChoice);
    window.addEventListener('keydown', keyScroll);
    const mutations = new MutationObserver(schedule);
    mutations.observe(page, { attributes: true, attributeFilter: ['data-picked-step','data-reading-step', 'aria-pressed'], subtree: true });
    place();
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('wheel', releaseChoice); window.removeEventListener('touchmove', releaseChoice);
      window.removeEventListener('hashchange', releaseChoice); window.removeEventListener('keydown', keyScroll);
      mutations.disconnect(); if (thread) thread.style.opacity = '0';
      observer.disconnect(); cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule);
      for (const key of ['left', 'top', 'transform', 'width', 'height', '--book-close', '--book-bank', '--extract']) scene.style.removeProperty(key);
      delete scene.dataset.dock; delete scene.dataset.scene;
    };
  }, [slot, stage, motion, active, still, onStep]);
}
