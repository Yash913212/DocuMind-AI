'use client';

import { useCallback, useMemo, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, ArrowRight, ArrowDown, FileText, Graph, Quotes, ShieldCheck, Plus, Cube, GitDiff, X } from '@phosphor-icons/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { DocuMindLogo } from '../DocuMindLogo';
import BookExperience from '../cinematic/BookExperience';
import { workspaceHref } from '../../utils/workspaceRoutes';
import KnowledgeStory from '../cinematic/KnowledgeStory';
import { evidenceExamples as examples } from '../../data/evidenceExamples';
import { CitationTrace } from '../CitationTrace';
import { AtlasChapter } from '../cinematic/AtlasGuide';
import { connections, missingEvidence, selectedLeaf, type LeafId, type ReadingState } from '../cinematic/atlasWalkthrough';
import './cinematic-hero.css';
import './atlas-walkthrough.css';
import './scroll-choreography.css';

const workspace = '/workspace/documents';
const fullNavigation = [{ href: '#intelligence', label: 'The intelligence' }, { href: '#architecture', label: 'Architecture' }, { href: '#workflow', label: 'Workflow' }, { href: '#questions', label: 'Questions' }];
const faqs = [
  ['What can I upload?', 'Upload PDF, DOCX, XLSX, PPTX, TXT, Markdown, CSV, JPG, PNG or WebP files. The default limit is 50 MB per file. Choose Telugu + English for mixed scans.'],
  ['Can I verify an answer against the original document?', 'Yes. Retrieved answers include source citations. Open a citation in the workspace to inspect the corresponding source, including PDF page previews and highlighted sentences repeated in the answer. Always check the original document before acting on critical information.'],
  ['Does it understand diagrams and tables?', 'The ingestion pipeline extracts table structure and uses the configured vision model to interpret figures and diagrams. Results depend on document quality and model availability; complex drawings still need engineering review.'],
  ['Can I compare two revisions?', 'The comparison workspace aligns document sections and surfaces changed text and numerical values. Upload both versions, select the documents, and inspect the changes alongside their source references.'],
  ['How does private mode work?', 'Private mode is designed to route inference to local Ollama and retrieval to local ChromaDB. It requires the local models and services to be installed. Confirm the active backend configuration before processing confidential material; this is not operating system network isolation.'],
  ['What do I need to get started?', 'Open the workspace, make sure the FastAPI backend and your configured models are running, and add a document to the library. This self hosted project has no signup or payment screen. The examples on this page are illustrative and do not require a running backend.'],
];

function Mark({ className = '' }: { className?: string }) {
  return <DocuMindLogo size={32} className={className} />;
}
function Brand() { return <a href="/" className="brand title-2" aria-label="DocuMind AI home"><Mark />DocuMind<span className="caption-3">AI</span></a>; }
function CTA({ className = '' }: { className?: string }) { return <a className={`primary-button button-md ${className}`} href={workspace}><span>Open workspace</span><ArrowUpRight size={20} /></a>; }
function Eyebrow({ children, number }: { children: ReactNode; number: string }) { return <div className="section-eyebrow caption-3"><span className="section-number">{number}</span>{children}</div>; }

