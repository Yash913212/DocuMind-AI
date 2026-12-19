import { useEffect } from "react";

export function RenderOptions({ lite, setLite, result, setResult, active, scene }) {
  useEffect(() => {
    const stop = () => setResult(null);
    document.addEventListener("visibilitychange", stop);
    return () => {
      document.removeEventListener("visibilitychange", stop);
      stop();
    };
  }, [active, scene, setResult]);

  useEffect(() => {
    if (!result?.running) return;
    const id = window.setTimeout(() => setResult({ failed: true }), 12000);
    return () => clearTimeout(id);
  }, [result, setResult]);

  return (
    <div className="atlas-render-options">
      <label>
        <input type="checkbox" checked={lite} disabled={result?.running}
          onChange={event => setLite(event.target.checked)} />
        Lightweight 3D
      </label>
      <button disabled={!active} onClick={() => setResult(result?.running ? null
        : { running: true, start: performance.now(), lite })}>
        {result?.running ? "Cancel test" : "Test 5s of motion"}
      </button>
      <span role="status">
        {result?.running ? "Measuring frames…" : result?.failed ? "No frame sample. Check WebGL and retry."
          : result?.stats ? (result.lite ? "Light" : "Standard") + " · " +
            result.stats.fps + " FPS · 95th percentile " + result.stats.p95 + " ms · " +
            result.stats.slow + "% over 33 ms" : "Use lightweight mode for slower devices."}
      </span>
    </div>
  );
}
