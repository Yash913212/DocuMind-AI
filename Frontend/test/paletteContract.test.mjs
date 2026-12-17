import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const commandPalette = readFileSync(
  new URL("../src/components/CommandPalette.jsx", import.meta.url),
  "utf8",
);
const landing = readFileSync(new URL("../src/components/landing/cinematic-hero.css", import.meta.url), "utf8");
const library = readFileSync(new URL("../src/pages/Library.jsx", import.meta.url), "utf8");

test("keeps the light theme free of blue accent tokens", () => {
  const lightTheme = css.match(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/)?.[1] || "";

  assert.doesNotMatch(lightTheme, /#(?:2563eb|7c3aed)/i);
  assert.match(lightTheme, /--theme-bg:\s*var\(--brand-silver\)/);
  assert.match(lightTheme, /--accent-cyan:\s*var\(--accent-silver\)/);
  assert.match(lightTheme, /--accent-violet:\s*var\(--accent-silver\)/);
});

test("does not offer a blue accent in the command palette", () => {
  assert.doesNotMatch(commandPalette, /Cyber Cyan/);
});

test("keeps the landing hero background free of red ambient washes", () => {
  assert.doesNotMatch(landing, /bg-brass\/\[(?:0\.07|0\.04)\]/);
  assert.doesNotMatch(landing, /bg-brass\/10 blur-\[130px\]/);
  assert.match(landing, /background: var\(--brand-silver\)/);
  assert.doesNotMatch(landing, /radial-gradient\([^;]*brand-red/);
});

test("uses StudioDialog for modal overlays in library instead of unencapsulated dialog elements", () => {
  assert.match(library, /<StudioDialog/);
  assert.doesNotMatch(library, /<dialog\s+ref=/);
});
