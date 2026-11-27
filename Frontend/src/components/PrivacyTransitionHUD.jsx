import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Lock, Globe, X } from "lucide-react";
import { useUI } from "../context/UIContext";
import { workspaceMotion } from "../utils/workspaceMotion";

export function PrivacyTransitionHUD() {
  const { modeTransition, dismissModeTransition, isModeLoading } = useUI();
  const reduced = useReducedMotion();
  const isPrivate = modeTransition?.toMode === "private";
  const Icon = isPrivate ? Lock : Globe;
  return <AnimatePresence>{modeTransition && <motion.aside key={modeTransition.id} className="workspace-mode-notice" role="status" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: workspaceMotion.interface }}>
    <Icon size={20} /><div><strong>{isModeLoading ? "Switching workspace…" : isPrivate ? "Private workspace selected" : "Normal workspace selected"}</strong><p>{isPrivate ? "Showing your private document collection." : "Showing your normal-mode document collection."}</p></div><button onClick={dismissModeTransition} aria-label="Dismiss workspace mode notice"><X size={16} /></button>
  </motion.aside>}</AnimatePresence>;
}
