import { useEffect, useRef } from 'react';
import { useWorkspaceMotion } from '../context/WorkspaceMotionContext';
export function WorkspaceEffects() {
  const ref = useRef(null);
  const { paused } = useWorkspaceMotion();
  useEffect(() => {
    const update = () => ref.current?.classList.toggle('effects-hidden', document.hidden);
    document.addEventListener('visibilitychange', update); update();
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce), (hover: none)').matches) return;
    let frame = 0, latest;
    function paint() {
      frame = 0;
      const target = latest.target.closest?.('.signal-panel, .workspace-tool-card, .study-generator, .compare-select-panel');
      if (!target?.isConnected || document.hidden) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--pointer-x', latest.clientX - rect.left + 'px');
      target.style.setProperty('--pointer-y', latest.clientY - rect.top + 'px');
    }
    const move = event => {
      latest = event;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    document.addEventListener('pointermove',move,{passive:true});
    return()=>{cancelAnimationFrame(frame);document.removeEventListener('pointermove',move);};
  },[paused]);
  return <div ref={ref} className={`workspace-effects ${paused ? 'effects-paused' : ''}`} aria-hidden="true"><div className="workspace-grid" /><div className="workspace-scan" /><span className="workspace-coordinate">DOCUMENT INTELLIGENCE / WORKSPACE</span></div>;
}
