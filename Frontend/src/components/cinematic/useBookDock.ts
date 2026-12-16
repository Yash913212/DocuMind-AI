import { useLayoutEffect, type RefObject } from 'react';
import type { LeafId } from './atlasWalkthrough';
import { clamp, ramp, type CinemaMotion } from './timeline';
import { approachNote, bookScrollPose } from './bookScrollMotion';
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
    const threadTargets = new Map(Array.from(page.querySelectorAll<HTMLElement>('[data-thread-target]'),
      el => [el.dataset.threadTarget, el] as const));
    let lastStep: string | undefined;
    let frame = 0, previousRender = '';

    const host = scene.parentElement;
    const home = host?.parentElement;
    if (!host || !home) return;
    const magic = still ? null : scene.querySelector<SVGSVGElement>('.book-magic');
    let lastScroll = scrollY;
    let lastTime = 0, note = 1;
    let fadeTimer = 0;
    function fadeMagic() { magic?.removeAttribute('data-moving'); }
    for (const key of ['left', 'top', 'transform', 'width', 'height']) scene.style.removeProperty(key);

    const place = (now: number) => {
      frame = 0;
      if (document.hidden) { lastTime = 0; return; }
      const height = innerHeight;
      const scroll = scrollY;
      const jumped = Math.abs(scroll - lastScroll) > height * .6;
      const sightline = height * (innerWidth <= 800 ? .58 : .54);
      let marker = markers[0];
      let markerTop = Infinity;
      for (const candidate of markers) {
        const top = candidate.getBoundingClientRect().top;
        if (top > sightline) break;
        markerTop = top;
        marker = candidate;
      }
      const picked = page.dataset.pickedStep;
      if (picked) {
        const focused = document.activeElement?.closest<HTMLElement>('[data-atlas-step]');
        const choice = focused?.dataset.atlasStep === picked ? focused : markers.find(el => el.dataset.atlasStep === picked);
        const rect = choice?.getBoundingClientRect();
        if (choice && rect && rect.bottom > 80 && rect.top < height) {
          marker = choice;
          markerTop = rect.top;
        }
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
      // Switch only at the invisible spine. Use actual illustration bounds
      // so a heading above the illustration never becomes part of the path.
      const start = height * .92;
      const remaining = Math.max(0, document.documentElement.scrollHeight - height - scrollY);
      const end = Math.min(start - 1, Math.max(height * .32, to.top - remaining));
      const phase = chapter ? clamp((start - to.top) / (start - end)) : 0;
      const direction = Math.sign(to.left - from.left);
      const movement = bookScrollPose(dest?.name ?? 'hero', phase, {
        from: stops[index - 1]?.name ?? 'hero', compact: innerWidth <= 800, still, direction,
      });
      const t = movement.progress, flight = movement.flight;
      const progress = chapter ? clamp((height * .5 - chapter.top) / chapter.height) : 0;
      const drift = still || dest?.name === 'shelf' ? 0 : Math.sin(progress * Math.PI * 2) * t;
      const shelving = dest?.name === 'shelf';
      const travel = index === 0 ? t : Number(index > 0);
      const close = shelving ? t : 0;
      const incoming = phase >= .5;
      const { left: x, top: y, width: w, height: h } = incoming ? to : from;
      // Ease only the changing note. The hinge must follow the exact scroll
      // coordinate so rapid reversals never move a visible book across text.
      const targetNote = ramp(sightline - markerTop, -12, height * .19);
      const inView = y < height + 32 && y + h > -32;
      const immediate = !lastTime || still || jumped || !inView || !travel || close === 1;
      note = immediate ? targetNote : approachNote(note, targetNote, Math.min(34, now - lastTime));
      lastTime = now;
      if (note !== targetNote) schedule();
      const emerging = note;
      const reveal = still ? travel * (1 - close) : travel * (1 - close) * (1 - flight) * (.3 + .7 * emerging);
      const elevated = (name?: string) => Number(name === 'insight' || name === 'reading-room');
      const insight = mix(elevated(stops[index - 1]?.name), elevated(dest?.name), t);
      const leafLift = still ? 0 : (1 - emerging) * travel * (1 - close);
      const render = [id, w, h, reveal, insight, flight, travel, close, drift, leafLift,
        movement.pitch, movement.yaw, movement.roll, movement.turnProgress, movement.turnStrength].join(',');

      if (thread && innerWidth > 800) {
        const selected = page.dataset.readingStep ?? id;
        const element = threadTargets.get(selected);
        const target = element?.getBoundingClientRect();
        const column = element?.closest('.atlas-sections')?.getBoundingClientRect();
        const visible = target && target.top > 82 && target.top < height * .91 && innerWidth > 800 && reveal > .65;
        thread.style.opacity = visible ? String(reveal * .65) : '0';
        if (visible && target) {
          const sx = x + w * .52, sy = y + h * .30;
          const edge = column ?? target;
          const tx = edge.left > sx ? edge.left - 6 : edge.right + 6, ty = target.top + target.height / 2;
          const mid = (sx + tx) / 2;
          thread.setAttribute('d', `M${sx} ${sy} C${mid} ${sy},${mid} ${ty},${tx} ${ty}`);
        }
      } else if (thread) thread.style.opacity = '0';
      // Let native scrolling and sticky positioning carry the book. Moving
      // only the unmanaged portal host preserves the canvas and React tree.
      const dock = incoming && dest ? dest.aperture : source;
      if (host.parentElement !== dock) dock.appendChild(host);
      // Drive the light from distance, even when the 3D pose is unchanged.
      if (magic && inView && lastScroll !== scroll) {
        const distance = scroll / Math.max(height, 1);
        magic.style.setProperty('--trace', String(-distance * .85));
        magic.style.setProperty('--rise', Math.sin(distance * 5) * -32 + 'px');
        magic.style.setProperty('--twist', Math.sin(distance * 3) * 13 + 'deg');
        if (!magic.hasAttribute('data-moving')) magic.setAttribute('data-moving', '');
        clearTimeout(fadeTimer);
        fadeTimer = window.setTimeout(fadeMagic, 160);
      }
      lastScroll = scroll;
      if (!inView) { previousRender = ''; return; }
      if (render === previousRender) return;
      previousRender = render;
      // The scroll controller owns these presentation properties.
      // oxlint-disable-next-line react/immutability
      scene.style.setProperty('opacity', String(movement.visibility));
      scene.style.setProperty('--book-close', String(1 - travel * (1 - close) * (1 - flight * .78)));
      scene.style.setProperty('--extract', String(reveal));
      scene.style.setProperty('--book-bank', (movement.roll * 180 / Math.PI) + 'deg');
      scene.style.setProperty('--book-flight', String(flight));
      scene.style.setProperty('--book-depth', String(movement.zoom));
      // The portal is positioned imperatively between React commits.
      // oxlint-disable-next-line react/immutability
      scene.dataset.dock = !travel ? 'hero' : close === 1 ? 'shelf' : flight > .01 ? 'travel' : 'reader';
      scene.dataset.scene = (incoming ? dest : stops[index - 1])?.name ?? 'hero';
      Object.assign(motion.current, { scroll: travel, close, bank: 0, fan: movement.fan, drift, flight, reveal,
        pitch: movement.pitch, yaw: movement.yaw, roll: movement.roll, zoom: movement.zoom,
        turnProgress: movement.turnProgress, turnStrength: movement.turnStrength,
        leafLift, insight });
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
    place(performance.now());
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('wheel', releaseChoice); window.removeEventListener('touchmove', releaseChoice);
      window.removeEventListener('hashchange', releaseChoice); window.removeEventListener('keydown', keyScroll);
      mutations.disconnect(); if (thread) thread.style.opacity = '0';
      observer.disconnect(); cancelAnimationFrame(frame);
      clearTimeout(fadeTimer);
      fadeMagic();
      home.appendChild(host);
      window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule);
      for (const key of ['left', 'top', 'transform', 'width', 'height', 'opacity', '--book-close', '--book-bank', '--book-flight', '--book-depth', '--extract']) scene.style.removeProperty(key);
      delete scene.dataset.dock; delete scene.dataset.scene;
    };
  }, [slot, stage, motion, active, still, onStep]);
}