function Blueprint({ className = '' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 400 260" fill="none" aria-hidden="true"><g stroke="currentColor" strokeWidth=".8"><path d="M75 60h250v140H75zM55 130h290M200 30v200" strokeDasharray="4 5" /><circle cx="200" cy="130" r="77" /><circle cx="200" cy="130" r="63" /><circle cx="200" cy="130" r="42" /><circle cx="200" cy="130" r="27" />{Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return <circle key={i} cx={200 + Math.cos(a) * 53} cy={130 + Math.sin(a) * 53} r="5" />; })}<path d="M90 45h220M90 39v12m220-12v12M340 60v140m-6-140h12m-12 140h12M111 214h178" /></g><g fill="currentColor"><circle cx="200" cy="130" r="2" /><circle cx="90" cy="45" r="2" /><circle cx="310" cy="45" r="2" /></g></svg>;
}

function EvidenceDemo({ selected, setSelected, onInspect }: { onInspect: () => void; selected: number; setSelected: (index: number) => void }) {
  const [sourceOpen, setSourceOpen] = useState(true);
  const sourcePanel = useRef<HTMLElement>(null);
  const citationButton = useRef<HTMLButtonElement>(null);
  const showSource = () => {
    setSourceOpen(true); onInspect();
    sourcePanel.current?.focus({ preventScroll: true });
    sourcePanel.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };
  const current = examples[selected] ?? examples[0];
  const missing = selected === examples.length;
  const topics = [...examples.map(example => example.label), 'Missing evidence'];
  return <div className="evidence-demo" data-atlas-step="example" data-reveal>
    <div className="demo-toolbar"><div className="window-dots" aria-hidden="true"><i /><i /><i /></div><span className="caption-4">DocuMind / Evidence workspace</span><span className="demo-indicator caption-5">Illustrative example</span></div>
    <div className="demo-body"><div className="demo-conversation">
      <div className="demo-tabs" role="tablist" aria-label="Explore example questions">{topics.map((label, i) => <button key={label} role="tab" id={`example-tab-${i}`} aria-selected={selected === i} aria-controls="example-panel" tabIndex={selected === i ? 0 : -1} className="caption-4" onClick={() => { setSelected(i); setSourceOpen(true); }} onKeyDown={e => { if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) { e.preventDefault(); const next = e.key === 'Home' ? 0 : e.key === 'End' ? topics.length - 1 : (selected + (e.key === 'ArrowRight' ? 1 : -1) + topics.length) % topics.length; setSelected(next); setSourceOpen(true); document.getElementById(`example-tab-${next}`)?.focus(); } }}>{label}</button>)}</div>
      <div id="example-panel" role="tabpanel" aria-labelledby={`example-tab-${selected}`} tabIndex={0}>
        <p className="demo-question title-3">{missing ? missingEvidence.question : current.question}</p>
        <div className="answer-brand caption-3"><Mark /> DocuMind <span>{missing ? 'EVIDENCE GAP' : 'GROUNDED RESPONSE'}</span></div>
        <p className="demo-answer body-3" key={selected}>{missing ? missingEvidence.answer : current.answer}</p>
        {!missing && <><button ref={citationButton} className="citation caption-3" aria-label={`View pump manual, page ${current.page}`} aria-controls="source-preview" onClick={showSource}><FileText size={15} /> 01 · Pump manual · p. {current.page}<ArrowUpRight size={14} /></button>
        <CitationTrace selected={selected} /></>}
      </div>
      <div className="demo-input caption-4"><span>Explore your own documents in the workspace</span><a href={workspace} aria-label="Open document workspace"><ArrowUpRight size={20} /></a></div>
    </div><aside ref={sourcePanel} tabIndex={-1} id="source-preview" className={`source-preview ${sourceOpen ? '' : 'source-closed'}`} aria-label="Illustrative source document">
      {missing ? <div className="source-empty"><FileText size={28} /><p>No supporting page in this sample.</p></div> : sourceOpen ? <><div className="source-header caption-4"><span><FileText size={15} /> Source inspector</span><button aria-label="Close source inspector" onClick={() => { setSourceOpen(false); citationButton.current?.focus(); }}><X size={16} /></button></div><div key={current.page} className={'source-paper' + (sourceOpen ? ' paper-scan' : '')}><div className="paper-kicker caption-5">TECHNICAL DOCUMENTATION</div><h3 className="title-3">{current.source}</h3><p className="caption-5">Centrifugal pump / Series CP</p><Blueprint className="source-blueprint" /><div className="source-highlight" data-thread-target="example"><div className="caption-3">{current.detail}</div><strong className="heading-4">{current.value}</strong><span className="caption-5">{current.note}</span></div><div className="source-table">{current.lines.map((line, i) => <div key={line} className="caption-5"><span>{line}</span><span>{current.values[i]}</span></div>)}</div><div className="paper-page caption-5">ENGINEERING MANUAL <span>{current.page}</span></div></div></> : <div className="source-empty"><FileText size={32} /><p className="title-3">Evidence is one click away.</p><button className="text-link button-sm" onClick={showSource}>Open the source <ArrowUpRight size={16} /></button></div>}
    </aside></div>
  </div>;
}

