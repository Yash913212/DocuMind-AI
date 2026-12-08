// Preferences and navigation hints are optional. Blocked browser storage must
// not stop the workspace from rendering. Document/history persistence is separate.
export function readOptionalStorage(area, key) {
  try { return globalThis[area]?.getItem(key) ?? null; } catch { return null; }
}

export function writeOptionalStorage(area, key, value) {
  try {
    const storage = globalThis[area];
    if (!storage) return false;
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
    return true;
  } catch { return false; }
}
