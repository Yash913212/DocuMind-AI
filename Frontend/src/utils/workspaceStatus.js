const unavailableHealth = {
  tone: "unavailable",
  label: "Workspace unavailable",
  detail: "The backend is not ready. You can keep exploring the interface.",
};

export function buildWorkspaceStatus({ appHealth, privacyMode, documentCount, loading = false }) {
  const count = Number.isFinite(documentCount) ? Math.max(0, documentCount) : null;
  const modeLabel = privacyMode === "private" ? "Private workspace" : "Normal workspace";
  const documentLabel = loading ? "Loading documents" : count === null ? "Document count unavailable" : `${count} ${count === 1 ? "document" : "documents"} indexed`;
  const health = appHealth || unavailableHealth;

  return {
    modeLabel,
    documentLabel,
    ariaLabel: `${modeLabel} · ${documentLabel} · ${health.label}`,
    health,
  };
}
