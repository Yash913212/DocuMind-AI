/**
 * WebGL must not initialize until an operator explicitly enters the map.
 */
export function shouldMountInteractiveMap(isMapActive) {
  return isMapActive === true;
}
