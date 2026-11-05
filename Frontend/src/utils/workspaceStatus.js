const unavailableHealth = {
  tone: "unavailable",
  label: "Workspace unavailable",
  detail: "The backend is not ready. You can keep exploring the interface.",
};

export function buildWorkspaceStatus({ appHealth, privacyMode, documentCount }) {
  const count = Number.isFinite(documentCount) ? Math.max(0, documentCount) : 0;
  const modeLabel = privacyMode === "private" ? "Private workspace" : "Normal workspace";
  const documentLabel = `${count} ${count === 1 ? "document" : "documents"} indexed`;
  const health = appHealth || unavailableHealth;

  return {
    modeLabel,
    documentLabel,
    ariaLabel: `${modeLabel} · ${documentLabel} · ${health.label}`,
    health,
  };
}
