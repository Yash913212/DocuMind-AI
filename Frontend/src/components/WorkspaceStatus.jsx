import { FileStack, LockKeyhole, RefreshCw, Server, WifiOff } from "lucide-react";
import { useUI } from "../context/UIContext";
import { buildWorkspaceStatus } from "../utils/workspaceStatus";

const toneClasses = {
  ready: "bg-emerald-400 shadow-[0_0_10px_rgba(74,222,128,0.8)]",
  pending: "bg-amber-300 animate-pulse shadow-[0_0_10px_rgba(252,211,77,0.7)]",
  unavailable: "bg-fog/70",
};

export function WorkspaceStatus() {
  const {
    appHealth,
    isHealthLoading,
    refreshAppHealth,
    privacyMode,
    documents,
  } = useUI();
  const status = buildWorkspaceStatus({
    appHealth,
    privacyMode,
    documentCount: documents.length,
  });
  const isPrivate = privacyMode === "private";
  const HealthIcon = status.health.tone === "unavailable" ? WifiOff : Server;

  return (
    <aside
      className="workspace-status glass-panel flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 sm:gap-2 sm:px-3"
      aria-label={status.ariaLabel}
      aria-live="polite"
    >
      <span className={`status-dot ${toneClasses[status.health.tone]}`} aria-hidden="true" />
      <div className="hidden min-w-0 lg:block">
        <p className="truncate font-data-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-parchment">
          {isHealthLoading ? "Checking workspace" : status.health.label}
        </p>
        <p className="truncate text-[10px] text-fog">{status.health.detail}</p>
      </div>
      <span className="hidden h-5 w-px bg-fog/20 sm:block" aria-hidden="true" />
      <span className="flex items-center gap-1 text-[10px] font-data-mono text-silver-text" title={status.documentLabel}>
        <FileStack size={13} aria-hidden="true" />
        <span>{documents.length}</span>
      </span>
      <span className="hidden h-5 w-px bg-fog/20 sm:block" aria-hidden="true" />
      <span
        className={`hidden items-center gap-1 text-[10px] font-data-mono sm:flex ${
          isPrivate ? "text-brass" : "text-silver-text"
        }`}
        title={status.modeLabel}
      >
        <LockKeyhole size={13} aria-hidden="true" />
        <span>{isPrivate ? "Private" : "Normal"}</span>
      </span>
      <span className="hidden h-5 w-px bg-fog/20 sm:block" aria-hidden="true" />
      <HealthIcon className="text-fog lg:hidden" size={13} aria-hidden="true" />
      <button
        type="button"
        onClick={refreshAppHealth}
        className="icon-button h-6 w-6 shrink-0 rounded-md text-fog hover:text-parchment"
        aria-label="Refresh workspace connection status"
        title="Refresh workspace status"
        disabled={isHealthLoading}
      >
        <RefreshCw size={13} className={isHealthLoading ? "animate-spin" : ""} aria-hidden="true" />
      </button>
    </aside>
  );
}
