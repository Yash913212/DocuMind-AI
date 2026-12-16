import Link from 'next/link';
import { workspaceHref } from '../utils/workspaceRoutes';
import { useState } from "react";
import { Compass, Book, MessageSquare, Layers, Map, Settings, GitCompare, Globe, Lock, Search, ArrowUpRight, Workflow, Ellipsis, X } from "lucide-react";
import { motion } from "framer-motion";
import { StudioDialog } from "./StudioDialog";
import { ThemeSettings } from "./ThemeSettings";
import { useUI } from "../context/UIContext";
import { DocuMindLogo } from "./DocuMindLogo";
import { workspaceMotion } from "../utils/workspaceMotion";

const links = [
  { id: "home", icon: Compass, label: "Overview", short: "Overview" },
  { id: "chat", icon: MessageSquare, label: "Chat & reasoning", short: "Chat" },
  { id: "library", icon: Book, label: "Document library", short: "Library" },
  { id: "compare", icon: GitCompare, label: "Revision comparison", short: "Compare" },
  { id: "map", icon: Map, label: "Knowledge map", short: "Map" },
  { id: "study", icon: Layers, label: "Generate questions", short: "Study" },
  { id: "architecture", icon: Workflow, label: "Architecture", short: "System" },
];
export function Rail({ activeView, onOpenCommandPalette, collapsed = false }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = links.slice(3).some(link => link.id === activeView);
  const { privacyMode, setPrivacyMode, documents, isModeLoading } = useUI();
  return <>
    <nav id="workspace-rail" className={`studio-rail ${collapsed ? "is-collapsed" : ""}`} aria-label="Primary workspace navigation" aria-hidden={collapsed || undefined}>
      <a className="studio-brand" href="/" aria-label="DocuMind AI main website"><DocuMindLogo size={32} /><span>DocuMind<small>ENGINEERING INTELLIGENCE</small></span></a>
      <button className="studio-search" onClick={onOpenCommandPalette} aria-label="Open command palette"><Search size={16} /><span>Find your next step</span><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd></button>
      <div className="studio-nav-label">EXPLORE <span>{String(links.findIndex(link=>link.id===activeView)+1).padStart(2,"0")} / 07</span></div>
      <div className="studio-links">{links.map(({ id, icon: Icon, label, short }, i) => <Link key={id} href={workspaceHref(id)} scroll={false} aria-label={label} aria-current={activeView === id ? "page" : undefined} className="studio-link">
        {activeView === id && <motion.span className="studio-active" layoutId="workspace-active" transition={{ duration: workspaceMotion.interface, ease: workspaceMotion.ease }} />}
        <Icon size={18} strokeWidth={1.5} /><span className="studio-link-label">{label}</span><span className="studio-link-short">{short}</span><span className="studio-link-index">{id === "library" && documents.length > 0 ? documents.length : `0${i + 1}`}</span>
      </Link>)}</div>
      <div className="studio-rail-bottom">
        <div className="studio-rail-note"><span>FROM SOURCE<br />TO UNDERSTANDING.</span><ArrowUpRight size={22} /></div>
        <button className="studio-utility" disabled={isModeLoading} onClick={() => setPrivacyMode(privacyMode === "private" ? "normal" : "private")} aria-label={privacyMode === "private" ? "Switch to normal mode" : "Switch to private mode"}>{privacyMode === "private" ? <Globe size={17} /> : <Lock size={17} />}<span>{privacyMode === "private" ? "Switch to normal mode" : "Switch to private mode"}</span></button>
        <button className="studio-utility" onClick={() => setSettingsOpen(true)} aria-label="Open appearance and engine settings"><Settings size={17} /><span>Appearance & engine</span></button>
      </div>
      <button type="button" className="studio-nav-more" data-active={moreActive} aria-haspopup="dialog" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
        <Ellipsis size={20} /><span>More</span>
      </button>
    </nav>
    <StudioDialog open={moreOpen} onClose={() => setMoreOpen(false)} labelledBy="workspace-more-title" className="workspace-more-sheet">
      <header><h2 id="workspace-more-title">More tools</h2><button aria-label="Close more tools" onClick={() => setMoreOpen(false)}><X size={20} /></button></header>
      <nav aria-label="More workspace tools">{links.slice(3).map(({ id, icon: Icon, label }) =>
        <Link key={id} href={workspaceHref(id)} scroll={false} aria-current={id === activeView ? "page" : undefined} onClick={() => setMoreOpen(false)}>
          <Icon size={19} />{label}<ArrowUpRight size={15} />
        </Link>
      )}</nav>
      <button className="sheet-settings" onClick={() => { setMoreOpen(false); setSettingsOpen(true); }}><Settings size={18} />Appearance &amp; engine</button>
    </StudioDialog>
    <ThemeSettings isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
  </>;
}
