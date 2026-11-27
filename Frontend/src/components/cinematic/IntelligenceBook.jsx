import { useState, useEffect } from 'react';
import { X, Shield, Pause, Play, ArrowUpRight, FileText, Database } from 'lucide-react';
import { useUI } from '../../context/UIContext';
import './intelligence-book.css';

const chapters = [['home', 'Overview'], ['library', 'Document Library'], ['chat', 'RAG / Chat'], ['map', 'Knowledge Map'], ['study', 'Generate Questions'], ['privacy', 'Privacy'], ['architecture', 'Architecture'], ['chat', 'Experience AI']];
export function IntelligenceBook({ activeView, onNavigate, expanded, setExpanded, pausedByWorkspace }) {
  const { activity, documents, isDocsLoading, documentsError, privacyMode, privacyPolicy, setPrivacyMode, isModeLoading, modeError, openInspector } = useUI();
  useEffect(() => {
    const close = event => { if (event.key === 'Escape' && expanded) { setExpanded(false); document.getElementById("workspace-book-toggle")?.focus(); } };
    window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close);
  }, [expanded, setExpanded]);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => { const update = () => setHidden(document.hidden); document.addEventListener("visibilitychange", update); return () => document.removeEventListener("visibilitychange", update); }, []);
  const [paused, setPaused] = useState(false);
  const working = !['idle', 'done', 'error', 'selected'].includes(activity.phase);
  const shield = privacyMode === 'private' && privacyPolicy?.cloud_inference_allowed === false && privacyPolicy?.external_search_allowed === false && privacyPolicy?.local_vector_store === true;
  const navigate = (id) => {
    if (id === 'privacy') { setPrivacyOpen(v => !v); return; }
    setPrivacyOpen(false); setExpanded(false); onNavigate(id);
  };
  return <>
    {expanded && <button className="book-drawer-backdrop" onClick={()=>setExpanded(false)} aria-label="Close book panel" />}
    <aside id="intelligence-book" className={`intelligence-book ${expanded ? 'is-expanded' : ''} ${paused || hidden || pausedByWorkspace ? 'motion-paused' : ''}`} aria-label="Book of intelligence">
      <header><span>THE BOOK OF INTELLIGENCE</span><button className="intelligence-close" onClick={() => setExpanded(false)} aria-label="Close book navigation"><X size={16} /></button><button onClick={() => setPaused(v => !v)} aria-label={paused ? 'Resume book motion' : 'Pause book motion'}>{paused ? <Play size={14} /> : <Pause size={14} />}</button></header>
      <div className={`intelligence-stage ${working ? 'is-working' : ''} ${activity.sources?.length ? 'has-context' : ''} ${shield ? 'is-shielded' : ''} ${activity.phase === 'error' ? 'has-error' : ''}`} data-phase={activity.phase} data-kind={activity.kind} aria-hidden="true">
        <div className="intelligence-grid" />
        {activity.kind === 'upload' && working && <div className="intelligence-upload"><FileText size={23} /><i /><Database size={18} /></div>}
        {activity.kind === 'chat' && activity.phase === 'pending' && <div className="intelligence-signal">QUESTION <i />→</div>}
        <div className={`intelligence-volume ${activity.kind === 'delete' && activity.phase === 'done' ? 'page-dissolved' : ''}`} key={`${activeView}-${activity.kind}-${activity.id}`} style={{ '--leaves': Math.min(documents.length, 20) }}>
          <div className="volume-spine" /><div className="volume-page left-page"><img src="/assets/book/rag-index-page.svg" alt="" /></div><div className="volume-page right-page"><img src="/assets/book/rag-answer-page.svg" alt="" /></div><div className="volume-page turning-leaf"><img src="/assets/book/rag-index-page.svg" alt="" /></div>
        </div>
        <div className="intelligence-platform" />
        {shield && <Shield className="intelligence-shield" size={152} strokeWidth={.65} />}
      </div>
      {activity.answerPreview && <blockquote className="intelligence-answer" aria-label="Answer excerpt">{activity.answerPreview}{activity.answerPreview.length >= 160 ? '…' : ''}</blockquote>}
      {activity.kind === 'upload' && <div className="intelligence-pipeline"><span>DOCUMENT → INDEX → BOOK</span><p>{activity.phase === 'done' ? 'Storage confirmed by server' : activity.phase === 'error' ? 'Storage not confirmed' : activity.backendPhase ? `${activity.backendPhase}${Number.isFinite(activity.percent) ? ` · ${activity.percent}%` : ''}` : 'Waiting for processing status'}</p></div>}
      <div className="intelligence-caption"><span>CONTEXT → INTELLIGENCE</span><small>Symbolic view · no model training</small></div>
      <div className="intelligence-status" role="status" aria-live="polite"><i className={working ? 'busy' : ''} /><div><strong>{activity.label}</strong>{activity.detail && <p>{activity.detail}</p>}<small>{isDocsLoading ? 'Reading library…' : documentsError ? 'Library unavailable' : `${documents.length} indexed document${documents.length === 1 ? '' : 's'}`}</small></div></div>
      {activity.sources?.length > 0 && <div className="intelligence-evidence"><span>RETRIEVED CONTEXT</span>{activity.sources.slice(0, 3).map((source, i) => <button key={i} onClick={() => openInspector(`## ${source.document || 'Retrieved source'}\n\n${source.page || source.source_anchor || ''}\n\n${source.content || source.text || source.preview || 'Open this citation in the answer to inspect its full evidence.'}`)}>{source.document || source.label || 'Source'} <small>{source.page || source.source_anchor || ''}</small><ArrowUpRight size={12} /></button>)}</div>}
      <nav aria-label="Book chapters">{chapters.map(([id, label], i) => <button key={label} className={activeView === id && label !== 'Experience AI' ? 'current' : ''} onClick={() => navigate(id)} aria-current={activeView === id && label !== 'Experience AI' ? 'page' : undefined}><span>{String(i + 1).padStart(2, '0')}</span>{label}<ArrowUpRight size={13} /></button>)}</nav>
      {privacyOpen && <section className="intelligence-policy" aria-label="Privacy policy"><strong>{shield ? 'Private policy confirmed' : privacyPolicy && privacyMode === 'normal' ? 'Normal policy confirmed' : 'Policy not fully confirmed'}</strong><p>Private mode routes inference to Ollama, disables external search and cloud fallback, and uses local document storage. This server-wide setting does not isolate the computer from the network.</p><button disabled={isModeLoading || working} onClick={() => void setPrivacyMode(privacyMode === 'private' ? 'normal' : 'private')}>{isModeLoading ? 'Waiting for confirmation…' : privacyMode === 'private' ? 'Use normal mode' : 'Enable private mode'}</button>{working && <p>Finish the current operation before switching.</p>}{modeError && <p role="alert">{modeError}</p>}</section>}
    </aside>
  </>;
}
