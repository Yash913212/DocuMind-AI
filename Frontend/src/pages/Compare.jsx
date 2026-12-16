import { navigateWorkspace } from "../utils/workspaceRoutes";
import { WorkspaceEntrance } from "../components/WorkspaceEntrance";
import React, { useEffect, useRef, useState } from "react";
import { ComparisonResults } from "../components/ComparisonResults";
import {
  GitCompare,
  Hash,
  Table as TableIcon,
  ArrowRight,
  ShieldAlert,
  RefreshCw,
  Lock,
  Clock,
  Equal,
} from "lucide-react";
import { useUI } from "../context/UIContext";
import { useScrollEngine, useScrollerRef } from "../context/ScrollContext";
import { printReport, comparisonReport } from "../utils/reviewEvidence";
import { API_BASE } from "../config";
import { CompareHistoryDrawer } from "../components/CompareHistoryDrawer";
import {
  clearCompareHistory,
  deleteCompareEntry,
  loadCompareHistory,
  saveCompareEntry,
} from "../utils/compareHistoryStore";

export function Compare({ baseline = "" }) {
  const [scrollerRef] = useScrollerRef();
  const { lenis } = useScrollEngine();
  const { openInspector, documents, isDocsLoading, privacyMode, beginActivity, updateActivity } = useUI();
  const [chosenA, setDocA] = useState(baseline);
  const [chosenB, setDocB] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [historyEntries, setHistoryEntries] = useState(() => loadCompareHistory(privacyMode));
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState(null);

  const pendingRequest = useRef(null);
  useEffect(() => () => pendingRequest.current?.abort(), []);

  const awaitingDocuments = isDocsLoading && documents.length === 0;
  const hasFile = name => documents.some(doc => doc.name === name);
  const docA = !documents.length || hasFile(chosenA) ? chosenA : documents[0].name;
  const docB = chosenB === null
    ? (baseline ? "" : documents.find(doc => doc.name !== docA)?.name || "")
    : !documents.length || hasFile(chosenB) ? chosenB : "";
  const changeSelection = (setter, value) => {
    setter(value);
    setResult(null);
    setError(null);
    setActiveHistoryId(null);
  };

  const handleSelectHistoryEntry = (entry) => {
    if (!entry || loading) return;
    setDocA(entry.doc_a);
    setDocB(entry.doc_b);
    setResult(entry);
    setActiveHistoryId(entry.id);
    setError(null);
    setIsHistoryOpen(false);
  };

  const handleDeleteHistoryEntry = (id) => {
    const remaining = deleteCompareEntry(id, privacyMode);
    setHistoryEntries(remaining);
    if (activeHistoryId === id) {
      setActiveHistoryId(null);
    }
  };

  const handleClearHistory = () => {
    clearCompareHistory(privacyMode);
    setHistoryEntries([]);
    setActiveHistoryId(null);
  };

  const handleCompare = async () => {
    if (!docA || !docB || docA === docB) {
      setError("Select two different indexed documents to compare.");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    setActiveHistoryId(null);

    pendingRequest.current?.abort();
    const controller = new AbortController();
    pendingRequest.current = controller;
    const operation = beginActivity("compare", "Matching passages");
    try {
      const res = await fetch(`${API_BASE}/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc_a: docA, doc_b: docB, privacy_mode: privacyMode }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const failure = await res.json().catch(() => ({}));
        throw new Error(typeof failure.detail === 'string' ? failure.detail : `Comparison failed with status ${res.status}`);
      }

      const data = await res.json();
      if (controller.signal.aborted) return;
      setResult(data);
      updateActivity(operation, { phase: "done", label: "Comparison ready" });
      const { entry, entries } = saveCompareEntry({
        doc_a: docA,
        doc_b: docB,
        privacyMode,
        result: data,
      });
      setHistoryEntries(entries);
      setActiveHistoryId(entry?.id || null);
      if (!entry) setError('The comparison is ready, but browser storage is full or unavailable. This result was not saved to history.');
    } catch (err) {
      updateActivity(operation, { phase: "error", label: "Comparison stopped" });
      if (controller.signal.aborted) return;
      setError(err.message || "Could not compare these files. Check the document service and try again.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (!lenis) return;
    const frame = requestAnimationFrame(() => lenis.resize());
    return () => cancelAnimationFrame(frame);
  }, [lenis, result]);

  return (
    <div
      ref={scrollerRef}
      data-lenis-scroll-container="true"
      className="compare-workspace studio-tool h-full flex-1 min-h-0 flex flex-col py-4 sm:py-8 px-4 sm:px-8 relative w-full overflow-y-auto"
    >
      {/* Cinematic Ambient Atmosphere */}

      <div className="tool-entrance"><WorkspaceEntrance number="04" eyebrow="Document comparison" title="What aligns. What differs." description="Compare two files using their actual content. See matching portions, differences, and what appears only in each file.">{privacyMode === "private" && <span className="workspace-kicker"><Lock size={13} />Private workspace</span>}</WorkspaceEntrance></div>

      <main className="shrink-0 max-w-5xl mx-auto w-full space-y-6 pb-12 relative z-10">
        {/* Document Selection Card */}
        <div className="compare-select-panel">
          <div className="compare-panel-label">
            <span className="instrument-label">CHOOSE TWO DOCUMENTS TO COMPARE</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsHistoryOpen(true)}
                className="studio-button !py-1.5 !px-3 !text-xs"
                title="Open saved comparison history"
                disabled={loading}
              >
                <Clock size={14} />
                <span>History</span>
                {historyEntries.length > 0 && (
                  <span className="font-data-mono text-[11px] opacity-80">
                    ({historyEntries.length})
                  </span>
                )}
              </button>
              <GitCompare size={22} />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* Document A */}
            <div className="space-y-2">
              <label className="block font-ui-label text-xs uppercase tracking-wider text-fog">
                File A
              </label>
              {awaitingDocuments || documents.length > 0 ? (
                <select
                  aria-label="First file"
                  value={awaitingDocuments ? "" : docA}
                  disabled={loading || awaitingDocuments}
                  onChange={(e) => changeSelection(setDocA, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass transition-colors"
                >
                  {awaitingDocuments && <option value="">Loading documents…</option>}
                  {documents.map((d) => (
                    <option key={`a-${d.name}`} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="e.g., Manual_Rev_A.pdf"
                  aria-label="First file"
                  value={docA}
                  disabled={loading}
                  onChange={(e) => changeSelection(setDocA, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass"
                />
              )}
            </div>

            {/* Document B */}
            <div className="space-y-2">
              <label className="block font-ui-label text-xs uppercase tracking-wider text-fog">
                File B
              </label>
              {awaitingDocuments || documents.length > 0 ? (
                <select
                  aria-label="Second file"
                  value={awaitingDocuments ? "" : docB}
                  disabled={loading || awaitingDocuments}
                  onChange={(e) => changeSelection(setDocB, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass transition-colors"
                >
                  <option value="" disabled>{awaitingDocuments ? "Loading documents…" : "Select the second file"}</option>
                  {documents.map((d) => (
                    <option key={`b-${d.name}`} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="e.g., Manual_Rev_B.pdf"
                  aria-label="Second file"
                  value={docB}
                  disabled={loading}
                  onChange={(e) => changeSelection(setDocB, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass"
                />
              )}
            </div>
          </div>

          <div className="compare-submit mt-5 flex flex-wrap items-center justify-end gap-3">
            {(!docA || !docB || docA === docB) && <small>Select two different documents to compare.</small>}
            <button
              onClick={handleCompare}
              disabled={loading || !docA || !docB || docA === docB}
              className={`px-6 py-2.5 rounded-xl font-ui-label text-sm uppercase tracking-wider flex items-center gap-2 transition-all shadow-md ${loading
                ? "bg-fog/20 text-fog cursor-not-allowed"
                : "btn-signal text-white hover:scale-[1.02] active:scale-[0.98]"
                }`}
            >
              {loading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Comparing file contents…
                </>
              ) : (
                <>
                  <GitCompare size={16} />
                  Compare Documents
                </>
              )}
            </button>
          </div>
        </div>

        {!result && <section className="compare-explainer signal-panel"><span className="instrument-label">SIDE-BY-SIDE DOCUMENT INTELLIGENCE</span><h2>See what matches.<br />Spot what differs.</h2><div className="compare-capabilities">{[[Equal, 'Matching portions', 'Read the actual passages present in both files.'], [Hash, 'Different portions', 'Compare changed wording and values with page references.'], [TableIcon, 'Each file’s contents', 'See unmatched material and read both files side by side.']].map(([Icon, title, copy]) => <div key={title}><Icon size={23} strokeWidth={1.3} /><h3>{title}</h3><p>{copy}</p></div>)}</div>{documents.length < 2 && <button className="studio-button" onClick={() => { navigateWorkspace("library"); }}>Add documents <ArrowRight size={15} /></button>}</section>}

        {error && (
          <div role="alert" className="p-4 rounded-xl bg-rust/20 border border-rust/40 text-rust flex items-center gap-3">
            <ShieldAlert size={20} />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {result && <button className="studio-button" onClick={() => printReport("DocuMind comparison", comparisonReport(result))}>Print findings / Save PDF</button>}
        {result && <ComparisonResults key={activeHistoryId || 'current'} result={result} onInspect={openInspector} />}
      </main>

      <CompareHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        entries={historyEntries}
        activeEntryId={activeHistoryId}
        privacyMode={privacyMode}
        onSelectEntry={handleSelectHistoryEntry}
        onDeleteEntry={handleDeleteHistoryEntry}
        onClearAll={handleClearHistory}
      />
    </div>
  );
}
