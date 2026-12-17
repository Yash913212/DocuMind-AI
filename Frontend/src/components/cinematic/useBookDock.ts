import { useLayoutEffect, type RefObject } from 'react';
import type { LeafId } from './atlasWalkthrough';
import { clamp, ramp, type CinemaMotion } from './timeline';
import { approachNote, bookScrollPose, readingIndex } from './bookScrollMotion';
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
    // Evidence cards mount on demand and the selected diagram node can change.
    let threadTarget: HTMLElement | null = null;
    let threadColumn: HTMLElement | null = null;
    let targetKey = '';
    let previousPath = '';
    let previousOpacity = '';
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
      const current = readingIndex(markers.length, sightline, i => markers[i].getBoundingClientRect().top);
      let marker = markers[Math.max(0, current)];
      let markerTop = current < 0 ? Infinity : marker.getBoundingClientRect().top;
      const picked = page.dataset.pickedStep;
      if (picked) {
        const focused = document.activeElement?.closest<HTMLElement>('[data-atlas-step]');
        const choice = focused?.dataset.atlasStep === picked ? focused : markers.find(el => el.dataset.atlasStep === picked);
        const rect = choice?.getBoundingClientRect();
        if (choice && rect && rect.bottom > 80 && rect.top < height) {
          marker = choice;
          markerTop = rect.top;
        }
        // A focused destination may still be outside the viewport during a
        // long jump. Manual input releases the pick via releaseChoice.
        else if (!choice || choice !== focused) delete page.dataset.pickedStep;
      }
      const id = marker.dataset.atlasStep as LeafId;
      if (lastStep !== id) { lastStep = id; onStep(id); }

      const index = readingIndex(stops.length, height * .92, i => stops[i].anchor.getBoundingClientRect().top);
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

      if (thread) {
        let opacity = '0';
        if (inView && innerWidth > 800 && reveal > .65) {
          const selected = page.dataset.readingStep ?? id;
          if (selected !== targetKey || (threadTarget && !threadTarget.isConnected)) {
            targetKey = selected;
            threadTarget = page.querySelector<HTMLElement>('[data-thread-target="' + selected + '"]');
            threadColumn = threadTarget?.closest<HTMLElement>('.atlas-sections') ?? null;
          }
          const target = threadTarget?.getBoundingClientRect();
          if (target && target.top > 82 && target.top < height * .91) {
            const edge = threadColumn?.getBoundingClientRect() ?? target;
            const sx = x + w * .52, sy = y + h * .30;
            const tx = edge.left > sx ? edge.left - 6 : edge.right + 6, ty = target.top + target.height / 2;
            const mid = (sx + tx) / 2;
            // Round to device-independent pixels to skip subpixel path repaints at rest.
            const path = 'M' + [sx, sy].map(Math.round).join(' ') + ' C' +
              [mid, sy, mid, ty, tx, ty].map(Math.round).join(' ');
            if (previousPath !== path) { thread.setAttribute('d', path); previousPath = path; }
            opacity = (reveal * .65).toFixed(2);
          }
        }
        if (opacity !== previousOpacity) { thread.style.opacity = opacity; previousOpacity = opacity; }
      }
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
    const mutations = new MutationObserver(() => {
      targetKey = '';
      schedule();
    });
    mutations.observe(page, { attributes: true, attributeFilter: ['data-picked-step','data-reading-step','data-thread-target','aria-pressed','aria-selected','open'], subtree: true });
    place(performance.now());
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (thread) thread.style.opacity = '0';
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('wheel', releaseChoice); window.removeEventListener('touchmove', releaseChoice);
      window.removeEventListener('hashchange', releaseChoice); window.removeEventListener('keydown', keyScroll);
      mutations.disconnect();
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
