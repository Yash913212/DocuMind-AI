import { readEventStream } from "../utils/readEventStream";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  FileText,
  Trash2,
  UploadCloud,
  Info,
  X,
  Search,
  MessageSquare,
  GitCompare,
  Plus,
  ShieldCheck,
  Globe,
  Lock,
  Unlock,
  History,
  ArrowUpRight,
  ArrowRight,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import { API_BASE } from "../config";
import { useUI } from "../context/UIContext";
import { useScrollerRef } from "../context/ScrollContext";
import { openDocumentChat } from "../utils/chatSessionStore";
import { Reveal } from "../components/CinematicFX";
import { WorkspaceEntrance } from "../components/WorkspaceEntrance";
import { StudioDialog } from "../components/StudioDialog";
import { workspaceMotion } from "../utils/workspaceMotion";

function formatBytes(bytes, decimals = 1) {
  if (!+bytes) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(dm)} ${sizes[i]}`;
}

function FileCard({ file, index, onDelete, onInfo, onTogglePrivacy, onCompare, activeMode }) {
  const isPrivate = file.privacy_mode === "private";
  const reduced = useReducedMotion();
  return <motion.article className="document-row" layout={!reduced}
    initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
    transition={{ duration: workspaceMotion.interface, delay: Math.min(index, 5) * workspaceMotion.stagger }}>
    <span className="document-row-index">{String(index + 1).padStart(2, "0")}</span>
    <div className="document-format"><FileText size={20} strokeWidth={1.3} /><span>{file.type?.replace(".", "").toUpperCase() || "FILE"}</span></div>
    <button className="document-open" onClick={() => openDocumentChat(file.name, file.privacy_mode || activeMode)}>
      <span>{file.name}</span><small>{file.pages || 0} pages <i>·</i> {file.chunks || 0} chunks <i>·</i> {formatBytes(file.size)}</small>
    </button>
    <span className="document-state">{isPrivate ? <Lock size={12} /> : <Globe size={12} />}{isPrivate ? "Private mode" : "Normal mode"}<small>{file.multimodal_ready ? "Multimodal" : "Text indexed"}</small></span>
    <div className="document-actions">
      <button onClick={() => openDocumentChat(file.name, file.privacy_mode || activeMode)} aria-label={`Chat with ${file.name}`} title="Open conversation"><MessageSquare size={16} /></button>
      <button onClick={() => onInfo(file.name)} aria-label={`Inspect ${file.name}`} title="Metadata & past questions"><Info size={16} /></button>
      <button onClick={() => onTogglePrivacy(file.name, isPrivate ? "normal" : "private")} aria-label={`Move ${file.name} to ${isPrivate ? "normal mode" : "private mode"}`} title="Change document privacy">{isPrivate ? <Lock size={16} /> : <Unlock size={16} />}</button>
      <button onClick={() => onCompare(file.name)} aria-label={`Compare revisions of ${file.name}`} title="Compare revisions"><GitCompare size={16} /></button>
      <button onClick={() => onDelete(file.name)} aria-label={`Delete ${file.name}`} title="Delete document"><Trash2 size={16} /></button>
    </div>
  </motion.article>;
}

export function Library({ onCompare }) {
  const { beginActivity, updateActivity } = useUI();
  const uploadRequest = useRef(null);
  useEffect(() => () => uploadRequest.current?.abort(), []);
  const [scrollerRef] = useScrollerRef();
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [selectedDocInfo, setSelectedDocInfo] = useState(null);
  const [docConversations, setDocConversations] = useState([]);
  const [, setIsInfoLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const { privacyMode, setPrivacyMode, isModeLoading, documents: files, refreshDocuments, isDocsLoading, documentsError, refreshAppHealth, appHealth, isHealthLoading } = useUI();

  const offline = appHealth?.tone === "unavailable";
  const uploadDisabled = offline || isModeLoading || !!uploadProgress;
  const retryConnection = () => Promise.all([refreshDocuments(privacyMode), refreshAppHealth()]);
  const fileInputRef = useRef(null);

  const handleLoadDemoDocument = async () => {
    if (uploadDisabled) return;
    const demoContent = `# Centrifugal Pump Model CP-200 Technical Manual
Document ID: DOC-ENG-2026-CP200
Revision: 3.2
Classification: Standard Engineering

