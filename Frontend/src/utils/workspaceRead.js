// Limit the entire read, including a response body that stalls after headers.
// Keep the caller signal separate so components can distinguish navigation from timeout.
export async function workspaceRead(url, signal, timeoutMs = 30000) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal.aborted) cancel();
  else signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
    const data = response.ok ? await response.json() : null;
    return { response, data };
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) {
      throw new Error("The workspace took too long to respond. Check the connection and retry.", { cause: error });
    }
    if (error instanceof SyntaxError) throw new Error("The workspace sent an unreadable response. Please retry.", { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
