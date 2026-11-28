import { navigateWorkspace } from "../utils/workspaceRoutes";
import { WorkspaceEntrance } from "../components/WorkspaceEntrance";
import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  GitCompare,
  AlertTriangle,
  FileText,
  Hash,
  Table as TableIcon,
  Tag,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Lock,
  Clock,
} from "lucide-react";
import { useUI } from "../context/UIContext";
import { useScrollEngine, useScrollerRef } from "../context/ScrollContext";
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
  const { openInspector, documents, isDocsLoading, privacyMode } = useUI();
  const [chosenA, setDocA] = useState(baseline);
  const [chosenB, setDocB] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [activeFilter, setActiveFilter] = useState("all");
  const [historyEntries, setHistoryEntries] = useState(() => loadCompareHistory(privacyMode));
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState(null);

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
    setActiveFilter("all");
    setActiveHistoryId(null);
  };

  const handleSelectHistoryEntry = (entry) => {
    if (!entry) return;
    setDocA(entry.doc_a);
    setDocB(entry.doc_b);
    setResult({
      doc_a: entry.doc_a,
      doc_b: entry.doc_b,
      aligned_sections: entry.aligned_sections,
      summary: entry.summary,
      changes: entry.changes,
    });
    setActiveHistoryId(entry.id);
    setError(null);
    setActiveFilter("all");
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

    try {
      const res = await fetch(`${API_BASE}/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc_a: docA, doc_b: docB }),
      });

      if (!res.ok) {
        throw new Error(`Comparison failed with status ${res.status}`);
      }

      const data = await res.json();
      setResult(data);
      const { entry, entries } = saveCompareEntry({
        doc_a: docA,
        doc_b: docB,
        privacyMode,
        result: data,
      });
      setHistoryEntries(entries);
      setActiveHistoryId(entry?.id || null);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to compare document revisions.");
    } finally {
      setLoading(false);
    }
  };

  const filteredChanges = result?.changes
    ? result.changes.filter((c) => {
        if (activeFilter === "all") return true;
        if (activeFilter === "critical") return c.severity === "critical";
        return c.category === activeFilter;
      })
    : [];

  useEffect(() => {
    if (!lenis) return;
    const frame = requestAnimationFrame(() => lenis.resize());
    return () => cancelAnimationFrame(frame);
  }, [lenis, result, activeFilter]);

  const getCategoryIcon = (category) => {
    switch (category) {
      case "value":
        return <Hash size={16} className="text-[#e10600]" />;
      case "warning":
        return <AlertTriangle size={16} className="text-[#e10600]" />;
      case "table":
        return <TableIcon size={16} className="text-[#c0c0c0]" />;
      case "label":
        return <Tag size={16} className="text-[#c0c0c0]" />;
      default:
        return <FileText size={16} className="text-parchment" />;
    }
  };

  const getSeverityBadge = (severity) => {
    switch (severity) {
      case "critical":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-data-mono uppercase tracking-wider bg-[#e10600]/20 text-[#e10600] border border-[#e10600]/40 font-semibold shadow-[0_0_12px_rgba(225,6,0,0.25)]">
            Critical
          </span>
        );
      case "warning":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-data-mono uppercase tracking-wider bg-[#c0c0c0]/15 text-[#c0c0c0] border border-[#c0c0c0]/30 font-medium">
            Warning
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-data-mono uppercase tracking-wider bg-ink/60 text-fog border border-fog/20">
            Info
          </span>
        );
    }
  };

  return (
    <div
      ref={scrollerRef}
      data-lenis-scroll-container="true"
      className="compare-workspace studio-tool h-full flex flex-col py-4 sm:py-8 px-4 sm:px-8 relative w-full overflow-y-auto"
    >
      {/* Cinematic Ambient Atmosphere */}

<div className="tool-entrance"><WorkspaceEntrance number="04" eyebrow="Revision intelligence" title="Every change. In context." description="Compare two document revisions. Inspect changed specifications, numerical values, and their source references.">{privacyMode === "private" && <span className="workspace-kicker"><Lock size={13} />Private workspace</span>}</WorkspaceEntrance></div>

      <main className="flex-1 max-w-5xl mx-auto w-full space-y-6 pb-12 relative z-10">
        {/* Document Selection Card */}
        <div className="compare-select-panel">
          <div className="compare-panel-label">
            <span className="instrument-label">CHOOSE TWO REVISIONS</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsHistoryOpen(true)}
                className="studio-button !py-1.5 !px-3 !text-xs"
                title="Open saved comparison history"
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
            {/* Revision A */}
            <div className="space-y-2">
              <label className="block font-ui-label text-xs uppercase tracking-wider text-fog">
                Revision A (Baseline / Older)
              </label>
              {awaitingDocuments || documents.length > 0 ? (
                <select
                  aria-label="Baseline revision"
                  value={awaitingDocuments ? "" : docA}
                  disabled={loading || awaitingDocuments}
                  onChange={(e) => changeSelection(setDocA, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass transition-colors"
                >
                  {awaitingDocuments && <option value="">Loading documents…</option>}
                  {documents.map((d) => (
                    <option key={`a-${d.name}`} value={d.name}>
                      {d.name} ({d.chunks} chunks)
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="e.g., Manual_Rev_A.pdf"
                  aria-label="Baseline revision"
                  value={docA}
                  disabled={loading}
                  onChange={(e) => changeSelection(setDocA, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass"
                />
              )}
            </div>

            {/* Revision B */}
            <div className="space-y-2">
              <label className="block font-ui-label text-xs uppercase tracking-wider text-fog">
                Revision B (Target / Newer)
              </label>
              {awaitingDocuments || documents.length > 0 ? (
                <select
                  aria-label="Target revision"
                  value={awaitingDocuments ? "" : docB}
                  disabled={loading || awaitingDocuments}
                  onChange={(e) => changeSelection(setDocB, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass transition-colors"
                >
                  <option value="" disabled>{awaitingDocuments ? "Loading documents…" : "Select a target revision"}</option>
                  {documents.map((d) => (
                    <option key={`b-${d.name}`} value={d.name}>
                      {d.name} ({d.chunks} chunks)
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="e.g., Manual_Rev_B.pdf"
                  aria-label="Target revision"
                  value={docB}
                  disabled={loading}
                  onChange={(e) => changeSelection(setDocB, e.target.value)}
                  className="w-full bg-ink border border-fog/20 rounded-xl px-4 py-2.5 text-sm text-parchment focus:outline-none focus:border-brass"
                />
              )}
            </div>
          </div>

          <div className="compare-submit mt-5 flex flex-wrap items-center justify-end gap-3">
            {(!docA || !docB || docA === docB) && <small>Select two different revisions to compare.</small>}
            <button
              onClick={handleCompare}
              disabled={loading || !docA || !docB || docA === docB}
              className={`px-6 py-2.5 rounded-xl font-ui-label text-sm uppercase tracking-wider flex items-center gap-2 transition-all shadow-md ${
                loading
                  ? "bg-fog/20 text-fog cursor-not-allowed"
                  : "btn-signal text-white hover:scale-[1.02] active:scale-[0.98]"
              }`}
            >
              {loading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Analyzing Differences...
                </>
              ) : (
                <>
                  <GitCompare size={16} />
                  Compare Revisions
                </>
              )}
            </button>
          </div>
        </div>

        {!result && <section className="compare-explainer signal-panel"><span className="instrument-label">EVERY REVISION TELLS A STORY</span><h2>See what changed.<br />Understand what matters.</h2><div className="compare-capabilities">{[[Hash, 'Specifications', 'Spot numerical and unit changes.'],[ShieldAlert, 'Warnings', 'Review changed safety language.'],[TableIcon, 'Tables & labels', 'Follow changes to their source.']].map(([Icon,title,copy])=><div key={title}><Icon size={23} strokeWidth={1.3}/><h3>{title}</h3><p>{copy}</p></div>)}</div>{documents.length<2&&<button className="studio-button" onClick={()=>{navigateWorkspace("library");}}>Add document revisions <ArrowRight size={15}/></button>}</section>}

        {error && (
          <div className="p-4 rounded-xl bg-rust/20 border border-rust/40 text-rust flex items-center gap-3">
            <ShieldAlert size={20} />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {/* Comparison Results */}
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Summary Banner */}
            <div className="bg-indigo/40 p-5 rounded-2xl border border-brass/20 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fog/10 pb-3">
                <span className="font-ui-label text-xs uppercase tracking-widest text-brass">
                  Engineering Change Summary
                </span>
                <span className="font-data-mono text-xs text-fog">
                  {result.aligned_sections} Aligned Sections Analyzed
                </span>
              </div>
              <p className="text-sm sm:text-base text-parchment/90 leading-relaxed">
                {result.summary}
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap gap-2 pt-2">
              {[
                { id: "all", label: `All Changes (${result.changes?.length || 0})` },
                {
                  id: "critical",
                  label: `Critical (${
                    result.changes?.filter((c) => c.severity === "critical").length || 0
                  })`,
                },
                {
                  id: "value",
                  label: `Values (${
                    result.changes?.filter((c) => c.category === "value").length || 0
                  })`,
                },
                {
                  id: "warning",
                  label: `Warnings (${
                    result.changes?.filter((c) => c.category === "warning").length || 0
                  })`,
                },
                {
                  id: "table",
                  label: `Tables (${
                    result.changes?.filter((c) => c.category === "table").length || 0
                  })`,
                },
                {
                  id: "label",
                  label: `Labels (${
                    result.changes?.filter((c) => c.category === "label").length || 0
                  })`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl font-ui-label text-xs transition-all ${
                    activeFilter === tab.id
                      ? "btn-signal text-white font-semibold shadow-md shadow-brass/30 scale-[1.02]"
                      : "bg-indigo text-fog hover:text-parchment border border-fog/15 hover:border-fog/30"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Change Items List */}
            <div className="space-y-3.5">
              {filteredChanges.length > 0 ? (
                filteredChanges.map((change, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="p-5 rounded-2xl bg-indigo/85 border border-fog/15 hover:border-brass/50 transition-all duration-300 shadow-lg hover:shadow-[0_12px_36px_-10px_rgba(225,6,0,0.18)] space-y-3.5 backdrop-blur-md"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 rounded-lg bg-ink/60 border border-fog/15">
                          {getCategoryIcon(change.category)}
                        </div>
                        <span className="font-ui text-base text-parchment font-semibold">
                          {change.item}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {getSeverityBadge(change.severity)}
                      </div>
                    </div>

                    {/* Old vs New Value Diff Box */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                      {/* Old Value */}
                      <div className="p-3.5 rounded-xl bg-[#e10600]/8 border border-[#e10600]/25 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-ui-label uppercase tracking-wider text-[#e10600]">
                          <span className="font-semibold">Revision A (Baseline)</span>
                          {change.page_old && (
                            <button
                              onClick={() =>
                                openInspector(
                                  `## Revision A Reference\n\n**Document:** ${result.doc_a}\n**Page:** ${change.page_old}\n\n**Item:** ${change.item}\n\n**Value:** ${change.old_value || "N/A"}\n\n${change.details || ""}`
                                )
                              }
                              className="hover:underline flex items-center gap-0.5 text-fog hover:text-[#e10600] transition-colors"
                            >
                              Page {change.page_old} <ExternalLink size={10} />
                            </button>
                          )}
                        </div>
                        <div className="font-data-mono text-sm text-parchment/70 line-through decoration-[#e10600]/80 break-words">
                          {change.old_value || "— Not Specified —"}
                        </div>
                      </div>

                      {/* New Value */}
                      <div className="p-3.5 rounded-xl bg-ink/70 border border-fog/20 space-y-1.5 shadow-inner">
                        <div className="flex items-center justify-between text-[11px] font-ui-label uppercase tracking-wider text-[#c0c0c0]">
                          <span className="flex items-center gap-1 font-semibold text-parchment">
                            <ArrowRight size={12} className="text-[#e10600]" /> Revision B (Updated)
                          </span>
                          {change.page_new && (
                            <button
                              onClick={() =>
                                openInspector(
                                  `## Revision B Reference\n\n**Document:** ${result.doc_b}\n**Page:** ${change.page_new}\n\n**Item:** ${change.item}\n\n**Value:** ${change.new_value || "N/A"}\n\n${change.details || ""}`
                                )
                              }
                              className="hover:underline flex items-center gap-0.5 text-fog hover:text-parchment transition-colors"
                            >
                              Page {change.page_new} <ExternalLink size={10} />
                            </button>
                          )}
                        </div>
                        <div className="font-data-mono text-sm text-parchment font-semibold break-words">
                          {change.new_value || "— Removed / N/A —"}
                        </div>
                      </div>
                    </div>

                    {/* Change Details */}
                    {change.details && (
                      <p className="text-xs text-fog leading-relaxed pt-1 border-t border-fog/10">
                        {change.details}
                      </p>
                    )}
                  </motion.div>
                ))
              ) : (
                <div className="p-8 text-center text-fog rounded-2xl bg-ink/30 border border-fog/10">
                  <CheckCircle2 size={32} className="mx-auto mb-2 text-moss" />
                  <p className="text-sm">No changes match the selected filter category.</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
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
