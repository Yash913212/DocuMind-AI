'use client';
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import gsap from 'gsap';
import { createPortal } from 'react-dom';
import { BookExhibit } from './BookExhibit';
import { BookMagic } from './BookMagic';
import type { LeafId, ReadingState, AtlasLeaf } from './atlasWalkthrough';
import { useBookDock } from './useBookDock';
import { dockTransform } from './bookScrollMotion';
import { ArrowUpRight, Pause, Play, RotateCcw, Volume2, VolumeX, BookOpen, X } from 'lucide-react';
import { ASSETS, CHAPTERS, INTRO_DURATION, ramp, type CinemaMotion } from './timeline';
import { StudioDialog } from '../StudioDialog';
import './cinematic-book.css';
const BookScene = lazy(() => import('./BookScene'));
const SESSION_KEY = 'documind-book-intro-v1';

class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const atlasPages = [
  { label: 'Indexing', title: 'From pages to passages.', text: 'DocuMind extracts the text, tables, and figures, then indexes smaller passages with their page references.', image: ASSETS[1], alt: 'Flowchart of document extraction, chunking, embedding, and indexing.' },
  { label: 'Retrieval', title: 'From question to citation.', text: 'The question retrieves relevant passages. The model uses that context to compose an answer and point back to the source.', image: ASSETS[2], alt: 'Flowchart of a query retrieving passages and generating a cited answer.' },
];

