import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, ChevronDown, FileText, Network, Search } from "lucide-react";
import { API_BASE } from "../config";
import { useUI } from "../context/UIContext";
import { navigateWorkspace } from "../utils/workspaceRoutes";
import "../styles/document-map.css";

const AdvancedMap = lazy(() => import("./AdvancedMap"));
const BRANCH_COUNT = 4;

function countLabel(n, noun) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function branchLabel(section) {
  return section.part ? `${section.title} · Part ${section.part}` : section.title;
}

function DocumentPicker({ files, selected, choose }) {
  const [search, setSearch] = useState("");
  const matches = files.filter(file => file.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <aside className="dm-files">
    <label className="dm-mobile">Document
      <select value={selected} onChange={e => choose(e.target.value)}>
        {files.map(file => <option key={file.name}>{file.name}</option>)}
      </select>
    </label>
    <div className="dm-picker">
      <h2>Documents <span>{files.length}</span></h2>
      <label className="dm-input"><Search size={16} />
        <input type="search" aria-label="Find a document" placeholder="Find a document"
          value={search} onChange={e => setSearch(e.target.value)} />
      </label>
      <div className="dm-list">
        {matches.map(file => <button key={file.name} onClick={() => choose(file.name)}
          aria-pressed={file.name === selected} title={file.name}>
          <FileText size={19} strokeWidth={1.5} />
          <span><strong dir="auto">{file.name}</strong>
            <small>{file.pages ? countLabel(file.pages, "page") : countLabel(file.chunks, "passage")}</small>
          </span>
        </button>)}
        {!matches.length && <p role="status">No matching documents.</p>}
      </div>
    </div>
  </aside>;
}

function Branches({ sections, index, select }) {
  const start = Math.floor(index / BRANCH_COUNT) * BRANCH_COUNT;
  const branches = sections.slice(start, start + BRANCH_COUNT);
  const mid = branches.length * 26;
  return <nav className="dm-tree" aria-label="Document sections">
    <div className="dm-root">Contents<small>{countLabel(sections.length, "section")}</small></div>
    <svg viewBox={`0 0 100 ${2 * mid}`} style={{ height: 2 * mid }} preserveAspectRatio="none" aria-hidden="true">
      {branches.map((_, i) => {
        const y = 26 + i * 52;
        return <path key={i} data-active={index === start + i}
          d={`M 0 ${mid} C 50 ${mid} 50 ${y} 100 ${y}`} vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
    <div className="dm-nodes">
      {branches.map((item, i) => <button key={start + i} aria-pressed={index === start + i}
        onClick={() => select(start + i)} title={branchLabel(item)}>
        <span>{String(start + i + 1).padStart(2, "0")}</span>
        <strong dir="auto">{branchLabel(item)}</strong>
        {item.page_number && <small>p. {item.page_number}</small>}
      </button>)}
    </div>
  </nav>;
}

function Reader({ current, name }) {
  const { openInspector } = useUI();
  const { title, text, source_anchor: anchor, chunk_type: kind } = current;
  const suffix = ` · ${title}`;
  const location = anchor.endsWith(suffix) ? anchor.slice(0, -suffix.length) : anchor;
  const firstLine = text.split("\n", 1)[0].trim();
  const separateHeading = title !== text && !(title.endsWith("…") && text.startsWith(title.slice(0, -1)));
  const body = separateHeading && firstLine === title ? text.slice(firstLine.length).trimStart() : text;
  return <article className="dm-reader">
    <div>
      <small aria-live="polite">{location}{kind !== "text" && ` · ${kind.replaceAll("_", " ")}`}</small>
      <button onClick={() => openInspector({ source: { ...current, document: name } })}>Inspect source <ArrowUpRight size={15} /></button>
    </div>
    {separateHeading && <h3 dir="auto">{branchLabel(current)}</h3>}
    <p dir="auto" className={kind === "table" ? "dm-table" : ""}>{body}</p>
  </article>;
}

function Contents({ name, mode }) {
  const { closeInspector } = useUI();
  const [sections, setSections] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [index, setIndex] = useState(0);
  const [advanced, setAdvanced] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch(`${API_BASE}/documents/${encodeURIComponent(name)}/map?privacy_mode=${mode}`,
          { signal, cache: "no-store" });
        if (!response.ok) {
          const detail = await response.json().catch(() => null);
          throw new Error(typeof detail?.detail === "string" ? detail.detail : "Unable to load this document.");
        }
        const result = await response.json();
        if (result.document !== name || !Array.isArray(result.sections)) throw new Error("Unexpected document response.");
        if (!signal.aborted) setSections(result.sections);
      } catch (reason) {
        if (!signal.aborted) setError(reason instanceof TypeError ? "Cannot reach the document service." : reason.message);
      }
    }
    void load();
    return () => controller.abort();
  }, [name, mode, retry]);

  function select(next) {
    closeInspector();
    setIndex(next);
  }

  const current = sections?.[index];
  if (advanced) return <Suspense fallback={<p className="dm-message" role="status">Opening connections…</p>}>
    <AdvancedMap documentName={name} onBack={() => { closeInspector(); setAdvanced(false); }} />
  </Suspense>;

  return <section className="dm-sheet" aria-label="Selected document">
    <header className="dm-file-bar">
      <BookOpen size={21} />
      <h2 dir="auto">{name}</h2>
      <div>
        {current && <button onClick={() => { closeInspector(); setAdvanced(true); }}>
          <Network size={15} /> Connections
        </button>}
        <a href={`${API_BASE}/files/${encodeURIComponent(name)}`} target="_blank" rel="noreferrer">
          Open original <ArrowUpRight size={15} />
        </a>
      </div>
    </header>
    {error ? <div className="dm-message" role="alert">{error}
      <button className="dm-action" onClick={() => { setError(""); setRetry(n => n + 1); }}>Try again</button>
    </div> : !current ? <p className="dm-message" role="status">{sections
      ? "No readable text was indexed. Open the original or re-upload the file with OCR."
      : "Loading document contents…"}</p> : <>
      <Branches sections={sections} index={index} select={select} />
      <div className="dm-controls">
        <button className="dm-action" aria-label="Previous section" disabled={index === 0} onClick={() => select(index - 1)}>
          <ArrowLeft size={16} /> <span>Previous</span>
        </button>
        <label>Section
          <span className="dm-jump">{index + 1}<ChevronDown size={13} />
          <select aria-label="Jump to section" value={index} onChange={e => select(Number(e.target.value))}>
            {sections.map((s, i) => <option value={i} key={i}>{i + 1} · {branchLabel(s)}</option>)}
          </select></span>
          of {sections.length}
        </label>
        <button className="dm-action" aria-label="Next section" disabled={index === sections.length - 1} onClick={() => select(index + 1)}>
          <span>Next</span> <ArrowRight size={16} />
        </button>
      </div>
      <Reader current={current} name={name} key={index} />
    </>}
  </section>;
}

