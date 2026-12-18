import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { API_BASE } from "../../config";
import { useUI } from "../../context/UIContext";

export function DocumentContents({ name, mode, hidden }) {
  const { openInspector, closeInspector } = useUI();
  const [sections, setSections] = useState(null);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read() {
      try {
        const response = await fetch(
          `${API_BASE}/documents/${encodeURIComponent(name)}/map?privacy_mode=${mode}`,
          { signal, cache: "no-store" },
        );
        const result = await response.json();
        if (response.status === 403) {
          if (!signal.aborted) setError("Contents available only in Private mode.");
          return;
        }
        if (!response.ok || result.document !== name || !Array.isArray(result.sections)) {
          throw new Error(typeof result.detail === "string" ? result.detail : "Could not load document contents.");
        }
        if (!signal.aborted) setSections(result.sections);
      } catch (err) {
        if (!signal.aborted) setError(err instanceof TypeError ? "Document service unavailable." : err.message);
      }
    }
    void read();
    return () => controller.abort();
  }, [name, mode]);

  function select(next) {
    closeInspector();
    setIndex(next);
  }

  const current = sections?.[index];
  return (
    <section className="atlas-document-contents" hidden={hidden} aria-label="Document contents">
      <h3 dir="auto">{name}</h3>
      {error ? <p role="alert">{error}</p>
        : !current ? <p role="status">{sections ? "No readable text was indexed." : "Reading contents…"}</p>
        : <>
          <div className="atlas-passage-controls">
            <button aria-label="Previous passage" disabled={!index} onClick={() => select(index - 1)}>
              <ChevronLeft size={16} />
            </button>
            <select aria-label="Choose passage" value={index} onChange={event => select(Number(event.target.value))}>
              {sections.map((section, i) => (
                <option key={i} value={i}>
                  {i + 1} · {section.title}{section.part ? ` · Part ${section.part}` : ""}
                </option>
              ))}
            </select>
            <button aria-label="Next passage" disabled={index === sections.length - 1} onClick={() => select(index + 1)}>
              <ChevronRight size={16} />
            </button>
          </div>
          <small aria-live="polite">
            {index + 1} / {sections.length} · {current.source_anchor}
            {current.chunk_type === "visual_page" && " · AI page description"}
          </small>
          <p className="atlas-passage-text" key={index} dir="auto" tabIndex={0}>{current.text}</p>
          <button className="atlas-primary atlas-inspect" onClick={() => openInspector({ source: { ...current, document: name } })}>
            Inspect source <ArrowUpRight size={14} />
          </button>
        </>}
    </section>
  );
}
