import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, GitCompare, Search, Trash2, X } from "lucide-react";

function formatRelativeTime(dateString) {
  if (!dateString) return "Recently";
  const date = new Date(dateString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(diffSec)) return "Recently";
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 172800) return "Yesterday";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Slide-over drawer listing saved document revision comparisons for quick reopen and cleanup.
 */
export function CompareHistoryDrawer({
  isOpen,
  onClose,
  entries = [],
  activeEntryId = null,
  privacyMode = "normal",
  onSelectEntry,
  onDeleteEntry,
  onClearAll,
}) {
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return entries;
    return entries.filter((entry) => {
      const matchDocs =
        entry.doc_a?.toLowerCase().includes(query) ||
        entry.doc_b?.toLowerCase().includes(query);
      const matchSummary = entry.summary?.toLowerCase().includes(query);
      const matchChange = entry.changes?.some(
        (change) =>
          change.item?.toLowerCase().includes(query) ||
          change.category?.toLowerCase().includes(query) ||
          change.old_value?.toLowerCase().includes(query) ||
          change.new_value?.toLowerCase().includes(query) ||
          change.details?.toLowerCase().includes(query)
      );
      const matchSimilarity = entry.similarities?.some(
        (sim) =>
          sim.item?.toLowerCase().includes(query) ||
          sim.category?.toLowerCase().includes(query) ||
          sim.shared_value?.toLowerCase().includes(query) ||
          sim.details?.toLowerCase().includes(query)
      );
      return matchDocs || matchSummary || matchChange || matchSimilarity;
    });
  }, [entries, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Comparison history"
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-8 pointer-events-none">
        <aside
          style={{
            background: "var(--theme-surface)",
            color: "var(--theme-text)",
            borderLeft: "1px solid var(--theme-border-strong)",
          }}
          className="w-screen max-w-md shadow-2xl flex flex-col pointer-events-auto"
        >
          {/* Header */}
          <div
            style={{ borderBottom: "1px solid var(--theme-border)" }}
            className="px-5 py-4 flex items-center justify-between shrink-0"
          >
            <div className="flex items-center gap-3">
              <div
                style={{
                  background: "var(--brand-red-dim)",
                  border: "1px solid rgba(255, 62, 56, 0.35)",
                  color: "var(--brand-red)",
                }}
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              >
                <Clock size={16} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-hero text-base font-semibold leading-tight">
                    Comparison History
                  </h2>
                  <span
                    style={{
                      background: "var(--theme-bg-alt)",
                      border: "1px solid var(--theme-border)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="text-[11px] font-data-mono px-2 py-0.5 rounded-full"
                  >
                    {entries.length}
                  </span>
                </div>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px] mt-0.5">
                  {privacyMode === "private"
                    ? "Private workspace comparisons"
                    : "Saved locally · Click any run to reopen"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison history"
              style={{
                background: "var(--theme-bg-alt)",
                border: "1px solid var(--theme-border)",
                color: "var(--theme-text-muted)",
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:opacity-80 transition-opacity cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Search & Clear Toolbar */}
          <div
            style={{
              borderBottom: "1px solid var(--theme-border)",
              background: "var(--theme-bg)",
            }}
            className="px-4 py-3 space-y-2.5 shrink-0"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  style={{ color: "var(--theme-text-muted)" }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by revision or change..."
                  style={{
                    background: "var(--theme-surface)",
                    color: "var(--theme-text)",
                    border: "1px solid var(--theme-border-strong)",
                  }}
                  className="w-full rounded-lg pl-8 pr-7 py-1.5 text-xs focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear filter"
                    style={{ color: "var(--theme-text-muted)" }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  style={{
                    border: "1px solid var(--theme-border-strong)",
                    color: "var(--theme-text-muted)",
                  }}
                  className="h-8 px-2.5 rounded-lg text-[11px] font-medium hover:text-[var(--brand-red)] transition-colors cursor-pointer shrink-0"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>

          {/* Entries List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {filteredEntries.length === 0 ? (
              <div
                style={{ color: "var(--theme-text-muted)" }}
                className="py-12 px-4 text-center flex flex-col items-center gap-2"
              >
                <GitCompare size={28} className="opacity-35" />
                <p className="text-xs leading-relaxed max-w-[260px]">
                  {searchQuery
                    ? "No saved comparisons match your filter."
                    : "No saved comparisons yet. Compare two documents to save them here."}
                </p>
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const similarities = Array.isArray(entry.similarities) ? entry.similarities : [];
                const changes = Array.isArray(entry.changes) ? entry.changes : [];
                const criticalCount = changes.filter(
                  (c) => String(c.severity || "").toLowerCase() === "critical"
                ).length;
                const isActive = activeEntryId === entry.id;

                return (
                  <div
                    key={entry.id}
                    onClick={() => onSelectEntry(entry)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectEntry(entry);
                      }
                    }}
                    style={{
                      background: isActive ? "var(--theme-bg-alt)" : "var(--theme-surface)",
                      border: isActive
                        ? "1px solid var(--brand-red)"
                        : "1px solid var(--theme-border)",
                    }}
                    className="group rounded-xl p-3.5 text-left transition-colors hover:border-[var(--theme-border-strong)] cursor-pointer space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold leading-snug">
                          <span className="break-words">{entry.doc_a}</span>
                          <ArrowRight size={12} style={{ color: "var(--brand-red)" }} className="shrink-0" />
                          <span className="break-words">{entry.doc_b}</span>
                        </div>
                        <div
                          style={{ color: "var(--theme-text-muted)" }}
                          className="flex flex-wrap items-center gap-2 text-[11px] font-data-mono"
                        >
                          <span title={entry.createdAt}>{formatRelativeTime(entry.createdAt)}</span>
                          <span>&middot;</span>
                          <span>{similarities.length} similar</span>
                          <span>&middot;</span>
                          <span>{changes.length} diffs</span>
                          {criticalCount > 0 && (
                            <span style={{ color: "var(--brand-red)" }}>
                              &middot; {criticalCount} critical
                            </span>
                          )}
                          {isActive && (
                            <span
                              style={{ color: "var(--brand-red)" }}
                              className="font-semibold"
                            >
                              &middot; Active
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteEntry(entry.id);
                        }}
                        aria-label={`Delete comparison ${entry.doc_a} vs ${entry.doc_b}`}
                        title="Delete saved comparison"
                        style={{ color: "var(--theme-text-muted)" }}
                        className="p-1.5 rounded-md opacity-70 group-hover:opacity-100 hover:text-[var(--brand-red)] transition-opacity cursor-pointer shrink-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {entry.summary && (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs leading-relaxed line-clamp-2"
                      >
                        {entry.summary}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
