export function shouldRenderAtmosphere({ isShellReady, reduceMotion, paused = false }) {
  return Boolean(isShellReady) && !reduceMotion && !paused;
}
