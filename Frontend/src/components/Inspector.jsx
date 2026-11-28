import { motion, AnimatePresence } from "framer-motion";
import { X, FileText } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { API_BASE } from "../config";
import remarkGfm from "remark-gfm";

function SourcePreview({ src, alt }) {
  if (!src || !src.startsWith(API_BASE + "/documents/")) return null;
  const route = src.slice(API_BASE.length);
  if (!/^\/documents\/[^/?#]+\/pages\/\d+$/.test(route)) return null;
  return <img src={src} alt={alt || "Document page"} loading="lazy" />;
}

export function Inspector({ isOpen, onClose, content }) {
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop on mobile */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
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
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="source-inspector fixed lg:static top-0 right-0 h-full w-full max-w-sm bg-[var(--theme-surface)] border-l border-[var(--theme-border)] text-[var(--theme-text)] z-50 flex flex-col shrink-0 shadow-2xl"
          >
            <header className="px-5 py-4 border-b border-[var(--theme-border)] flex justify-between items-center bg-[var(--theme-bg)]/80 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <FileText size={15} className="text-[var(--brand-red)]" />
                <h2 className="font-mono text-[10px] text-[var(--theme-text)] uppercase tracking-widest font-semibold">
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
              <ReactMarkdown components={{ img: SourcePreview }} remarkPlugins={[remarkGfm]}>
                {content || "Select a citation or chunk to inspect it here."}
              </ReactMarkdown>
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