export function KnowledgeMap({ selectedName, onSelect }) {
  const { documents, privacyMode, isDocsLoading, isModeLoading, documentsError, retryWorkspace, closeInspector } = useUI();
  const file = documents.find(doc => doc.name === selectedName) || documents[0];
  const scrollArea = useRef(null);
  function choose(name) {
    closeInspector();
    scrollArea.current.scrollTop = 0;
    onSelect(name);
  }
  return <div className="document-map" ref={scrollArea}>
    <header className="dm-intro">
      <div>
        <h1>Knowledge <em>map</em></h1>
        <p>Choose a document, then select a branch to read its contents.</p>
      </div>
      <button className="dm-action" onClick={() => { closeInspector(); navigateWorkspace("library"); }}>
        Open library <ArrowRight size={16} />
      </button>
    </header>
    {isModeLoading || isDocsLoading ? <p className="dm-message" role="status">Loading documents…</p>
      : documentsError ? <div className="dm-message" role="alert">{documentsError}
        <button className="dm-action" onClick={retryWorkspace}>Reconnect</button>
      </div> : !file ? <p className="dm-message">Add a document in the library to see its map in this workspace.</p>
      : <div className="dm-layout">
        <DocumentPicker files={documents} selected={file.name} choose={choose} />
        <Contents key={file.name} name={file.name} mode={privacyMode} />
      </div>}
  </div>;
}
