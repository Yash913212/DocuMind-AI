import { lazy, Suspense, useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { shouldRenderAtmosphere } from "../utils/motionPreferences";

const CinematicLayer = lazy(() =>
  import("./CinematicFX").then((module) => ({ default: module.CinematicLayer })),
);

export function MotionSafeLayer() {
  const reduceMotion = useReducedMotion();
  const [isShellReady, setIsShellReady] = useState(false);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const frameId = requestAnimationFrame(() => setIsShellReady(true));
    return () => cancelAnimationFrame(frameId);
  }, [reduceMotion]);

  if (!shouldRenderAtmosphere({ isShellReady, reduceMotion })) return null;

  return (
    <Suspense fallback={null}>
      <CinematicLayer />
    </Suspense>
  );
}
