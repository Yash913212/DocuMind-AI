export const APP_HEALTH_TIMEOUT_MS = 2600;

const unavailableState = {
  tone: "unavailable",
  label: "Workspace unavailable",
  detail: "The backend is not ready. You can keep exploring the interface.",
};

export function deriveHealthState(payload) {
  if (!payload || typeof payload !== "object" || payload.status !== "ok") {
    return unavailableState;
  }

  if (payload.rag_initialized === false) {
    return {
      tone: "pending",
      label: "Workspace starting",
      detail: "Backend connected · Preparing document intelligence",
    };
  }

  if (payload.rag_initialized !== true) {
    return unavailableState;
  }

  const modelDetail = payload.ollama_available === true
    ? "Local model available"
    : payload.ollama_available === false
      ? "Local model unavailable"
      : "Model availability unverified";

  return {
    tone: "ready",
    label: "Workspace ready",
    detail: `Grounded retrieval is online · ${modelDetail}`,
  };
}

export async function readAppHealth(
  fetchImpl,
  apiBase,
  timeoutMs = APP_HEALTH_TIMEOUT_MS,
) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const healthUrl = `${String(apiBase || "").replace(/\/$/, "")}/health`;

  try {
    const response = await fetchImpl(healthUrl, { signal: controller.signal });
    if (!response?.ok) return unavailableState;
    return deriveHealthState(await response.json());
  } catch {
    return unavailableState;
  } finally {
    clearTimeout(timeoutId);
  }
}