function RevisionDemo({ changes, setChanges }: { changes: boolean; setChanges: (value: boolean) => void }) {
  return <div className="revision-demo"><div className="revision-top caption-4"><span><GitDiff size={16} /> Revision comparison</span><button role="switch" aria-checked={changes} aria-label="Highlight revision changes" onClick={() => setChanges(!changes)} className="diff-switch" data-thread-target="revision"><span className="caption-5">Highlight changes</span><i className={changes ? 'is-on' : ''} /></button></div><div className="revision-columns"><div><span className="caption-5">REVISION A</span><p className="caption-4">Operating temperature</p><strong className={`heading-3 ${changes ? 'old-value' : ''}`}>80°C</strong><p className="caption-5">Section 4.2 / Page 18</p></div><ArrowRight size={22} /><div><span className="caption-5">REVISION B</span><p className="caption-4">Operating temperature</p><strong className={`heading-3 ${changes ? 'new-value' : ''}`}>90°C</strong><p className="caption-5">Section 4.2 / Page 19</p></div></div><div className="revision-note caption-5"><span className="status-dot" />Illustrative comparison · Inspect both sources</div></div>;
}

function KnowledgeVisual({ selected, onSelect }: { selected: number; onSelect: (index: number) => void }) {
  return <div className="knowledge-visual living-network" data-node={selected}><svg aria-hidden="true" viewBox="0 0 520 280" fill="none"><g stroke="#555" strokeWidth="1">{[[70,75,250,137],[125,228,250,137],[250,137,420,65],[250,137,430,222],[70,75,125,228],[420,65,430,222],[250,137,270,30],[250,137,284,255],[125,228,430,222],[70,75,420,65]].map((l,i) => <path key={i} data-linked={selected === 2 ? i < 4 : i === [0, 2, -1, 3][selected]} d={`M${l[0]} ${l[1]}L${l[2]} ${l[3]}`} />)}</g><circle cx="250" cy="137" r="54" stroke="#E10600" strokeOpacity=".2" /><circle cx="250" cy="137" r="37" fill="#272727" stroke="#E10600" /><path d="m238 132 12-7 12 7v14l-12 7-12-7v-14Zm0 0 12 7 12-7m-12 7v14" stroke="#E10600" strokeWidth="1.5" />{[[70,75],[125,228],[420,65],[430,222],[270,30],[284,255]].map(([x,y],i) => <g key={i}><circle cx={x} cy={y} r={i < 4 ? 8 : 4} fill="#a5a5a5" /><circle cx={x} cy={y} r={i < 4 ? 15 : 10} stroke="#555" /></g>)}</svg>{connections.map((node, i) => <button type="button" key={node.label} className={`node-label node-${i+1} caption-5`} aria-pressed={selected === i} data-thread-target={selected === i ? "connections" : undefined} onClick={() => onSelect(i)}>{node.label}</button>)}</div>;
}

const demoSteps = [
  ['library', 'Choose a source', 'Upload a document or open an indexed file.'],
  ['chat', 'Verify the answer', 'Ask about a value and open its cited passage.'],
  ['compare', 'Compare two revisions', 'Check matching passages and changed values side by side.'],
  ['map', 'Explore the map', 'Select a file and follow a connection back to the source.'],
];

