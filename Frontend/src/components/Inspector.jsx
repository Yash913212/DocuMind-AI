import { useWorkspaceMotion } from "../context/WorkspaceMotionContext";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, FileText } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { API_BASE } from "../config";
import remarkGfm from "remark-gfm";
import { getSourcePresentation } from "../utils/sourcePresentation";
import { matchingSentence } from "../utils/reviewEvidence";
import { useState } from "react";

function EvidencePanel({ source, answer }) {
  const { kind, canPreviewPage, locationLabel } = getSourcePresentation(source);
  const [failed, setFailed] = useState(false);
  const text = source.text || "";
  const exact = matchingSentence(text, answer);
  const offset = text.indexOf(exact);
  const src = canPreviewPage && API_BASE + "/documents/" + encodeURIComponent(source.document) + "/pages/" + source.page_number;
  return <>
    <h3>{source.document}</h3>
    <p>{[locationLabel, source.section, source.table_title, source.figure_id].filter(Boolean).join(" · ")}</p>
    {src && (failed ? <p role="status">Page preview unavailable. The retrieved text is below.</p> :
      <a href={src} target="_blank" rel="noreferrer">
        <img src={src} alt={locationLabel} onError={() => setFailed(true)} />
        Open full page ↗
      </a>)}
    {kind === "document" && source.document && !source.document.includes('/') && !source.document.includes('\\') &&
      <a href={API_BASE + "/files/" + encodeURIComponent(source.document)} target="_blank" rel="noreferrer" className="text-link">Open original file ↗</a>}
    <h4>{exact ? "Exact sentence repeated in the answer" : "Retrieved passage"}</h4>
    <p style={{ whiteSpace: "pre-wrap" }}>{exact ? <>{text.slice(0, offset)}<mark className="evidence-ink">{exact}</mark>{text.slice(offset + exact.length)}</> : text}</p>
  </>;
}

function SourcePreview({ src, alt }) {
  if (!src || !src.startsWith(API_BASE + "/documents/")) return null;
  const route = src.slice(API_BASE.length);
  if (!/^\/documents\/[^/?#]+\/pages\/\d+$/.test(route)) return null;
  return <img src={src} alt={alt || "Document page"} loading="lazy" />;
}

export function Inspector({ isOpen, onClose, content }) {
  const { paused } = useWorkspaceMotion();
  const reduced = useReducedMotion();
  const prefersReducedMotion = paused || reduced;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop on mobile */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : .15 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          />

          <motion.aside
            initial={
              prefersReducedMotion ? { opacity: 0 } : { x: "100%", opacity: 0 }
            }
            animate={
              prefersReducedMotion ? { opacity: 1 } : { x: 0, opacity: 1 }
            }
            exit={
              prefersReducedMotion ? { opacity: 0 } : { x: "100%", opacity: 0 }
            }
            transition={prefersReducedMotion ? { duration: 0 } : { duration: .24, ease: [.2, .75, .25, 1] }}
            className="source-inspector fixed lg:static top-0 right-0 h-full w-full max-w-sm bg-[var(--theme-surface)] border-l border-[var(--theme-border)] text-[var(--theme-text)] z-50 flex flex-col shrink-0 shadow-2xl"
          >
            <header className="px-5 py-4 border-b border-[var(--theme-border)] flex justify-between items-center bg-[var(--theme-bg)]/80 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <FileText size={15} className="text-[var(--brand-red)]" />
                <h2 className="font-mono text-[11px] text-[var(--theme-text)] uppercase tracking-widest font-semibold">
                  Source Inspector
                </h2>
              </div>
              <button
                onClick={onClose}
                aria-label="Close inspector"
                className="text-[var(--theme-muted)] hover:text-[var(--brand-red)] transition-colors p-1"
              >
                <X size={18} />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 font-sans text-xs leading-relaxed text-[var(--theme-text)] markdown-body">
              {content?.source ? <EvidencePanel key={JSON.stringify([content.source.document, content.source.page_number, content.source.source_anchor, content.source.text])} {...content} /> :
              <ReactMarkdown components={{ img: SourcePreview }} remarkPlugins={[remarkGfm]}>
                {content || "Select a citation or chunk to inspect it here."}
              </ReactMarkdown>}
            </div>

            <div className="p-4 border-t border-[var(--theme-border)] bg-[var(--theme-bg)]">
              <button
                onClick={onClose}
                className="studio-button studio-button-primary w-full text-xs font-semibold"
              >
                Close Inspector
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
