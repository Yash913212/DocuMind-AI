import { FileStack, LockKeyhole, RefreshCw, Server, WifiOff } from "lucide-react";
import { useUI } from "../context/UIContext";
import { buildWorkspaceStatus } from "../utils/workspaceStatus";

const toneClasses = {
  ready: "bg-silver",
  degraded: "bg-brass",
  pending: "bg-brass animate-pulse",
  unavailable: "bg-fog/70",
};

export function WorkspaceStatus() {
  const {
    appHealth,
    isHealthLoading,
    retryWorkspace,
    privacyMode,
    documents, isDocsLoading, documentsError,
  } = useUI();
  const documentCount = isDocsLoading || documentsError ? null : documents.length;
  const status = buildWorkspaceStatus({
    appHealth,
    privacyMode,
    documentCount,
    loading: isDocsLoading,
  });
  const isPrivate = privacyMode === "private";
  const connectionLabel = !appHealth || isHealthLoading ? "Checking…" :
    status.health.tone === "unavailable" ? "Backend unavailable" :
    status.health.tone === "pending" ? "Initializing" :
    status.health.tone === "degraded" ? "Search unavailable" :
    isPrivate && status.health.ollamaOnline === false ? "Ollama offline" : "Backend online";
  const HealthIcon = status.health.tone === "unavailable" ? WifiOff : Server;

  return (
    <aside
      className="workspace-status glass-panel flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 sm:gap-2 sm:px-3"
      aria-label={`${status.ariaLabel} · ${connectionLabel}`}
      aria-live="polite"
      title={status.health.detail}
    >
      <span className={`status-dot ${toneClasses[status.health.tone]}`} aria-hidden="true" />
      <div className="workspace-connection-copy">
        <p className="truncate font-data-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment">
          {connectionLabel}
        </p>
        <p className="workspace-connection-detail">{status.health.detail}</p>
      </div>
      <span className="hidden h-5 w-px bg-fog/20 sm:block" aria-hidden="true" />
      <span className="flex items-center gap-1 text-[11px] font-data-mono text-silver-text" title={status.documentLabel}>
        <FileStack size={13} aria-hidden="true" />
        <span>{documentCount ?? "—"}</span>
      </span>
      <span className="hidden h-5 w-px bg-fog/20 sm:block" aria-hidden="true" />
      <span
        className={`hidden items-center gap-1 text-[11px] font-data-mono sm:flex ${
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
        onClick={retryWorkspace}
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
