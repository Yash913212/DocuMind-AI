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
  Equal,
  Layers,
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
  const [activeScope, setActiveScope] = useState("both"); // "both" | "similarities" | "differences"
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
    setActiveScope("both");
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
      similarities: Array.isArray(entry.similarities) ? entry.similarities : [],
      total_similarities: Array.isArray(entry.similarities) ? entry.similarities.length : 0,
      changes: Array.isArray(entry.changes) ? entry.changes : [],
      total_changes: Array.isArray(entry.changes) ? entry.changes.length : 0,
    });
    setActiveHistoryId(entry.id);
    setError(null);
    setActiveScope("both");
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
    setActiveScope("both");
    setActiveFilter("all");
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

  const similaritiesList = Array.isArray(result?.similarities) ? result.similarities : [];
  const changesList = Array.isArray(result?.changes) ? result.changes : [];
  const filteredChanges = changesList.filter((c) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "critical") return c.severity === "critical";
    return c.category === activeFilter;
  });

  useEffect(() => {
    if (!lenis) return;
    const frame = requestAnimationFrame(() => lenis.resize());
    return () => cancelAnimationFrame(frame);
  }, [lenis, result, activeScope, activeFilter]);

  const getCategoryIcon = (category) => {
    switch (category) {
      case "value":
        return <Hash size={16} className="text-[#e10600]" />;
      case "warning":
        return <AlertTriangle size={16} className="text-[#e10600]" />;
      case "table":
        return <TableIcon size={16} style={{ color: "var(--theme-text-muted)" }} />;
      case "label":
        return <Tag size={16} style={{ color: "var(--theme-text-muted)" }} />;
      case "topic":
        return <Layers size={16} style={{ color: "var(--theme-text-muted)" }} />;
      default:
        return <FileText size={16} style={{ color: "var(--theme-text)" }} />;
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
          <span
            style={{
              background: "var(--theme-bg)",
              color: "var(--theme-text)",
              border: "1px solid var(--theme-border-strong)",
            }}
            className="px-2.5 py-0.5 rounded-full text-[10px] font-data-mono uppercase tracking-wider font-medium"
          >
            Warning
          </span>
        );
      default:
        return (
          <span
            style={{
              background: "var(--theme-bg)",
              color: "var(--theme-text-muted)",
              border: "1px solid var(--theme-border)",
            }}
            className="px-2.5 py-0.5 rounded-full text-[10px] font-data-mono uppercase tracking-wider"
          >
            Info
          </span>
        );
    }
  };

  return (
    <div
      ref={scrollerRef}
      data-lenis-scroll-container="true"
      className="compare-workspace studio-tool h-full flex-1 min-h-0 flex flex-col py-4 sm:py-8 px-4 sm:px-8 relative w-full overflow-y-auto"
    >
      {/* Cinematic Ambient Atmosphere */}

      <div className="tool-entrance"><WorkspaceEntrance number="04" eyebrow="Document comparison" title="What aligns. What differs." description="Compare any two documents. Inspect shared facts, matching clauses, numerical changes, and differing details with source page references.">{privacyMode === "private" && <span className="workspace-kicker"><Lock size={13} />Private workspace</span>}</WorkspaceEntrance></div>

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
                Document A (Baseline / First)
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

            {/* Document B */}
            <div className="space-y-2">
              <label className="block font-ui-label text-xs uppercase tracking-wider text-fog">
                Document B (Target / Second)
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
                  Analyzing Similarities & Differences...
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

        {!result && <section className="compare-explainer signal-panel"><span className="instrument-label">SIDE-BY-SIDE DOCUMENT INTELLIGENCE</span><h2>See what matches.<br />Spot what differs.</h2><div className="compare-capabilities">{[[Equal, 'Similarities', 'Surface shared facts, matching clauses, and aligned values across both files.'], [Hash, 'Specifications', 'Detect numerical, tolerance, unit, and key attribute differences.'], [TableIcon, 'Warnings & Labels', 'Review changed headings, warnings, labels, and table entries by page.']].map(([Icon, title, copy]) => <div key={title}><Icon size={23} strokeWidth={1.3} /><h3>{title}</h3><p>{copy}</p></div>)}</div>{documents.length < 2 && <button className="studio-button" onClick={() => { navigateWorkspace("library"); }}>Add documents <ArrowRight size={15} /></button>}</section>}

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
            <div
              style={{
                background: "var(--theme-surface)",
                border: "1px solid var(--theme-border-strong)",
              }}
              className="p-5 rounded-2xl space-y-3"
            >
              <div
                style={{ borderBottom: "1px solid var(--theme-border)" }}
                className="flex flex-wrap items-center justify-between gap-2 pb-3"
              >
                <span className="font-ui-label text-xs uppercase tracking-widest text-[#e10600]">
                  Document Comparison Summary
                </span>
                <div className="flex flex-wrap items-center gap-2 font-data-mono text-xs">
                  <span
                    style={{
                      background: "var(--theme-bg)",
                      color: "var(--theme-text)",
                      border: "1px solid var(--theme-border-strong)",
                    }}
                    className="px-2.5 py-0.5 rounded-full"
                  >
                    {similaritiesList.length} Similar
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#e10600]/15 text-[#e10600] border border-[#e10600]/35 font-semibold">
                    {changesList.length} Different
                  </span>
                  <span style={{ color: "var(--theme-text-muted)" }}>
                    {result.aligned_sections} Aligned Sections
                  </span>
                </div>
              </div>
              <p style={{ color: "var(--theme-text)" }} className="text-sm sm:text-base leading-relaxed">
                {result.summary}
              </p>
            </div>

            {/* Scope Tabs: Both | Similarities | Differences */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2">
                {[
                  {
                    id: "both",
                    label: `All (${similaritiesList.length + changesList.length})`,
                  },
                  {
                    id: "similarities",
                    label: `Similarities (${similaritiesList.length})`,
                  },
                  {
                    id: "differences",
                    label: `Differences (${changesList.length})`,
                  },
                ].map((scope) => (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => setActiveScope(scope.id)}
                    style={
                      activeScope === scope.id
                        ? undefined
                        : {
                            background: "var(--theme-surface)",
                            color: "var(--theme-text)",
                            border: "1px solid var(--theme-border-strong)",
                          }
                    }
                    className={`px-4 py-1.5 rounded-xl font-ui-label text-xs transition-all cursor-pointer ${
                      activeScope === scope.id
                        ? "btn-signal text-white font-semibold shadow-md shadow-brass/30 scale-[1.02]"
                        : "hover:opacity-90"
                    }`}
                  >
                    {scope.label}
                  </button>
                ))}
              </div>

              {(activeScope === "both" || activeScope === "differences") && changesList.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "all", label: `All Diffs (${changesList.length})` },
                    {
                      id: "critical",
                      label: `Critical (${changesList.filter((c) => c.severity === "critical").length})`,
                    },
                    {
                      id: "value",
                      label: `Values (${changesList.filter((c) => c.category === "value").length})`,
                    },
                    {
                      id: "warning",
                      label: `Warnings (${changesList.filter((c) => c.category === "warning").length})`,
                    },
                    {
                      id: "table",
                      label: `Tables (${changesList.filter((c) => c.category === "table").length})`,
                    },
                    {
                      id: "label",
                      label: `Labels (${changesList.filter((c) => c.category === "label").length})`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveFilter(tab.id)}
                      style={
                        activeFilter === tab.id
                          ? {
                              background: "var(--theme-text)",
                              color: "var(--theme-bg)",
                              border: "1px solid var(--theme-text)",
                            }
                          : {
                              background: "var(--theme-bg)",
                              color: "var(--theme-text-muted)",
                              border: "1px solid var(--theme-border)",
                            }
                      }
                      className="px-3 py-1 rounded-lg font-ui-label text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Similarities Section */}
            {(activeScope === "both" || activeScope === "similarities") && (
              <section className="space-y-3.5" aria-label="Document similarities">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Equal size={16} style={{ color: "var(--theme-text)" }} />
                    <h2 style={{ color: "var(--theme-text)" }} className="font-ui text-sm uppercase tracking-wider font-semibold">
                      What Is Similar ({similaritiesList.length})
                    </h2>
                  </div>
                  <span style={{ color: "var(--theme-text-muted)" }} className="text-xs font-data-mono">
                    Shared facts, values & sections
                  </span>
                </div>

                {similaritiesList.length > 0 ? (
                  <div className="space-y-3">
                    {similaritiesList.map((sim, idx) => (
                      <motion.div
                        key={`sim-${idx}-${sim.item}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        style={{
                          background: "var(--theme-surface)",
                          border: "1px solid var(--theme-border-strong)",
                        }}
                        className="p-5 rounded-2xl transition-all duration-300 shadow-sm space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              style={{
                                background: "var(--theme-bg)",
                                border: "1px solid var(--theme-border)",
                              }}
                              className="p-1.5 rounded-lg"
                            >
                              {getCategoryIcon(sim.category)}
                            </div>
                            <span style={{ color: "var(--theme-text)" }} className="font-ui text-base font-semibold">
                              {sim.item}
                            </span>
                          </div>
                          <span
                            style={{
                              background: "var(--theme-bg)",
                              color: "var(--theme-text)",
                              border: "1px solid var(--theme-border-strong)",
                            }}
                            className="px-2.5 py-0.5 rounded-full text-[10px] font-data-mono uppercase tracking-wider font-semibold"
                          >
                            Similar
                          </span>
                        </div>

                        {sim.shared_value && (
                          <div
                            style={{
                              background: "var(--theme-bg)",
                              border: "1px solid var(--theme-border)",
                            }}
                            className="p-3.5 rounded-xl space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-ui-label uppercase tracking-wider">
                              <span style={{ color: "var(--theme-text-muted)" }} className="font-semibold">
                                Shared Across Both Documents
                              </span>
                              <div className="flex items-center gap-3">
                                {sim.page_a && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openInspector(
                                        `## Similarity Reference (Document A)\n\n**Document:** ${result.doc_a}\n**Page:** ${sim.page_a}\n\n**Topic:** ${sim.item}\n\n**Shared:** ${sim.value_a || sim.shared_value}\n\n${sim.details || ""}`
                                      )
                                    }
                                    style={{ color: "var(--theme-text-muted)" }}
                                    className="hover:underline flex items-center gap-0.5 cursor-pointer"
                                  >
                                    Doc A · Page {sim.page_a} <ExternalLink size={10} />
                                  </button>
                                )}
                                {sim.page_b && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openInspector(
                                        `## Similarity Reference (Document B)\n\n**Document:** ${result.doc_b}\n**Page:** ${sim.page_b}\n\n**Topic:** ${sim.item}\n\n**Shared:** ${sim.value_b || sim.shared_value}\n\n${sim.details || ""}`
                                      )
                                    }
                                    style={{ color: "var(--theme-text-muted)" }}
                                    className="hover:underline flex items-center gap-0.5 cursor-pointer"
                                  >
                                    Doc B · Page {sim.page_b} <ExternalLink size={10} />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div style={{ color: "var(--theme-text)" }} className="font-data-mono text-sm break-words">
                              {sim.shared_value}
                            </div>
                          </div>
                        )}

                        {(sim.value_a || sim.value_b) && sim.value_a !== sim.shared_value && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            {sim.value_a && (
                              <div
                                style={{
                                  background: "var(--theme-bg)",
                                  border: "1px solid var(--theme-border)",
                                  color: "var(--theme-text-muted)",
                                }}
                                className="p-2.5 rounded-lg font-data-mono break-words"
                              >
                                <span style={{ color: "var(--theme-text)" }} className="font-semibold">A: </span>
                                {sim.value_a}
                              </div>
                            )}
                            {sim.value_b && (
                              <div
                                style={{
                                  background: "var(--theme-bg)",
                                  border: "1px solid var(--theme-border)",
                                  color: "var(--theme-text-muted)",
                                }}
                                className="p-2.5 rounded-lg font-data-mono break-words"
                              >
                                <span style={{ color: "var(--theme-text)" }} className="font-semibold">B: </span>
                                {sim.value_b}
                              </div>
                            )}
                          </div>
                        )}

                        {sim.details && (
                          <p
                            style={{
                              color: "var(--theme-text-muted)",
                              borderTop: "1px solid var(--theme-border)",
                            }}
                            className="text-xs leading-relaxed pt-2"
                          >
                            {sim.details}
                          </p>
                        )}
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      background: "var(--theme-surface)",
                      border: "1px solid var(--theme-border)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="p-6 text-center rounded-2xl"
                  >
                    <p className="text-sm">No direct similarities detected between the selected sections.</p>
                  </div>
                )}
              </section>
            )}

            {/* Differences Section */}
            {(activeScope === "both" || activeScope === "differences") && (
              <section className="space-y-3.5" aria-label="Document differences">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitCompare size={16} className="text-[#e10600]" />
                    <h2 style={{ color: "var(--theme-text)" }} className="font-ui text-sm uppercase tracking-wider font-semibold">
                      What Is Different ({filteredChanges.length})
                    </h2>
                  </div>
                  <span style={{ color: "var(--theme-text-muted)" }} className="text-xs font-data-mono">
                    Side-by-side Document A vs Document B
                  </span>
                </div>

                {filteredChanges.length > 0 ? (
                  <div className="space-y-3.5">
                    {filteredChanges.map((change, idx) => (
                      <motion.div
                        key={`diff-${idx}-${change.item}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        style={{
                          background: "var(--theme-surface)",
                          border: "1px solid var(--theme-border-strong)",
                        }}
                        className="p-5 rounded-2xl transition-all duration-300 shadow-sm space-y-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              style={{
                                background: "var(--theme-bg)",
                                border: "1px solid var(--theme-border)",
                              }}
                              className="p-1.5 rounded-lg"
                            >
                              {getCategoryIcon(change.category)}
                            </div>
                            <span style={{ color: "var(--theme-text)" }} className="font-ui text-base font-semibold">
                              {change.item}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {getSeverityBadge(change.severity)}
                          </div>
                        </div>

                        {/* Side-by-Side Document A vs Document B Diff Box */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                          {/* Document A Value */}
                          <div className="p-3.5 rounded-xl bg-[#e10600]/8 border border-[#e10600]/25 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-ui-label uppercase tracking-wider text-[#e10600]">
                              <span className="font-semibold">Document A</span>
                              {change.page_old && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openInspector(
                                      `## Document A Reference\n\n**Document:** ${result.doc_a}\n**Page:** ${change.page_old}\n\n**Item:** ${change.item}\n\n**Value:** ${change.old_value || "N/A"}\n\n${change.details || ""}`
                                    )
                                  }
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="hover:underline flex items-center gap-0.5 hover:text-[#e10600] transition-colors cursor-pointer"
                                >
                                  Page {change.page_old} <ExternalLink size={10} />
                                </button>
                              )}
                            </div>
                            <div style={{ color: "var(--theme-text)" }} className="font-data-mono text-sm break-words opacity-85">
                              {change.old_value || "— Not present in A —"}
                            </div>
                          </div>

                          {/* Document B Value */}
                          <div
                            style={{
                              background: "var(--theme-bg)",
                              border: "1px solid var(--theme-border-strong)",
                            }}
                            className="p-3.5 rounded-xl space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[11px] font-ui-label uppercase tracking-wider">
                              <span style={{ color: "var(--theme-text)" }} className="flex items-center gap-1 font-semibold">
                                <ArrowRight size={12} className="text-[#e10600]" /> Document B
                              </span>
                              {change.page_new && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openInspector(
                                      `## Document B Reference\n\n**Document:** ${result.doc_b}\n**Page:** ${change.page_new}\n\n**Item:** ${change.item}\n\n**Value:** ${change.new_value || "N/A"}\n\n${change.details || ""}`
                                    )
                                  }
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="hover:underline flex items-center gap-0.5 transition-colors cursor-pointer"
                                >
                                  Page {change.page_new} <ExternalLink size={10} />
                                </button>
                              )}
                            </div>
                            <div style={{ color: "var(--theme-text)" }} className="font-data-mono text-sm font-semibold break-words">
                              {change.new_value || "— Not present in B —"}
                            </div>
                          </div>
                        </div>

                        {/* Difference Details */}
                        {change.details && (
                          <p
                            style={{
                              color: "var(--theme-text-muted)",
                              borderTop: "1px solid var(--theme-border)",
                            }}
                            className="text-xs leading-relaxed pt-2"
                          >
                            {change.details}
                          </p>
                        )}
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      background: "var(--theme-surface)",
                      border: "1px solid var(--theme-border)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="p-8 text-center rounded-2xl"
                  >
                    <CheckCircle2 size={32} className="mx-auto mb-2" style={{ color: "var(--theme-text)" }} />
                    <p className="text-sm">
                      {changesList.length === 0
                        ? "No concrete differences were detected across the compared sections."
                        : "No differences match the selected filter category."}
                    </p>
                  </div>
                )}
              </section>
            )}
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
