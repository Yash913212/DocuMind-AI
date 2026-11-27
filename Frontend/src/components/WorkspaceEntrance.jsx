import { motion, useReducedMotion } from "framer-motion";
import { useWorkspaceMotion } from "../context/WorkspaceMotionContext";
import { workspaceMotion } from "../utils/workspaceMotion";

export function WorkspaceEntrance({ number, eyebrow, title, description, children }) {
  const reducedPreference = useReducedMotion();
  const { paused } = useWorkspaceMotion();
  const reduced = reducedPreference || paused;
  return <header className="workspace-entrance">
    <div className="workspace-kicker"><span>{number}</span><span>{eyebrow}</span><span className="workspace-kicker-line" /></div>
    <div className="workspace-heading-mask">
      <motion.h1 initial={reduced ? false : { y: "105%" }} animate={{ y: 0 }} transition={{ duration: workspaceMotion.reveal, ease: workspaceMotion.ease }}>{title}</motion.h1>
    </div>
    <div className="workspace-entrance-bottom"><p>{description}</p>{children}</div>
  </header>;
}
