import { usePathname, useRouter } from 'next/navigation';
import { WORKSPACE_ROUTES, WORKSPACE_NAVIGATION_EVENT, getWorkspaceRoute, workspaceRouteFromPath } from './utils/workspaceRoutes';
import { workspacePageVariants } from "./utils/workspaceMotion";
import React, { useState, useEffect, useCallback, Suspense, lazy } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Rail } from "./components/Rail";
import { Inspector } from "./components/Inspector";
import { CommandPalette } from "./components/CommandPalette";
import { UIProvider, useUI } from "./context/UIContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ScrollEngineProvider } from "./context/ScrollContext";
import { Toaster } from "react-hot-toast";
import { PrivacyTransitionHUD } from "./components/PrivacyTransitionHUD";
import { ThemeTransitionOverlay } from "./components/ThemeTransitionOverlay";
import { WorkspaceStatus } from "./components/WorkspaceStatus";
import { MotionSafeLayer } from "./components/MotionSafeLayer";

import { IntelligenceBook } from "./components/cinematic/IntelligenceBook";
import { CinematicJourneyMap } from "./components/cinematic/CinematicJourneyMap";
import { StudioDialog } from "./components/StudioDialog";
const Architecture = lazy(() => import("./pages/Architecture").then(m => ({ default: m.Architecture })));

const Overview = lazy(() => import("./pages/WorkspaceOverview").then((m) => ({ default: m.WorkspaceOverview })));
const Chat = lazy(() => import("./pages/Chat").then((m) => ({ default: m.Chat })));
const Library = lazy(() => import("./pages/Library").then((m) => ({ default: m.Library })));
const Compare = lazy(() => import("./pages/Compare").then((m) => ({ default: m.Compare })));
const KnowledgeMap = lazy(() => import("./pages/KnowledgeMap").then((m) => ({ default: m.KnowledgeMap })));
const StudyMode = lazy(() => import("./pages/StudyMode").then((m) => ({ default: m.StudyMode })));

import { BookOpen, Menu, Pause, Play, Route } from "lucide-react";
import { WorkspaceMotionProvider, useWorkspaceMotion } from "./context/WorkspaceMotionContext";
import { WorkspaceEffects } from "./components/WorkspaceEffects";
import "./styles/workspace-future.css";
import "./styles/workspace-interactions.css";
const VALID_VIEWS = WORKSPACE_ROUTES.map(route => route.id);
const viewLabels = Object.fromEntries(WORKSPACE_ROUTES.map(route => [route.id, route.label]));

