// One motion vocabulary for entrances, navigation and content changes.
export const workspaceMotion = {
  ease: [0.22, 1, 0.36, 1],
  fast: 0.16,
  interface: 0.28,
  reveal: 0.6,
  stagger: 0.045,
  threshold: 0.12,
};
export function workspacePageVariants(reduced) {
  return {
    initial: { opacity: reduced ? 1 : .48, y: reduced ? 0 : 8 },
    animate: { opacity: 1, y: 0, transition: { duration: reduced ? 0 : workspaceMotion.interface, ease: workspaceMotion.ease } },
    exit: { opacity: reduced ? 1 : 0, y: 0, transition: { duration: reduced ? 0 : workspaceMotion.fast } },
  };
}
