// Transport chunks do not align with SSE messages (or UTF-8 code points).
// Keep incomplete lines until the next read, and dispatch only complete events.
export async function* readEventStream(body) {
  if (!body) throw new Error("The upload service returned no response stream.");
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      if (done && buffer && !buffer.endsWith("\n")) buffer += "\n";
      let newline;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);
        if (!line) {
          if (data.length) { yield JSON.parse(data.join("\n")); data = []; }
        } else if (line.startsWith("data:")) {
          data.push(line.slice(5).replace(/^ /, ""));
        }
      }
      if (done) {
        if (data.length) yield JSON.parse(data.join("\n"));
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