function AppContent() {
  const { inspectorOpen, inspectorContent, closeInspector, privacyMode } = useUI();
  const router = useRouter();
  const pathname = usePathname();
  const activeView = workspaceRouteFromPath(pathname)?.id || 'home';
  const { paused, toggle } = useWorkspaceMotion();
  const [mapSource, setMapSource] = useState(null);
  const [comparisonSource, setComparisonSource] = useState(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const reduceMotion = useReducedMotion();

  const navigateTo = useCallback((viewId) => {
    const route = getWorkspaceRoute(viewId);
    if (route && route.path !== pathname) router.push(route.path, { scroll: false });
  }, [router, pathname]);

  useEffect(() => {
    const navigate = event => { event.preventDefault(); navigateTo(event.detail); };
    const migrateHash = () => {
      const route = getWorkspaceRoute(window.location.hash.slice(1));
      if (route) router.replace(route.path + window.location.search, { scroll: false });
    };
    migrateHash();
    window.addEventListener(WORKSPACE_NAVIGATION_EVENT, navigate);
    window.addEventListener('hashchange', migrateHash);
    return () => {
      window.removeEventListener(WORKSPACE_NAVIGATION_EVENT, navigate);
      window.removeEventListener('hashchange', migrateHash);
    };
  }, [navigateTo, router]);

  // Global ⌘K or Ctrl+K shortcut listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const pageVariants = workspacePageVariants(reduceMotion || paused);

  return (
    <div className={`workspace-shell ${paused ? "workspace-motion-paused" : ""} flex flex-col-reverse sm:flex-row h-[100dvh] bg-ink text-parchment overflow-hidden relative ${privacyMode === "private" ? "privacy-vault-active" : ""}`}>
      {/* Air-Gapped Private Mode Security Hairline */}
      {privacyMode === "private" && (
        <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-brass to-transparent z-[60] shadow-[0_0_12px_#e10600] pointer-events-none" />
      )}
      <Rail
        activeView={activeView}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        collapsed={railCollapsed}
      />

      <main data-view={activeView} id="workspace-main" className="workspace-main flex-1 min-w-0 relative overflow-hidden flex flex-col">
        <div className="workspace-topbar"><button type="button" className="workspace-rail-toggle" onClick={() => setRailCollapsed((v) => !v)} aria-label={railCollapsed ? "Open workspace sidebar" : "Close workspace sidebar"} aria-expanded={!railCollapsed} aria-controls="workspace-rail" title={railCollapsed ? "Open sidebar" : "Close sidebar"}><Menu size={17} /></button><div className="workspace-location"><span className="workspace-breadcrumb">WORKSPACE <span>/</span> {String(VALID_VIEWS.indexOf(activeView)+1).padStart(2,'0')}</span><strong>{viewLabels[activeView]}</strong></div><WorkspaceStatus /><div className="workspace-header-actions"><button className="workspace-motion-toggle" onClick={toggle} aria-label={paused ? 'Enable workspace animations' : 'Pause workspace animations'} aria-pressed={paused} title={paused ? 'Enable motion' : 'Pause motion'}>{paused ? <Play size={15}/> : <Pause size={15}/>}</button><button aria-label={journeyOpen ? "Close AI journey map" : "Open AI journey map"} id="workspace-journey-toggle" className="workspace-book-toggle" onClick={() => setJourneyOpen(v => !v)} aria-expanded={journeyOpen}><Route size={16}/><span>Journey Map</span></button><button aria-label={bookOpen ? "Close intelligence book" : "Open intelligence book"} id="workspace-book-toggle" className="workspace-book-toggle" onClick={()=>setBookOpen(v=>!v)} aria-expanded={bookOpen} aria-controls="intelligence-book"><BookOpen size={17}/><span>Book</span></button><button className="workspace-launcher" onClick={() => setCommandPaletteOpen(true)} aria-label="Open command palette">{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</button></div></div>
        <WorkspaceEffects />
        {!paused && !reduceMotion && <motion.div
            key={`page-sweep-${activeView}`}
            className="pointer-events-none absolute inset-x-0 top-0 z-[45] h-0.5 origin-left bg-gradient-to-r from-transparent via-brass to-transparent transform-gpu"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: [0, 1, 0] }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          />}


        <Suspense
          fallback={
            <div className="h-full w-full flex items-center justify-center bg-ink">
              <div className="flex flex-col items-center gap-3 select-none">
                <div className="w-7 h-7 rounded-full border-2 border-brass/20 border-t-brass animate-spin" />
                <span className="text-[11px] font-data-mono text-fog uppercase tracking-wider animate-pulse">Loading View...</span>
              </div>
            </div>
          }
        >
          <motion.div key={activeView} variants={pageVariants} initial="initial" animate="animate"
            className="workspace-view min-h-0 flex-1 w-full overflow-hidden flex flex-col transform-gpu">
            {activeView === "home" && <Overview onNavigate={navigateTo} onOpenCommandPalette={() => setCommandPaletteOpen(true)} />}
            {activeView === "chat" && <Chat />}
            {activeView === "library" && <Library onMap={name => {
              closeInspector();
              setMapSource({ name, mode: privacyMode });
              navigateTo("map");
            }} onCompare={name => {
              setComparisonSource({ name, mode: privacyMode });
              navigateTo("compare");
            }} />}
            {activeView === "compare" && <Compare key={privacyMode} baseline={comparisonSource?.mode === privacyMode ? comparisonSource.name : ""} />}
            {activeView === "map" && <KnowledgeMap key={privacyMode}
              selectedName={mapSource?.mode === privacyMode ? mapSource.name : ""}
              onSelect={name => setMapSource({ name, mode: privacyMode })} />}
            {activeView === "architecture" && <Architecture />}
            {activeView === "study" && <StudyMode key={privacyMode} />}
          </motion.div>
      </Suspense>
      </main>
      <IntelligenceBook activeView={activeView} onNavigate={navigateTo} expanded={bookOpen} setExpanded={setBookOpen} pausedByWorkspace={paused} />

      <StudioDialog open={journeyOpen} onClose={() => setJourneyOpen(false)} label="DocuMind AI Horizontal Journey Map" labelledBy={undefined} className="cjm-dialog">
        <CinematicJourneyMap
          activeView={activeView}
          onNavigate={viewId => {
            setJourneyOpen(false);
            navigateTo(viewId);
          }}
          paused={paused}
          variant="modal"
          onClose={() => setJourneyOpen(false)}
        />
      </StudioDialog>

      <MotionSafeLayer />
      <PrivacyTransitionHUD />
      <ThemeTransitionOverlay />

      {/* Inspector Slide-over Drawer */}
      <Inspector
        key={activeView === "map" ? `map-${privacyMode}-${inspectorOpen}` : "workspace"}
        isOpen={inspectorOpen}
        onClose={closeInspector}
        content={inspectorContent}
      />

      {/* Global Command Palette */}
      {commandPaletteOpen && <CommandPalette
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={navigateTo}
      />}

      {/* Toast Notifications */}
      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: "var(--color-indigo)",
            color: "var(--color-parchment)",
            border: "1px solid rgba(225, 6, 0, 0.35)",
            fontFamily: "var(--font-ui)",
            fontSize: "13px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
            borderRadius: "12px",
          },
        }}
      />
    </div>
  );
}

function App() {
  return (
    <WorkspaceMotionProvider><ThemeProvider>
      <UIProvider>
        <ScrollEngineProvider>
          <AppContent />
        </ScrollEngineProvider>
      </UIProvider>
    </ThemeProvider></WorkspaceMotionProvider>
  );
}

export default App;