export default function LandingPage({ presentation = false }: { presentation?: boolean }) {
  const navigation = presentation
    ? [{ href: '#intelligence', label: 'Sample answer' }, { href: '#demo', label: 'Live demo' }]
    : fullNavigation;
  const root = useRef<HTMLDivElement>(null);
  const [reading, setReading] = useState<ReadingState>({ format: 0, layer: 0, example: 0, node: 0, question: null, highlights: true, faq: null, inspecting: false });
  const scrollEngine = useRef<Lenis | null>(null);
  const [step, setStep] = useState<LeafId>('structure');
  const select = (id: LeafId, change: Partial<ReadingState>) => {
    // Expanding an answer can move the browser's scroll anchor while it is being read.
    if (root.current) root.current.dataset.pickedStep = id;
    setReading(previous => ({ ...previous, ...change }));
    setStep(id);
  };
  const [stageHost, setStageHost] = useState<HTMLDivElement | null>(null);
  // The portal target can move between spreads without remounting WebGL.
  const stageRoot = useCallback((root: HTMLDivElement | null) => {
    if (!root) return;
    const host = document.createElement('div');
    root.appendChild(host);
    setStageHost(host);
    return () => host.remove();
  }, []);

  const leaf = useMemo(() => selectedLeaf(step, reading), [step, reading]);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const [cinemaActive, setCinemaActive] = useState(false);
  const jumpToLeaf = (id: LeafId) => {
    const page = root.current;
    // A section and its first card may share a step. Prefer the specific card.
    const marker = page?.querySelector<HTMLElement>('article[data-atlas-step="' + id + '"]')
      ?? page?.querySelector<HTMLElement>('[data-atlas-step="' + id + '"]');
    if (!page || !marker) return;
    const offset = Math.max(105, Math.round(window.innerHeight * .18));
    const instant = paused || matchMedia('(prefers-reduced-motion: reduce)').matches;
    marker.tabIndex = -1;
    marker.focus({ preventScroll: true });
    page.dataset.pickedStep = id;
    const top = marker.getBoundingClientRect().top + window.scrollY - offset;
    if (scrollEngine.current && !instant) {
      scrollEngine.current.scrollTo(top, { duration: .55, lerp: 0 });
    } else {
      window.scrollTo({ top, behavior: instant ? 'instant' : 'smooth' });
    }
  };
  const presentedCinema = useRef(false);
  const revealedElements = useRef(new WeakSet<Element>());
  const onCinemaActive = useCallback((active: boolean) => setCinemaActive(active), []);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (['chat', 'library', 'compare', 'map', 'study'].includes(hash)) window.location.replace(workspaceHref(hash));
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    menuPanel.current?.querySelector<HTMLAnchorElement>('a')?.focus();
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape') { setMenuOpen(false); menuButton.current?.focus(); }
      if (e.key === 'Tab') {
        const elements = [menuButton.current, ...Array.from(menuPanel.current?.querySelectorAll<HTMLElement>('a, button') || [])].filter(Boolean) as HTMLElement[];
        const first = elements[0], last = elements[elements.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    const media = window.matchMedia('(min-width: 801px)');
    const closeOnDesktop = () => { if (media.matches) setMenuOpen(false); };
    media.addEventListener('change', closeOnDesktop); document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', keydown); media.removeEventListener('change', closeOnDesktop); };
  }, [menuOpen]);

  useEffect(() => {
    if (cinemaActive) { presentedCinema.current = true; return; }
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    const sections = root.current?.querySelectorAll<HTMLElement>('section[id]') || [];
    const sectionObserver = new IntersectionObserver(entries => { entries.forEach(entry => { if (entry.isIntersecting) setActiveSection(entry.target.id); }); }, { rootMargin: '-20% 0px -50% 0px' });
    sections.forEach(section => sectionObserver.observe(section));
    mm.add({ motion: '(prefers-reduced-motion: no-preference)', desktop: '(min-width: 801px) and (hover: hover) and (pointer: fine)' }, media => {
      if (paused || !media.conditions?.motion) return;
      const page = root.current;
      if (!page) return;
      const desktop = Boolean(media.conditions?.desktop) && (navigator.hardwareConcurrency || 8) > 2;
      // Touch uses native scrolling. Desktop interpolation shares GSAP's ticker.
      // Time-correct interpolation follows continuous wheel input without
      // restarting a long easing curve for each new wheel event.
      const lenis = desktop && !presentation ? new Lenis({ lerp: .13, anchors: true, smoothWheel: true,
        prevent: node => Boolean(node.closest('dialog, [role="dialog"], .mobile-menu')) }) : null;
      scrollEngine.current = lenis;
      lenis?.on('scroll', ScrollTrigger.update);
      // Release wheel momentum before the browser handles a navigation key.
      const releaseWheel = (event: KeyboardEvent) => {
        if (event.defaultPrevented || lenis?.isScrolling !== 'smooth') return;
        if (!['Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', ' '].includes(event.key)) return;
        lenis.stop();
        lenis.start();
      };
      if (lenis) window.addEventListener('keydown', releaseWheel);
      const tick = (time: number) => lenis?.raf(time * 1000);
      const syncVisibility = () => {
        gsap.ticker.remove(tick);
        if (lenis && !document.hidden) gsap.ticker.add(tick);
      };
      syncVisibility();
      document.addEventListener('visibilitychange', syncVisibility);
      page.classList.add('scroll-enhanced');
      const context = gsap.context(() => {
        if (!presentedCinema.current && window.scrollY < 32) {
        presentedCinema.current = true;
        const entrance = gsap.timeline({ defaults: { ease: 'power3.out' } });
        if (presentation) entrance.timeScale(2.5);
        entrance.from('.hero-line > span', { yPercent: 105, stagger: .09, duration: .95, clearProps: 'transform' })
          .from('[data-hero]', { y: 16, opacity: 0, stagger: .08, duration: .7, clearProps: 'transform,opacity' }, .2);
        }
        gsap.fromTo('.hero-progress-fill', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
        gsap.fromTo('.scroll-journey-fill', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: page, start: 'top top', end: 'bottom bottom', scrub: .2 } });
        if (!presentation) gsap.fromTo('.tagline-word', { opacity: .5 }, { opacity: 1, stagger: .12, ease: 'none', scrollTrigger: { trigger: '.tagline', start: 'top 78%', end: 'center 48%', scrub: .3 } });
        page.querySelectorAll<HTMLElement>('.story-chapter').forEach(chapter => {
          gsap.fromTo(chapter, { '--chapter-progress': 0 }, { '--chapter-progress': 1, ease: 'none',
            scrollTrigger: { trigger: chapter, start: 'top 72%', end: 'bottom 45%', scrub: .25 } });
        });
        // Parallax belongs to the artwork; the book dock and reading panels retain their own geometry.
        if (desktop) page.querySelectorAll<HTMLElement>('.revision-demo, .knowledge-visual, .privacy-icon').forEach(art => {
          gsap.fromTo(art, { y: 10 }, { y: -10, ease: 'none',
            scrollTrigger: { trigger: art.parentElement, start: 'top bottom', end: 'bottom top', scrub: .4 } });
        });
      }, root);
      let disposed = false;
      const revealObserver = new IntersectionObserver(entries => {
        if (disposed) return;
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          revealObserver.unobserve(entry.target);
          if (revealedElements.current.has(entry.target)) return;
          revealedElements.current.add(entry.target);
          context.add(() => {
            const element = entry.target as HTMLElement;
            const sequence = element.matches('.story-chapter, .section-intro, .faq-list, .final-copy');
            if (sequence) {
              const faq = element.matches('.faq-list');
              gsap.fromTo(Array.from(element.children), { x: faq ? -12 : 0, y: faq ? 0 : 14, opacity: .6 },
                { x: 0, y: 0, opacity: 1, stagger: presentation ? .02 : .045, duration: presentation ? .24 : .48, ease: 'power3.out', clearProps: 'transform,opacity' });
            } else {
              const card = element.matches('.capability-card, .workflow-step');
              gsap.fromTo(element, { y: card ? 16 : 12, opacity: .6, rotation: card && desktop ? -.6 : 0, scale: card ? .985 : 1 },
                { y: 0, opacity: 1, rotation: 0, scale: 1, duration: .5, ease: 'power3.out', clearProps: 'transform,opacity' });
            }
          });
        });
      }, { threshold: .1 });
      page.querySelectorAll('[data-reveal], .story-chapter, .final-copy').forEach(el => revealObserver.observe(el));
      // Expanding a source or FAQ changes every later trigger position.
      let refreshTimer = 0;
      let lastHeight = page.offsetHeight;
      const refreshWhenIdle = () => {
        if (disposed) return;
        if (ScrollTrigger.isScrolling()) {
          refreshTimer = window.setTimeout(refreshWhenIdle, 140);
          return;
        }
        ScrollTrigger.refresh();
      };
      const layout = new ResizeObserver(() => {
        if (lastHeight === page.offsetHeight) return;
        lastHeight = page.offsetHeight;
        clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(refreshWhenIdle, 180);
      });
      layout.observe(page);
      return () => {
        layout.disconnect();
        clearTimeout(refreshTimer);
        disposed = true;
        scrollEngine.current = null;
        window.removeEventListener('keydown', releaseWheel);
        revealObserver.disconnect(); context.revert(); lenis?.destroy(); gsap.ticker.remove(tick);
        document.removeEventListener('visibilitychange', syncVisibility);
        page.classList.remove('scroll-enhanced');
      };
    });
    return () => { mm.revert(); sectionObserver.disconnect(); };
  }, [paused, cinemaActive, presentation]);

  return <div className={`landing ${paused ? 'motion-paused' : ''} ${cinemaActive ? 'cinema-active' : ''}`} ref={root} data-reading-step={step}>
    <div className="scroll-journey" aria-hidden="true"><span className="scroll-journey-fill" /></div>
    <div ref={stageRoot} /><svg aria-hidden="true" className="living-thread"><path pathLength="1" /></svg>
    <a className="skip-link button-sm" href="#main-content">Skip to content</a>
    <header className="landing-header" inert={cinemaActive || undefined}><Brand /><nav aria-label="Main navigation" className="desktop-nav">{navigation.map(item => <a className="caption-4" key={item.href} href={item.href} aria-current={activeSection === item.href.slice(1) ? 'location' : undefined}>{item.label}</a>)}</nav><a href={workspace} className="header-cta button-sm">Open workspace <ArrowUpRight size={16} /></a><button className={`menu-toggle ${menuOpen ? 'is-open' : ''}`} ref={menuButton} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}><span /><span /></button></header>
    {menuOpen && <div className="mobile-menu" id="mobile-menu" ref={menuPanel} role="dialog" aria-modal="true" aria-label="Navigation"><span className="eyebrow caption-3">Explore DocuMind</span>{navigation.map((item, i) => <a href={item.href} className="heading-4" key={item.href} style={{ animationDelay: `${i * 60}ms` }} onClick={() => { setMenuOpen(false); document.querySelector(item.href)?.scrollIntoView(); }}>{item.label}<ArrowUpRight size={28} /></a>)}<CTA /><p className="caption-4">Engineering intelligence.<br />Grounded in evidence.</p></div>}
    <main id="main-content" inert={menuOpen || undefined}>
      <section className="hero cinematic-hero" id="home" aria-labelledby="hero-title">
        <div className="hero-inner">
          <div className="hero-copy" inert={cinemaActive || undefined}>
            <div className="eyebrow caption-3" data-hero><span className="status-dot" />THE BOOK OF INTELLIGENCE</div>
            <h1 className="heading-1 hero-heading" id="hero-title" tabIndex={-1} aria-label="Knowledge awakens. Intelligence begins.">
              {['KNOWLEDGE', 'AWAKENS.', 'INTELLIGENCE', 'BEGINS.'].map((line, i) => <span className={`hero-line ${i > 1 ? 'hero-line-muted' : ''}`} key={line} aria-hidden="true"><span>{line.endsWith('.') ? <>{line.slice(0, -1)}<b className="hero-stop">.</b></> : line}</span></span>)}
            </h1>
            <p className="hero-description body-3" data-hero>Ask your documents a question. Compare revisions, check measurements and trace each answer back to its source.</p>
            <div className="hero-action" data-hero><a className="primary-button button-sm" href={workspace}>Open document library <ArrowUpRight size={18} /></a></div>
            <a href="#intelligence" className="hero-secondary" data-hero>Try a sample question <ArrowDown size={15} /></a>
            <div className="hero-proof caption-4" data-hero><span><Quotes size={16} /> Source linked answers</span><span><Cube size={16} /> Multimodal by design</span></div>
          </div>
          <BookExperience presentation={presentation} host={stageHost} leaf={leaf} reading={reading} step={step} onStep={setStep} onActiveChange={onCinemaActive} paused={paused} />
        </div>
        <div className="hero-bottom caption-5"><a href={presentation ? '#demo' : '#architecture'}>{presentation ? 'LIVE DEMO' : 'SCROLL TO DISCOVER'} <ArrowDown size={14} /></a><a className="tour-switch" href={presentation ? '/' : '/presentation'}>{presentation ? 'Full website' : 'Presentation mode'}</a><button className="motion-control caption-5" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? 'Enable motion' : 'Pause motion'}<span aria-hidden="true">{paused ? '▷' : 'Ⅱ'}</span></button></div>
        <div className="hero-progress" aria-hidden="true"><span className="hero-progress-fill" /></div>
      </section>
      <div className="atlas-journey">{!presentation && <><AtlasChapter onJump={jumpToLeaf} name="anatomy" step={step} reading={reading}>
      <KnowledgeStory format={reading.format} layer={reading.layer} choose={(row, column) => row === 0 ? select('structure', { format: column }) : select('layers', { layer: column })} /></AtlasChapter>
      <AtlasChapter onJump={jumpToLeaf} name="editions" step={step} reading={reading}><KnowledgeStory secondHalf />
      <div className="format-strip"><div className="format-inner"><span className="caption-4">Complexity comes in many formats.<br /><span className="muted">Clarity should come in one.</span></span><div className="formats">{[['PDF', 'Technical manuals'], ['DOCX', 'Specifications'], ['XLSX', 'Engineering data'], ['PPTX', 'Presentations']].map(([format, label]) => <div key={format}><FileText size={21} weight="light" /><span className="title-3">{format}</span><span className="caption-5">{label}</span></div>)}</div></div></div>
      </AtlasChapter>
      </>}
      <AtlasChapter onJump={jumpToLeaf} name="evidence" step={step} reading={reading}>
      <section className="section evidence-section" id="intelligence" data-atlas-step="evidence"><div className="section-intro" data-reveal><div><Eyebrow number="01">Beyond the search bar</Eyebrow><h2 className="heading-2">An answer is only as good<br />as the evidence behind it.</h2></div><p className="body-3">Move from searching through pages to understanding what matters. Text, tables, and diagrams come together, with the source always within reach.</p></div><EvidenceDemo selected={reading.example} setSelected={example => select('example', { example, inspecting: false })} onInspect={() => select('example', { inspecting: true })} /><div className="evidence-footer caption-4"><span><span className="status-dot" /> Try the example. Switch topics. Inspect the citation.</span><span>Sample content for demonstration</span></div></section>
      {!presentation && <section className="tagline section" aria-label="Our approach"><Eyebrow number="02">Less searching. More understanding.</Eyebrow><h2 className="heading-1">{['From scattered files', 'to a clearer picture.'].map((line, i) => <span className={`tagline-line ${i ? 'accent-line' : ''}`} key={line}>{line.split(' ').map(word => <span className="tagline-word" key={word}>{word} </span>)}</span>)}</h2><p className="body-3" data-reveal>Because the important detail is rarely on the first page.<br />Or in just one document.</p><div className="tagline-index caption-5">DOCUMENTS → CONTEXT → CLARITY</div></section>}
      </AtlasChapter>
      {presentation ? (
        <section id="demo" className="review-demo" aria-label="Live demo">
          <Eyebrow number="02">Live demo</Eyebrow>
          <h2 className="heading-2">Try it with your documents.</h2>
          <div>{demoSteps.map(([route, title, detail], i) => (
            <a key={route} href={workspaceHref(route)}>
              <span>0{i + 1}<ArrowUpRight size={18} /></span>
              <strong>{title}</strong>
              <p>{detail}</p>
            </a>
          ))}</div>
        </section>
      ) : <>
      <AtlasChapter onJump={jumpToLeaf} name="insight" opening={<div className="section-intro"><div><Eyebrow number="03">See what others miss</Eyebrow><h2 className="heading-2">Built for a deeper read.</h2></div><p className="body-3">From a changed specification to a hidden relationship. Give your technical knowledge another dimension.</p></div>} step={step} reading={reading}>
      <section className="section capabilities" aria-label="Deeper reading tools" data-atlas-step="revision"><div className="capability-grid"><article className="capability-card" data-reveal><RevisionDemo changes={reading.highlights} setChanges={highlights => select('revision', { highlights })} /><div className="capability-copy"><span className="caption-3">01 / REVISION INTELLIGENCE</span><h3 className="heading-5">Small changes. Big implications.</h3><p className="body-6">Spot changed parameters and revised instructions. Compare both versions with their source references close at hand.</p><a className="text-link button-sm" href="/workspace/revision-comparison">Compare documents <ArrowUpRight size={17} /></a></div></article><article className="capability-card" data-atlas-step="connections" data-reveal><KnowledgeVisual selected={reading.node} onSelect={node => select('connections', { node })} /><div className="capability-copy"><span className="caption-3">02 / CONNECTED KNOWLEDGE</span><h3 className="heading-5">See the connections in context.</h3><p className="body-6">Explore components, specifications, and procedures in an interactive 3D map built from the documents in your library.</p><a className="text-link button-sm" href="/workspace/knowledge-map">Explore the knowledge map <ArrowUpRight size={17} /></a></div></article></div><div className="privacy-strip" data-atlas-step="private" data-reveal><div className="privacy-icon"><ShieldCheck size={28} weight="light" /></div><div><h3 className="title-3">A local path for sensitive work.</h3><p className="body-6">Run with local Ollama and ChromaDB in private mode. Your deployment, your configuration.</p></div><a className="text-link button-sm" href="/privacy">Understand private mode <ArrowUpRight size={17} /></a></div></section>
      </AtlasChapter>
      <AtlasChapter onJump={jumpToLeaf} name="workflow" step={step} reading={reading}>
      <section className="section workflow-section" id="workflow" data-atlas-step="add"><div className="section-intro" data-reveal><div><Eyebrow number="04">From document to discovery</Eyebrow><h2 className="heading-2">Bring the questions.<br />Start with your sources.</h2></div><p className="body-3">A familiar workflow. A more connected way to work.<br />No signup or payment screen.</p></div><div className="workflow-grid">{[{ n: '01', leaf: 'add', icon: FileText, title: 'Add your documents.', text: 'Bring a manual, specification, or drawing into your library. DocuMind extracts its text, tables, and figures.', label: 'YOUR SOURCE MATERIAL' }, { n: '02', leaf: 'ask', icon: Graph, title: 'Ask the real question.', text: 'Ask naturally across your library. Retrieval finds relevant context and brings it into the conversation.', label: 'CONNECTED CONTEXT' }, { n: '03', leaf: 'verify', icon: Quotes, title: 'Go straight to the proof.', text: 'Follow citations to the original source. Inspect the detail, compare revisions, and build your understanding.', label: 'EVIDENCE YOU CAN INSPECT' }].map(step => <article className="workflow-step" data-atlas-step={step.leaf} key={step.n} data-reveal><div className="step-top"><span className="step-number heading-2">{step.n}</span><step.icon size={28} weight="light" /></div><h3 className="heading-5">{step.title}</h3><p className="body-6">{step.text}</p>{step.leaf === 'ask' && <div className="page-questions"><small>Try a question from the sample manual</small>{examples.map((e, i) => <button key={e.page} aria-pressed={reading.question === i} onClick={() => select('ask', { question: i })}>{e.question}<ArrowUpRight size={15} /></button>)}{reading.question !== null && <div key={reading.question} className="page-answer" data-thread-target="ask" aria-live="polite"><ol className="answer-path" aria-label="How the example answer is produced">{['Question','Retrieve','Evidence','LLM','Answer'].map((part, i) => <li key={part} style={{ animationDelay: i * 65 + 'ms' }}>{part}</li>)}</ol><p>{examples[reading.question].answer}</p><b>Sample pump manual · p. {examples[reading.question].page}</b></div>}</div>}<div className="step-label caption-5"><span className="status-dot" />{step.label}</div></article>)}</div></section>
      <section className="section faq-section" id="questions" data-atlas-step="questions"><div data-reveal><Eyebrow number="05">A little more context</Eyebrow><h2 className="heading-2">Good questions.<br />Clear answers.</h2><p className="body-3">A few things to know before<br />your first discovery.</p></div><div className="faq-list" data-reveal>{faqs.map(([question, answer], i) => <details className="faq-item" key={question} onToggle={event => { if (event.currentTarget.open) select('questions', { faq: { chapter: 'Reader’s question', title: question, note: answer } }); }}><summary className="title-3"><span className="faq-number caption-5">0{i + 1}</span>{question}<Plus size={20} /></summary><p className="body-6">{answer}</p></details>)}</div></section>
      </AtlasChapter></>}</div>
      <section className="final-section atlas-ending">
        <div className="final-inner">
          <div className="final-copy">
            <div className="eyebrow caption-3"><span className="status-dot" /> Your next discovery starts here</div>
            <h2 className="heading-1">There’s more in<br />your documents.</h2>
            <p className="body-3">Let’s find it.</p>
            <CTA />
            <span className="caption-5 final-note">Open your workspace. Bring your first source.</span>
          </div>
          <div className="atlas-shelf" data-book-dock="shelf" aria-hidden="true" />
        </div>
      </section>
    </main>
    <footer className="landing-footer" inert={menuOpen || cinemaActive || undefined}><div className="footer-top"><Brand /><p className="caption-4">Engineering intelligence.<br /><span className="muted">Grounded in evidence.</span></p><a href="#home" className="back-top button-sm">Back to top <ArrowUpRight size={18} /></a></div><div className="footer-bottom caption-5"><span>© {new Date().getFullYear()} DocuMind AI</span><span>An engineering document intelligence project</span><div><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div></div><div className="footer-wordmark" aria-hidden="true">DocuMind<span>®</span></div></footer>
  </div>;
}
