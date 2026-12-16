export async function copyText(text, clipboard = globalThis.navigator?.clipboard) {
  if (!clipboard?.writeText) {
    throw new Error("Clipboard access is unavailable. Select the text and copy it manually.");
  }
  try {
    await clipboard.writeText(text);
  } catch {
    throw new Error("Could not copy. Allow clipboard access or copy the text manually.");
  }
}