type Mode = 'loading' | 'playing' | 'settled' | 'fallback';
export default function BookExperience({ presentation, host, step, reading, onStep, leaf: guideLeaf, onActiveChange, paused: sitePaused }: { presentation?: boolean; host: HTMLDivElement | null; step: LeafId; reading: ReadingState; onStep: (step: LeafId) => void; leaf: AtlasLeaf; onActiveChange: (active: boolean) => void; paused: boolean }) {
  const slot = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), hud = useRef<HTMLDivElement>(null), skipButton = useRef<HTMLButtonElement>(null);
  const motion = useRef<CinemaMotion>({ time: 0, scroll: 0, close: 0, flight: 0, reveal: 0, leafLift: 0, insight: 0, bank: 0, fan: 0, drift: 0 });
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const [mode, setMode] = useState<Mode>(presentation ? 'settled' : 'loading');
  const [images, setImages] = useState<HTMLImageElement[]>([]);
  const [loaded, setLoaded] = useState(0), [rendererReady, setRendererReady] = useState(false);
  const [chapter, setChapter] = useState(0), [paused, setPaused] = useState(false), [sound, setSound] = useState(false);
  const [compact, setCompact] = useState(false), [pageVisible, setPageVisible] = useState(true), [reduced, setReduced] = useState(false);
  const [lightweight, setLightweight] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [folio, setFolio] = useState(0);
  const leaf = atlasPages[folio];
  const [reason, setReason] = useState('');
  const active = mode === 'loading' || mode === 'playing';

  const finish = useCallback((fallback = false) => {
    timeline.current?.kill(); timeline.current = null;
    motion.current.time = INTRO_DURATION;
    delete motion.current.dockAspect;
    motion.current.invalidate?.();
    setPaused(false); setMode(fallback ? 'fallback' : 'settled'); onActiveChange(false);
    try { sessionStorage.setItem(SESSION_KEY, 'seen'); } catch { /* Storage may be unavailable in private browsers. */ }
    void audio.current?.suspend(); setSound(false);
  }, [onActiveChange]);
  const unavailable = useCallback(() => { setReason('A quiet view of the atlas.'); finish(true); }, [finish]);
  const ready = useCallback(() => setRendererReady(true), []);

  useBookDock(slot, stage, motion, active || !host, reduced || sitePaused || lightweight, onStep);
  useLayoutEffect(() => {
    if (!active) slot.current?.closest('.landing')?.querySelector<HTMLElement>('.hero-copy')?.style.removeProperty('--intro-reveal');
  }, [active]);

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const constrained = media.matches || Boolean(connection?.saveData) || (navigator.hardwareConcurrency || 8) <= 2;
    // Synchronize browser-only preferences after hydration.
    // oxlint-disable-next-line react/set-state-in-effect
    setReduced(constrained); setCompact(innerWidth <= 800 || (navigator.hardwareConcurrency || 4) <= 4);
    const change = () => { setReduced(media.matches); if (media.matches) { setReason('Reduced motion is enabled.'); finish(true); } };
    media.addEventListener('change', change);
    const resize = () => setCompact(innerWidth <= 800 || (navigator.hardwareConcurrency || 4) <= 4);
    window.addEventListener('resize', resize);
    let disposed = false;
    if (constrained) { setReason('A quieter experience, by preference.'); finish(true); }
    else {
      let seen = false;
      try { seen = sessionStorage.getItem(SESSION_KEY) === 'seen'; } catch { /* Use the intro without storage. */ }
      if (presentation || seen || (location.hash && location.hash !== '#home')) finish();
      else onActiveChange(true);
      const probe = document.createElement('canvas');
      const context = probe.getContext('webgl2');
      if (!context) unavailable();
      else {
        context.getExtension('WEBGL_lose_context')?.loseContext();
        let count = 0;
        Promise.all(ASSETS.map(src => new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image(); image.onload = () => { if (!disposed) setLoaded(++count); resolve(image); }; image.onerror = reject; image.src = src;
        }))).then(result => { if (!disposed) setImages(result); }).catch(() => { if (!disposed) unavailable(); });
      }
    }
    return () => { disposed = true; media.removeEventListener('change', change); window.removeEventListener('resize', resize); };
  }, [finish, unavailable, onActiveChange, presentation]);

  useEffect(() => {
    if (mode !== 'loading') return;
    const timeout = window.setTimeout(unavailable, 18000);
    return () => window.clearTimeout(timeout);
  }, [mode, unavailable]);

  useEffect(() => {
    if (!active) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    skipButton.current?.focus({ preventScroll: true });
    // An intentional scroll is also a way out of the intro, including asset loading.
    // Do not take over subsequent wheel events or trackpad momentum.
    let leaving = false;
    let touchStart: number | undefined;
    const leaveOnScroll = () => {
      if (leaving) return;
      leaving = true;
      finish();
    };
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.defaultPrevented && event.deltaY > (event.deltaMode === 0 ? 3 : 0)) leaveOnScroll();
    };
    const start = (event: TouchEvent) => { touchStart = event.touches.length === 1 ? event.touches[0].clientY : undefined; };
    const swipe = (event: TouchEvent) => {
      if (touchStart !== undefined && event.touches.length === 1 && touchStart - event.touches[0].clientY > 24) leaveOnScroll();
    };
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', swipe, { passive: true });
    const keydown = (event: KeyboardEvent) => {
      if (['Escape', 'PageDown', 'End', 'ArrowDown'].includes(event.key)) leaveOnScroll();
      if (event.key === 'Tab') {
        const elements = Array.from(hud.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || []);
        const first = elements[0], last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', swipe);
      document.body.style.overflow = oldOverflow;
      document.removeEventListener('keydown', keydown);
      requestAnimationFrame(() => document.getElementById('hero-title')?.focus({ preventScroll: true }));
    };
  }, [active, finish]);

  useEffect(() => {
    if (mode !== 'loading' || !rendererReady || images.length !== ASSETS.length) return;
    // Start only after asynchronous assets and the first renderer frame are ready.
    // oxlint-disable-next-line react/set-state-in-effect
    setMode('playing');
    const state = motion.current;
    let previousChapter = -1;
    const captions = hud.current?.querySelectorAll<HTMLElement>('.cinema-caption');
    const chapterItems = hud.current?.querySelectorAll<HTMLElement>('.cinema-chapters li');
    const track = hud.current?.querySelector<HTMLElement>('.cinema-track i');
    const heroCopy = slot.current?.closest('.landing')?.querySelector<HTMLElement>('.hero-copy');
    let bounds: DOMRect | undefined;
    let screenWidth = 0, screenHeight = 0;
    state.time = 0;
    const animation = gsap.timeline({ onComplete: () => finish() });
    timeline.current = animation;
    animation.to(state, { time: INTRO_DURATION, duration: 7.8, ease: 'none', onUpdate: () => {
      const t = state.time;
      // Read before HUD writes. The target stays fixed while intro scrolling is locked.
      if (t >= 17.8 && stage.current && slot.current) {
        if (!bounds || screenWidth !== innerWidth || screenHeight !== innerHeight) {
          bounds = slot.current.getBoundingClientRect();
          screenWidth = innerWidth; screenHeight = innerHeight;
        }
        const dock = dockTransform(screenWidth, screenHeight, bounds, (t - 17.8) / (INTRO_DURATION - 17.8));
        stage.current.style.transform = dock.transform;
        state.dockAspect = dock.aspect;
        heroCopy?.style.setProperty('--intro-reveal', String(ramp(t, 18, 19.6)));
      }
      let index = 0; CHAPTERS.forEach((item, i) => { if (t >= item.at) index = i; }); if (index !== previousChapter) { previousChapter = index; setChapter(index); }
      if (hud.current) {
        if (track) track.style.transform = `scaleX(${t / INTRO_DURATION})`;
        hud.current.style.setProperty('--hud-exit', String(ramp(t, 18, 19.8)));
        hud.current.style.setProperty('--controls-exit', String(ramp(t, 17.4, 18)));
        captions?.forEach((caption, i) => {
          const start = CHAPTERS[i].at;
          const end = CHAPTERS[i + 1]?.at ?? 18.4;
          const enter = ramp(t, start + .12, start + .85);
          const leave = ramp(t, end - .55, end + .05);
          caption.style.opacity = String(enter * (1 - leave));
          caption.style.transform = `translate3d(0,${(1 - enter) * 14 - leave * 10}px,0)`;
        });
        chapterItems?.forEach((item, i) => {
          item.style.setProperty('--chapter-progress', String(ramp(t, CHAPTERS[i].at, CHAPTERS[i + 1]?.at ?? INTRO_DURATION)));
        });
      }
      state.invalidate?.();
    } });
    // The timeline is owned until finish/unmount; changing mode must not kill it.
  }, [mode, rendererReady, images.length, finish]);

  useEffect(() => {
    const sync = () => {
      const hidden = document.hidden;
      setPageVisible(!hidden);
      if (paused || sitePaused || hidden) { timeline.current?.pause(); void audio.current?.suspend(); }
      else { timeline.current?.resume(); if (sound) void audio.current?.resume(); }
    };
    sync(); document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [paused, sitePaused, sound, mode]);
  useEffect(() => () => { timeline.current?.kill(); void audio.current?.close(); }, []);

  const replay = () => {
    if (reduced || sitePaused || mode === 'fallback') return;
    Object.assign(motion.current, { pitch: 0, yaw: 0, roll: 0, zoom: 0, turnProgress: 0, turnStrength: 0 });
    window.scrollTo({ top: 0, behavior: 'instant' });
    stage.current?.style.removeProperty('transform');
    motion.current.time = 0; motion.current.scroll = 0; motion.current.close = 0; motion.current.leafLift = 0; motion.current.reveal = 0; motion.current.insight = 0; motion.current.flight = 0; motion.current.bank = 0; motion.current.fan = 0; motion.current.drift = 0; motion.current.invalidate?.(); setChapter(0); setPaused(false); setMode('loading'); onActiveChange(true);
  };
  const toggleSound = async () => {
    if (!audio.current) {
      const context = new AudioContext();
      for (const [frequency, level] of [[55, .026], [82.4, .012], [110, .006]]) {
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.type = 'sine'; oscillator.frequency.value = frequency; gain.gain.value = level;
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start();
      }
      audio.current = context;
    }
    if (sound) await audio.current.suspend(); else await audio.current.resume();
    setSound(!sound);
  };
  return <div className="book-slot" ref={slot} aria-label="Animated RAG atlas">
    {host && createPortal(<div ref={stage} className={`book-stage ${active ? 'book-stage-intro' : 'book-stage-docked'}`} aria-hidden="true">
      <div className="book-atmosphere" />
      {!active && !sitePaused && !reduced && !lightweight && <BookMagic />}
      {!lightweight && images.length === ASSETS.length && mode !== 'fallback' && <SceneBoundary onError={unavailable}><Suspense fallback={null}><BookScene settled={!active} step={step} still={reduced || sitePaused || !pageVisible} leaf={guideLeaf} motion={motion} images={images} onReady={ready} onError={unavailable} compact={compact} active={pageVisible && !paused && !sitePaused && mode === 'playing'} /></Suspense></SceneBoundary>}
      {(lightweight || mode === 'fallback' || (!rendererReady && !active)) && <div className="atlas-static"><div className="atlas-paperbook"><div className="atlas-static-spread"><img src={ASSETS[1]} alt="" /><div><small>{guideLeaf.chapter}</small><strong>{guideLeaf.title}</strong><p>{guideLeaf.note}</p></div></div><img className="atlas-static-cover" src={ASSETS[0]} alt="" /></div></div>}
      {!active && <BookExhibit step={step} reading={reading} paused={sitePaused || lightweight} />}
      <div className="book-stage-grid" />
    </div>, host)}
    {active && <div className={`cinema-hud ${paused ? "cinema-is-paused" : ""}`} ref={hud} role="dialog" aria-modal="true" aria-label="Beyond the pages cinematic introduction">
      <div className="cinema-vignette" aria-hidden="true" /><div className="cinema-frame" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="cinema-top"><span>DOCUMIND <b>AI</b><small>AN ATLAS OF INTELLIGENCE</small></span><div className="cinema-controls"><button onClick={() => setPaused(!paused)} disabled={mode === 'loading'} aria-label={paused ? 'Resume introduction' : 'Pause introduction'}>{paused ? <Play size={14} /> : <Pause size={14} />}</button><button onClick={() => void toggleSound()} aria-pressed={sound} aria-label={sound ? 'Mute atmosphere' : 'Enable atmosphere'}>{sound ? <Volume2 size={15} /> : <VolumeX size={15} />}</button><button ref={skipButton} className="cinema-skip" onClick={() => finish()}>Skip intro <ArrowUpRight size={14} /></button></div></div>
      {mode === 'loading' && <div className="cinema-loading"><span>Opening the atlas</span><p>{loaded < ASSETS.length ? `${Math.round(loaded / ASSETS.length * 100)}% of artwork loaded` : 'Preparing the first frame'}</p></div>}
      <div className="cinema-captions">{CHAPTERS.map((item, i) => <div className="cinema-caption" key={item.label} aria-hidden={chapter !== i}>
        <span>{item.label}</span><h2>{item.title}</h2><p>{item.detail}</p>
      </div>)}</div>
      <ol className="cinema-chapters" aria-label="Introduction chapters">{CHAPTERS.map((item, i) => <li key={item.label} aria-current={chapter === i ? 'step' : undefined}><span>{item.label.split(' / ')[1]}</span><i /></li>)}</ol>
      <div className="cinema-bottom"><span>{mode === 'loading' ? loaded < ASSETS.length ? `LOADING BOOK ARTWORK · ${Math.round(loaded / ASSETS.length * 100)}%` : 'PREPARING THE ATLAS' : paused ? 'EXPERIENCE PAUSED' : 'BEYOND THE PAGES'}</span><span>{String(chapter + 1).padStart(2, '0')} / {String(CHAPTERS.length).padStart(2, '0')}</span></div>
      <div className="cinema-track"><i /></div>
    </div>}
    {!active && <><div className="book-slot-label"><span>THE RAG ATLAS</span><span>VOL. 01</span></div><div className="book-slot-bottom"><button className="atlas-read" aria-haspopup="dialog" onClick={() => setReaderOpen(true)}><BookOpen size={15} />Read the atlas</button>{reason && <span className="sr-only">{reason}</span>}{mode !== 'fallback' && <button aria-pressed={lightweight} onClick={() => setLightweight(value => !value)}>{lightweight ? 'Restore 3D' : 'Lightweight view'}</button>}{mode !== 'fallback' && !lightweight && <button onClick={replay} disabled={sitePaused} title={sitePaused ? "Enable motion to replay" : undefined}><RotateCcw size={12} /> {sitePaused ? "Motion paused" : "Replay experience"}</button>}</div></>}
    <StudioDialog open={readerOpen} onClose={() => setReaderOpen(false)} labelledBy="atlas-reader-title" className="atlas-reader">
      <header><h2 id="atlas-reader-title">The RAG atlas</h2><button aria-label="Close atlas" onClick={() => setReaderOpen(false)}><X size={20} /></button></header>
      <div className="atlas-spread">
        <div className="atlas-plate"><img key={leaf.image} src={leaf.image} alt={leaf.alt} /></div>
        <div className="atlas-notes">
          <div className="atlas-tabs" role="group" aria-label="Choose an atlas page">
            {atlasPages.map((page, i) => <button key={page.label} aria-pressed={folio === i} onClick={() => setFolio(i)}>{page.label}</button>)}
          </div>
          <div key={leaf.label} aria-live="polite"><h3>{leaf.title}</h3><p>{leaf.text}</p></div>
          <a href={leaf.image} target="_blank" rel="noreferrer">View full-size diagram <ArrowUpRight size={16} /></a>
        </div>
      </div>
    </StudioDialog>
    <noscript><style>{'.book-stage-intro,.cinema-hud{display:none}.book-slot{background:#2a2a2a url(/assets/book/rag-cover.svg) center/contain no-repeat}'}</style></noscript>
  </div>;
}
