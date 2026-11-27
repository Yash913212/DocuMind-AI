import { createContext, useContext, useState } from 'react';
import { MotionConfig } from 'framer-motion';
const WorkspaceMotionContext = createContext({ paused: false, toggle: () => {} });
export function WorkspaceMotionProvider({ children }) {
  const [paused, setPaused] = useState(() => { try { return localStorage.getItem('documind-workspace-motion') === 'paused'; } catch { return false; } });
  const toggle = () => setPaused(previous => { const next = !previous; try { localStorage.setItem('documind-workspace-motion', next ? 'paused' : 'enabled'); } catch { /* Storage is optional. */ } return next; });
  return <WorkspaceMotionContext.Provider value={{ paused, toggle }}><MotionConfig reducedMotion={paused ? 'always' : 'user'}>{children}</MotionConfig></WorkspaceMotionContext.Provider>;
}
export const useWorkspaceMotion = () => useContext(WorkspaceMotionContext);