## 1. Operating Conditions and Specifications
The CP-200 centrifugal pump assembly is rated for a maximum operating pressure of 16 bar at a reference temperature of 20°C.
When operating above 60°C, apply the temperature derating curve specified in Table 4.1.
- Maximum Operating Pressure: 16 bar
- Reference Operating Temperature: 20°C
- Maximum Continuous Liquid Temperature: 95°C
- Rotor Nominal Speed: 2950 RPM
- Recommended Inspection Interval: Every 6 months or 2,500 run hours

## 2. Pre-Start Checklist and Startup Procedures
Before powering or priming the assembly, confirm the following steps in sequence:
1. Confirm the suction inlet valve is completely open.
2. Prime the pump casing and ensure zero air locks in the suction line.
3. Verify that the impeller shaft rotates freely by manual turn without binding.
4. Check that mechanical seal barrier fluid is pressurized to 1.5 bar above suction pressure.

## 3. Maintenance Precautions and Electrical Isolation
Before opening the pump casing or conducting mechanical inspections:
- Lock out and tag out (LOTO) the 415V electrical supply.
- Isolate the suction and discharge isolation valves.
- Depressurize residual hydraulic pressure and verify the local pressure gauge reads 0.0 bar.
`;
    const demoFile = new File([demoContent], "CP-200_Pump_Manual.md", { type: "text/markdown" });
    toast.loading("Indexing sample engineering manual…", { id: "demo-upload", duration: 1500 });
    await processFile(demoFile);
  };

  const handleInfo = async (name) => {
    setIsInfoLoading(true);
    setDocConversations([]);
    try {
      const found = files.find((d) => d.name === name);
      if (found) {
        setSelectedDocInfo(found);
        // Fetch past questions/conversations recorded for this document
        try {
          const convRes = await fetch(`${API_BASE}/documents/${encodeURIComponent(name)}/conversations`);
          if (convRes.ok) {
            const convData = await convRes.json();
            setDocConversations(convData);
          }
        } catch (cErr) {
          console.warn("Could not load document conversations", cErr);
        }
      } else {
        toast.error("Document details not found");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to fetch document metadata");
    } finally {
      setIsInfoLoading(false);
    }
  };

  const handleTogglePrivacy = async (filename, newPrivacy) => {
    try {
      const res = await fetch(`${API_BASE}/documents/${encodeURIComponent(filename)}/privacy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ privacy_mode: newPrivacy }),
      });
      if (res.ok) {
        toast.success(
          newPrivacy === "private"
            ? `🔒 "${filename}" moved to Private mode`
            : `🌐 "${filename}" moved to Normal mode`
        );
        refreshDocuments(privacyMode);
        window.dispatchEvent(new Event("documentUpdated"));
      } else {
        toast.error("Failed to update document privacy mode");
      }
    } catch (e) {
      console.error(e);
      toast.error("Network error updating privacy mode");
    }
  };

  const handleDelete = async (filename) => {
    if (!window.confirm(`Are you sure you want to delete ${filename}?`)) return;

    try {
      const res = await fetch(`${API_BASE}/documents/${encodeURIComponent(filename)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        beginActivity("delete", "Document removed", { phase: "done", detail: filename });
        toast.success(`Deleted ${filename}`);
        refreshDocuments(privacyMode);
        window.dispatchEvent(new Event("documentUpdated"));
      } else {
        toast.error("Failed to delete document");
      }
    } catch (err) {
      console.error(err);
      toast.error("Network error while deleting");
    }
  };

  const processFile = async (file) => {
    if (uploadDisabled) return;
    const formData = new FormData();
    formData.append("file", file);

    const controller = new AbortController(); uploadRequest.current = controller;
    const operation = beginActivity("upload", "Sending document…", { detail: file.name });
    setUploadProgress({ phase: "uploading", percent: 0 });

    try {
      const response = await fetch(`${API_BASE}/upload?privacy_mode=${privacyMode}`, {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.detail || "Upload failed");
      }

      let completed = false;
      for await (const data of readEventStream(response.body)) {
        if (data.type === "progress") {
          setUploadProgress({ phase: data.phase, percent: data.percent, detail: data.detail });
          updateActivity(operation, { phase: "indexing", backendPhase: data.phase, percent: data.percent, label: data.phase, detail: data.detail || file.name });
        } else if (data.type === "done") {
          completed = true;
          updateActivity(operation, { phase: "done", label: "Document indexed", detail: `${data.chunks_added} chunks stored` });
          toast.success(`Indexed ${data.filename} (${data.chunks_added} chunks) in ${privacyMode === "private" ? "Private mode" : "Normal mode"}`);
          await refreshDocuments(privacyMode);
          window.dispatchEvent(new Event("documentUpdated"));
        } else if (data.type === "error") {
          throw new Error(data.message || "Document indexing failed.");
        }
      }
      if (!completed) throw new Error("The upload connection ended before indexing completed. Check your library before retrying.");
      setUploadProgress(null);
    } catch (err) {
      console.error(err);
      setUploadProgress(null);
      updateActivity(operation, { phase: "error", label: "Upload not confirmed", detail: err.message });
      toast.error(err.message || "Failed to upload document");
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    setIsDragging(!uploadDisabled);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  // Filtered files
  const filteredFiles = files.filter((f) => {
    const matchesSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (typeFilter === "pdf") return f.type === ".pdf";
    if (typeFilter === "md") return f.type === ".md";
    return true;
  });

  const totalPages = files.reduce((acc, f) => acc + (f.pages || 0), 0);
  const totalChunks = files.reduce((acc, f) => acc + (f.chunks || 0), 0);
  const totalQueries = files.reduce((acc, f) => acc + (f.total_queries || 0), 0);

  const isPrivate = privacyMode === "private";

  return (
    <div
      ref={scrollerRef}
      data-lenis-scroll-container="true"
      className="library-workspace h-full overflow-y-auto relative"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink/90 backdrop-blur-md border-2 border-dashed border-brass rounded-2xl m-6 pointer-events-none">
          <div className="text-brass flex flex-col items-center gap-4">
            <UploadCloud size={64} className="animate-bounce" />
            <h2 className="font-hero text-2xl">Drop document to ingest</h2>
            <p className="font-ui-label text-sm text-fog">
              Ingesting to {isPrivate ? "Private mode" : "Normal mode"}
            </p>
          </div>
        </div>
      )}

      {uploadProgress && (
        <div role="status" aria-live="polite" className="fixed top-6 left-1/2 -translate-x-1/2 z-50 glass-card px-5 py-2.5 rounded-full border border-brass/40 shadow-2xl flex items-center gap-3">
          <UploadCloud size={18} className="text-brass animate-pulse" />
          <span className="font-data-mono text-xs text-parchment">
            {uploadProgress.phase?.toUpperCase() || "PROCESSING"}: {Math.round(uploadProgress.percent)}%
          </span>
          {uploadProgress.detail && (
            <span className="text-xs text-fog font-ui-label">({uploadProgress.detail})</span>
          )}
        </div>
      )}

      <WorkspaceEntrance number="03" eyebrow="Your source material" title={<>Your source <span className="heading-silver">of truth.</span></>}
        description="Collect your manuals, drawings and notes. Search, inspect and build on what you know.">
        <button className="studio-button studio-button-primary" disabled={uploadDisabled} onClick={() => fileInputRef.current?.click()}><Plus size={17} /> Add document <ArrowUpRight size={18} /></button>
      </WorkspaceEntrance>
      <input type="file" ref={fileInputRef} onChange={e => { if (e.target.files?.[0]) processFile(e.target.files[0]); }} accept=".pdf,.docx,.xlsx,.pptx,.md,.txt,.csv,.jpg,.jpeg,.png,.webp" className="hidden" />

      <div className="library-mode-bar" role="group" aria-label="Document privacy mode">
        <div>{[{ mode: "normal", label: "Normal mode", icon: Globe }, { mode: "private", label: "Private mode", icon: Lock }].map(({ mode, label, icon: Icon }) => <button key={mode} disabled={uploadDisabled} aria-pressed={privacyMode === mode} onClick={() => setPrivacyMode(mode)}><Icon size={14} />{label}{privacyMode === mode && <span className="mode-marker" />}</button>)}</div>
        <span>{isPrivate ? "LOCAL RETRIEVAL / PRIVATE SOURCES" : "YOUR DOCUMENTS / CONNECTED CONTEXT"}</span>
      </div>
      {isPrivate && <p className="private-notice"><ShieldCheck size={17} />Private mode keeps this library separate from normal-mode sources and uses your configured local services.</p>}

      <Reveal className="library-composition">
        {offline ? <section className="library-feature signal-panel offline-feature" aria-label="Library connection">
          <span className="instrument-label">DOCUMENT LIBRARY</span>
          <h2>Reconnect your library.</h2>
          <p>Start the document service, then retry to see your sources and resume uploads.</p>
          <button className="studio-button" disabled={isHealthLoading || isDocsLoading} onClick={retryConnection}><RefreshCw size={16} />{isHealthLoading || isDocsLoading ? "Checking connection…" : "Retry connection"}</button>
        </section> : <section className="library-feature signal-panel" aria-label={files.length ? "Featured document" : "Start your library"}>
          <div className="feature-topline"><span>{files.length ? "IN FOCUS / SOURCE 01" : "YOUR NEXT DISCOVERY"}</span><ArrowUpRight size={20} /></div>
          <img className="library-source-art" src="/assets/book/rag-index-page.svg" alt="" aria-hidden="true" />
          <div className="feature-copy"><span className="workspace-kicker">{files.length ? "Continue investigating" : "From document to understanding"}</span><h2>{files.length ? files[0].name : "Great questions start with a source."}</h2><p>{files.length ? `${files[0].pages || 0} pages · ${files[0].tables || 0} tables · ${files[0].figures || 0} figures` : "Add a manual, drawing, spreadsheet or note. Give your next question something to build on."}</p>
          <button className="studio-text-button" disabled={isDocsLoading || !!uploadProgress} onClick={() => files.length ? openDocumentChat(files[0].name, files[0].privacy_mode || privacyMode) : fileInputRef.current?.click()}>{files.length ? "Open conversation" : "Bring your first source"}<ArrowRight size={17} /></button></div>
        </section>}
        <aside className="library-side">
          <section className="library-ledger" aria-label="Library totals"><div className="workspace-kicker">At a glance <span>/ LIVE LIBRARY</span></div><dl>{[["Documents", files.length], ["Pages indexed", totalPages], ["Vector chunks", totalChunks], ["Questions asked", totalQueries]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{isDocsLoading || documentsError ? "—" : value.toLocaleString()}</dd></div>)}</dl></section>

        </aside>
      </Reveal>

      <section className="library-collection" aria-label="Document collection" aria-busy={isDocsLoading}>
        <div className="collection-title"><h2>The collection<span>{isDocsLoading || documentsError ? "—" : String(files.length).padStart(2, "0")}</span></h2><span>SEARCH. INSPECT. CONNECT.</span></div>
        <div className="collection-toolbar"><label className="collection-search"><Search size={17} /><span className="sr-only">Search documents by name</span><input type="search" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Find a document…" /></label>
          <div className="collection-filters" role="group" aria-label="Filter by document format">{[{ id: "all", label: "All formats" }, { id: "pdf", label: "PDF" }, { id: "md", label: "Markdown" }].map(tab => <button key={tab.id} onClick={() => setTypeFilter(tab.id)} aria-pressed={typeFilter === tab.id}>{tab.label}</button>)}</div>
        </div>
        {isDocsLoading ? <div className="library-skeleton" role="status"><span className="sr-only">Loading your document library</span>{[0,1,2].map(i => <div key={i}><span /><span /><span /></div>)}</div>
        : documentsError ? <div className="collection-empty" role="alert"><Info size={24} /><h3>Your library is out of reach.</h3><p>{documentsError}</p><button className="studio-button" onClick={retryConnection}><RefreshCw size={15} />Try again</button></div>
        : filteredFiles.length ? <div className="document-list"><AnimatePresence initial={false}>{filteredFiles.map((file, index) => <FileCard key={file.name} file={file} index={index} onDelete={handleDelete} onInfo={handleInfo} onTogglePrivacy={handleTogglePrivacy} onCompare={onCompare} activeMode={privacyMode} />)}</AnimatePresence></div>
        : <div className="collection-empty"><FileText size={24} /><h3>{files.length ? "No matching sources." : "Your collection starts here."}</h3><p>{files.length ? "Try another name or format to find what you need." : "Upload your first document or load a sample technical manual to test the intelligence pipeline."}</p><div className="flex flex-wrap items-center justify-center gap-3 mt-4"><button className="studio-button studio-button-primary" disabled={!files.length && uploadDisabled} onClick={() => { if (files.length) { setSearchQuery(""); setTypeFilter("all"); } else fileInputRef.current?.click(); }}>{files.length ? "Reset filters" : "Add first document"}<ArrowUpRight size={16} /></button>{!files.length && <button className="studio-button" disabled={uploadDisabled} onClick={handleLoadDemoDocument}><Sparkles size={14} className="text-[var(--brand-red)]" />Load demo manual</button>}</div></div>}
        <div className="collection-footer"><span>{isDocsLoading ? "Loading sources…" : documentsError ? "Connection unavailable" : `${filteredFiles.length} of ${files.length} sources`}</span><span>PDF · DOCX · XLSX · PPTX · MD · TXT · CSV · IMAGES</span></div>
      </section>

      {/* Document Info & Conversation History Modal */}
      <StudioDialog
        open={Boolean(selectedDocInfo)}
        onClose={() => setSelectedDocInfo(null)}
        labelledBy="document-inspector-title"
        className="document-dialog"
      >
        {selectedDocInfo && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            className="bg-[var(--theme-surface)] border border-[var(--theme-border-strong)] p-6 sm:p-8 rounded-lg max-w-2xl w-full max-h-[85vh] overflow-y-auto relative shadow-2xl text-[var(--theme-text)]"
          >
            <button
              aria-label="Close document inspector"
              onClick={() => setSelectedDocInfo(null)}
              className="absolute top-5 right-5 text-[var(--theme-muted)] hover:text-[var(--brand-red)] transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-data-mono bg-[var(--theme-surface-hover)] text-[var(--brand-silver)] border border-[var(--theme-border)]">
                Document Intelligence Inspector
              </span>
              {selectedDocInfo.privacy_mode === "private" ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-data-mono bg-[var(--theme-surface-hover)] text-[var(--brand-silver)] border border-[var(--theme-border)] flex items-center gap-1">
                  <Lock size={10} /> Private mode
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded text-[10px] font-data-mono bg-[var(--theme-bg)] text-[var(--theme-muted)] border border-[var(--theme-border)] flex items-center gap-1">
                  <Globe size={10} /> Normal mode
                </span>
              )}
            </div>

            <h2 id="document-inspector-title" className="font-hero text-2xl text-[var(--theme-text)] mb-6 pr-8 truncate" title={selectedDocInfo.name}>
              {selectedDocInfo.name}
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mb-6">
              <div className="bg-[var(--theme-bg)] p-3.5 rounded-lg border border-[var(--theme-border)] flex flex-col items-center justify-center">
                <span className="font-data-mono text-xl font-bold text-[var(--brand-silver)]">{selectedDocInfo.pages || 0}</span>
                <span className="font-ui-label text-[10px] text-[var(--theme-muted)] uppercase tracking-wider mt-1">Pages</span>
              </div>
              <div className="bg-[var(--theme-bg)] p-3.5 rounded-lg border border-[var(--theme-border)] flex flex-col items-center justify-center">
                <span className="font-data-mono text-xl font-bold text-[var(--theme-text)]">{selectedDocInfo.chunks || 0}</span>
                <span className="font-ui-label text-[10px] text-[var(--theme-muted)] uppercase tracking-wider mt-1">Chunks</span>
              </div>
              <div className="bg-[var(--theme-bg)] p-3.5 rounded-lg border border-[var(--theme-border)] flex flex-col items-center justify-center">
                <span className="font-data-mono text-xl font-bold text-[var(--brand-silver)]">{selectedDocInfo.tables || 0}</span>
                <span className="font-ui-label text-[10px] text-[var(--theme-muted)] uppercase tracking-wider mt-1">Tables</span>
              </div>
              <div className="bg-[var(--theme-bg)] p-3.5 rounded-lg border border-[var(--theme-border)] flex flex-col items-center justify-center">
                <span className="font-data-mono text-xl font-bold text-[var(--brand-red)]">{selectedDocInfo.figures || 0}</span>
                <span className="font-ui-label text-[10px] text-[var(--theme-muted)] uppercase tracking-wider mt-1">Figures</span>
              </div>
            </div>

            {/* Past Inquiries & Questions Section */}
            <div className="mb-6 p-4 rounded-lg bg-[var(--theme-bg)] border border-[var(--theme-border)]">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <History size={16} className="text-[var(--brand-red)]" />
                  <h3 className="font-ui font-semibold text-sm text-[var(--theme-text)]">
                    Past Questions & Conversation Memory
                  </h3>
                </div>
                <span className="font-data-mono text-xs text-[var(--brand-silver)]">
                  {selectedDocInfo.total_queries || 0} query(s) recorded
                </span>
              </div>

              {docConversations && docConversations.length > 0 && docConversations[0]?.messages?.length > 0 ? (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {docConversations[0].messages
                    .filter((m) => m.role === "user")
                    .map((m, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-[var(--theme-surface)] border border-[var(--theme-border)] text-xs text-[var(--theme-text)] flex items-start gap-2"
                      >
                        <span className="text-[var(--brand-red)] font-bold">Q{idx + 1}:</span>
                        <span className="line-clamp-2">{m.content}</span>
                      </div>
                    ))}
                </div>
              ) : selectedDocInfo.last_query ? (
                <div className="p-2.5 rounded-lg bg-[var(--theme-surface)] border border-[var(--theme-border)] text-xs text-[var(--theme-text)] flex items-start gap-2">
                  <span className="text-[var(--brand-red)] font-bold">Latest:</span>
                  <span>"{selectedDocInfo.last_query}"</span>
                </div>
              ) : (
                <p className="text-xs text-[var(--theme-muted)] italic py-2">
                  No questions have been asked for this document yet. Click below to start inquiring.
                </p>
              )}
            </div>

            <div className="space-y-2.5 bg-[var(--theme-bg)] p-4 rounded-lg border border-[var(--theme-border)] text-xs font-data-mono text-[var(--theme-muted)]">
              <div className="flex justify-between">
                <span>File Size:</span>
                <span className="text-[var(--theme-text)]">{formatBytes(selectedDocInfo.size)}</span>
              </div>
              <div className="flex justify-between">
                <span>Multimodal Status:</span>
                <span className="text-[var(--brand-silver)]">
                  {selectedDocInfo.multimodal_ready ? "Ready (Page-Aware Extracted)" : "Standard Text"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Privacy Tier:</span>
                <span className={selectedDocInfo.privacy_mode === "private" ? "text-[var(--brand-silver)]" : "text-[var(--theme-text)]"}>
                  {selectedDocInfo.privacy_mode === "private" ? "Private mode" : "Normal mode"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Uploaded At:</span>
                <span className="text-[var(--theme-text)]">
                  {selectedDocInfo.uploaded_at ? new Date(selectedDocInfo.uploaded_at).toLocaleString() : "Pre-indexed"}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-between items-center gap-3">
              <button
                onClick={() => {
                  handleTogglePrivacy(
                    selectedDocInfo.name,
                    selectedDocInfo.privacy_mode === "private" ? "normal" : "private"
                  );
                  setSelectedDocInfo((prev) => ({
                    ...prev,
                    privacy_mode: prev.privacy_mode === "private" ? "normal" : "private",
                  }));
                }}
                className="px-4 py-2 rounded-lg border border-[var(--theme-border)] text-[var(--theme-muted)] hover:text-[var(--theme-text)] text-xs font-ui-label cursor-pointer transition-colors"
              >
                {selectedDocInfo.privacy_mode === "private" ? "Move to normal mode" : "Move to private mode"}
              </button>

              <div className="flex gap-2">
                <button
                  onClick={() => setSelectedDocInfo(null)}
                  className="px-4 py-2 rounded-lg text-[var(--theme-muted)] hover:text-[var(--theme-text)] text-xs font-ui-label cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    const docName = selectedDocInfo.name;
                    const mode = selectedDocInfo.privacy_mode || privacyMode;
                    setSelectedDocInfo(null);
                    openDocumentChat(docName, mode);
                  }}
                  className="studio-button studio-button-primary px-5 py-2 text-xs font-ui-label transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <MessageSquare size={14} />
                  <span>Open Past Conversation</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </StudioDialog>
    </div>
  );
}
