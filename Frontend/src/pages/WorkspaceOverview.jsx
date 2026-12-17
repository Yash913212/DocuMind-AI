import { ArrowUpRight, BookOpen, MessageSquare, GitCompare, Network, Layers, Workflow, Upload, FileText, ArrowRight, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { EvaluationPanel } from '../components/EvaluationPanel';
import { CitationTrace } from '../components/CitationTrace';
import { evidenceExamples } from '../data/evidenceExamples';
import { ProjectGuideCard } from '../components/ProjectGuideCard';
import { CinematicJourneyMap } from '../components/cinematic/CinematicJourneyMap';
import { useUI } from '../context/UIContext';
import { useWorkspaceMotion } from '../context/WorkspaceMotionContext';
import { WorkspaceEntrance } from '../components/WorkspaceEntrance';
const tools = [
  { id: 'chat', icon: MessageSquare, label: 'Chat & reasoning', copy: 'Ask a question. Follow the answer back to its source.', tag: 'SOURCE-LINKED ANSWERS' },
  { id: 'library', icon: BookOpen, label: 'Document library', copy: 'Bring manuals, drawings and notes into one collection.', tag: 'YOUR KNOWLEDGE BASE' },
  { id: 'compare', icon: GitCompare, label: 'Revision comparison', copy: 'Find changed specifications and inspect the evidence.', tag: 'CHANGE INTELLIGENCE' },
  { id: 'map', icon: Network, label: 'Knowledge map', copy: 'Choose a document and read the passages behind each branch.', tag: 'CONNECTED CONTEXT' },
  { id: 'study', icon: Layers, label: 'Generate questions', copy: 'Turn indexed documents into a focused study session.', tag: 'ACTIVE RECALL' },
  { id: 'architecture', icon: Workflow, label: 'System architecture', copy: 'See how documents become searchable context.', tag: 'UNDER THE SURFACE' },
];
const citationNotes = [
  'Pulls exact pressure ratings and unit tables from Page 24 with [1]. Used in Chat & reasoning and Revision comparison to verify limits.',
  'Links component speeds and assembly specs from Page 12 across text and diagrams. Used in Chat & reasoning and Knowledge map.',
  'Extracts LOTO warnings and safety checklists from Page 38 with exact proof. Used in Chat & reasoning, Compare, and Generate questions.',
];

export function WorkspaceOverview({ onNavigate }) {
  const { documents, documentsError, isDocsLoading, privacyMode, appHealth, refreshAppHealth, isHealthLoading } = useUI();
  const { paused } = useWorkspaceMotion();
  const [example, setExample] = useState(0);
  const [hoveredCard, setHoveredCard] = useState(null);
  const [receiptHovered, setReceiptHovered] = useState(false);
  const activeNoteIndex = hoveredCard ?? example;
  const activeNoteItem = evidenceExamples[activeNoteIndex] ?? evidenceExamples[0];
  const isNoteHighlighted = hoveredCard !== null || receiptHovered;
  const unknown = isDocsLoading || documentsError;
  const stats = [['Documents', documents.length], ['Pages indexed', documents.reduce((n, d) => n + (d.pages || 0), 0)], ['Context chunks', documents.reduce((n, d) => n + (d.chunks || 0), 0)]];
  return <div className="overview-workspace workspace-scroll">
    <WorkspaceEntrance number="01" eyebrow="Your intelligence workspace" title={<>Complex documents.<br /><span className="heading-silver">Clear next steps.</span></>} description="One place to explore your sources, uncover connections, and turn knowledge into action." />
    <section className="overview-feature signal-panel">
      <div><span className="instrument-label"><i /> FROM SOURCE TO UNDERSTANDING</span><h2>Your next discovery<br />starts here.</h2><p>Bring your engineering knowledge into focus. Upload a source or pick up a conversation.</p><div className="overview-actions"><button className="studio-button studio-button-primary" onClick={() => onNavigate('chat')}>Start a conversation <ArrowUpRight size={17} /></button><button className="studio-button" onClick={() => onNavigate('library')}><Upload size={15} /> Add a document</button></div></div>
      <div className="overview-proof">
        <h3>Follow a citation</h3>
        <CitationTrace selected={example} onSelect={setExample} onReceiptHover={setReceiptHovered} />
        <div className="proof-selector" role="group" aria-label="Choose a sample passage">
          {evidenceExamples.map((item, index) => (
            <button
              key={item.page}
              aria-pressed={index === example}
              onClick={() => setExample(index)}
              onMouseEnter={() => setHoveredCard(index)}
              onMouseLeave={() => setHoveredCard(null)}
              onFocus={() => setHoveredCard(index)}
              onBlur={() => setHoveredCard(null)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className={`proof-note-card ${isNoteHighlighted ? 'is-highlighted' : ''}`} aria-live="polite">
          <strong>{activeNoteItem.value} · Page {activeNoteItem.page} ({activeNoteItem.source})</strong>
          <p>{citationNotes[activeNoteIndex]}</p>
        </div>
      </div>
    </section>
    <div className="overview-metrics">{stats.map(([label, value], i) => <div key={label}><span className="metric-index">0{i + 1}</span><div><strong>{unknown ? '—' : value.toLocaleString()}</strong><span>{label}</span></div><span className="metric-tick" /></div>)}</div>
    <EvaluationPanel />
    <ProjectGuideCard />
    <div className="section-heading"><div><span className="instrument-label">END-TO-END INTELLIGENCE PIPELINE</span><h2>Horizontal AI journey map.</h2></div><span className="section-counter">01 → 06 STATIONS</span></div>
    <CinematicJourneyMap activeView="home" onNavigate={onNavigate} paused={paused} variant="embedded" />
    <div className="section-heading"><div><span className="instrument-label">CHOOSE YOUR NEXT MOVE</span><h2>Built around your evidence.</h2></div><span className="section-counter">06 TOOLS</span></div>
    <div className="workspace-tool-grid">{tools.map(({ id, icon: Icon, label, copy, tag }, i) => <button className="workspace-tool-card" key={id} onClick={() => onNavigate(id)} style={{ '--item-index': i }}><div className="tool-card-top"><Icon size={22} strokeWidth={1.5} /><span>0{i + 1}</span><ArrowUpRight size={17} /></div><h3>{label}</h3><p>{copy}</p><span className="tool-card-tag">{tag}<ArrowRight size={13} /></span></button>)}</div>
    <section className="overview-bottom"><div><div className="section-heading"><h2>Your source collection</h2><button onClick={() => onNavigate('library')}>Open library <ArrowUpRight size={14} /></button></div>{documents.slice(0, 3).map(doc => <button className="overview-document" key={doc.name} onClick={() => onNavigate('library')}><FileText size={19} /><span>{doc.name}<small>{doc.pages || 0} pages · {doc.chunks || 0} chunks</small></span><ArrowUpRight size={15} /></button>)}{!documents.length && <div className="overview-no-sources"><BookOpen size={25} /><p>{documentsError ? 'Connect the backend to load your collection.' : 'Add your first document to start exploring.'}</p><button onClick={() => onNavigate('library')}>Go to library <ArrowRight size={15} /></button></div>}</div><aside className="overview-system"><span className="instrument-label">WORKSPACE STATUS</span><h3>{appHealth?.tone === 'ready' ? 'Ready for discovery.' : 'Your workspace, at a glance.'}</h3><p>{privacyMode === 'private' ? 'Private document collection selected.' : 'Normal document collection selected.'}</p><p>{appHealth?.detail || 'Connection details are shown in the top bar.'}</p><button disabled={isHealthLoading} onClick={refreshAppHealth}><RefreshCw size={14} className={isHealthLoading ? 'animate-spin' : ''} />{isHealthLoading ? 'Checking connection…' : 'Refresh connection'}</button></aside></section>
  </div>;
}
