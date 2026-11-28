const STORAGE_KEY = "documind_compare_history_v1";
const MAX_HISTORY_PER_MODE = 40;

function getStorage() {
  try {
    return typeof globalThis !== "undefined" && globalThis.localStorage
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function generateCompareId() {
  return `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeMode(privacyMode) {
  return privacyMode === "private" ? "private" : "normal";
}

function readAllEntries() {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object" && item.doc_a && item.doc_b)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  } catch {
    return [];
  }
}

function writeAllEntries(entries) {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 20)));
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Load comparison history entries scoped to the active privacy mode, newest first.
 */
export function loadCompareHistory(privacyMode = "normal") {
  const mode = normalizeMode(privacyMode);
  return readAllEntries().filter((entry) => normalizeMode(entry.privacyMode) === mode);
}

/**
 * Persist a completed revision comparison and return the saved entry plus updated mode history.
 */
export function saveCompareEntry({ doc_a, doc_b, privacyMode = "normal", result }) {
  if (!doc_a || !doc_b || !result || typeof result !== "object") {
    return { entry: null, entries: loadCompareHistory(privacyMode) };
  }

  const mode = normalizeMode(privacyMode);
  const similarities = Array.isArray(result.similarities) ? result.similarities : [];
  const changes = Array.isArray(result.changes) ? result.changes : [];
  const entry = {
    id: generateCompareId(),
    doc_a,
    doc_b,
    privacyMode: mode,
    createdAt: new Date().toISOString(),
    aligned_sections: Number.isFinite(result.aligned_sections) ? result.aligned_sections : 0,
    summary: typeof result.summary === "string" ? result.summary : "",
    total_similarities: similarities.length,
    similarities,
    total_changes: changes.length,
    changes,
  };

  const existing = readAllEntries();
  const sameMode = [entry, ...existing.filter((item) => normalizeMode(item.privacyMode) === mode)].slice(
    0,
    MAX_HISTORY_PER_MODE
  );
  const otherMode = existing.filter((item) => normalizeMode(item.privacyMode) !== mode);

  const merged = [...sameMode, ...otherMode].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
  writeAllEntries(merged);

  return {
    entry,
    entries: sameMode,
  };
}

/**
 * Delete a single saved comparison entry by ID and return remaining entries for the mode.
 */
export function deleteCompareEntry(id, privacyMode = "normal") {
  const mode = normalizeMode(privacyMode);
  if (!id) return loadCompareHistory(mode);
  const filtered = readAllEntries().filter((item) => item.id !== id);
  writeAllEntries(filtered);
  return filtered.filter((item) => normalizeMode(item.privacyMode) === mode);
}

/**
 * Clear all saved comparisons for the given privacy mode while preserving other modes.
 */
export function clearCompareHistory(privacyMode = "normal") {
  const mode = normalizeMode(privacyMode);
  const remaining = readAllEntries().filter((item) => normalizeMode(item.privacyMode) !== mode);
  writeAllEntries(remaining);
  return [];
}
