const APP_HEALTH_TIMEOUT_MS = 8500;

const unavailableState = {
  tone: "unavailable",
  label: "Workspace unavailable",
  detail: "The backend is not ready. You can keep exploring the interface.",
};

export function deriveHealthState(payload) {
  if (payload?.status === "degraded" && payload.rag_initialized === false) {
    return { tone: "degraded", label: "Document search unavailable", detail: "The backend is online, but document search is not ready." };
  }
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
    ? "Ollama online"
    : payload.ollama_available === false
      ? "Ollama offline"
      : "Ollama status unknown";

  return {
    tone: "ready",
    label: "Workspace ready",
    ollamaOnline: typeof payload.ollama_available === "boolean" ? payload.ollama_available : null,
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
    const response = await fetchImpl(healthUrl, { cache: "no-store", signal: controller.signal });
    if (!response?.ok) return unavailableState;
    return deriveHealthState(await response.json());
  } catch {
    return unavailableState;
  } finally {
    clearTimeout(timeoutId);
  }
}
