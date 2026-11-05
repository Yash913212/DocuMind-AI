export function shouldRenderAtmosphere({ isShellReady, reduceMotion }) {
  return Boolean(isShellReady) && !reduceMotion;
}
