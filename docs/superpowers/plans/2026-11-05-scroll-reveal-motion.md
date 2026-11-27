# Scroll Reveal Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make landing and library sections feel premium and responsive as they enter the viewport, without reintroducing red ambient backgrounds or compromising reduced-motion accessibility.

**Architecture:** Extend the existing reusable `Reveal` component with a tested motion configuration helper and a one-time silver scan overlay. Every current caller inherits the refined scroll behavior, avoiding duplicated page-level animation code.

**Tech Stack:** React 19, Framer Motion, Tailwind CSS v4, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-11-05-neon-cascade-motion-design.md`

## Global Constraints

- Preserve existing page copy, hash view IDs, API contracts, and current layout.
- Add no runtime dependency.
- Use transform and opacity for entry motion; scan feedback is silver only and must not create a red/pink page background.
- `prefers-reduced-motion` must disable entry movement and decorative scan effects while keeping content visible.
- Each reveal runs once for a mounted page visit and resets only after that route unmounts.

## Review Focus

- A reduced-motion user must receive visible content with no initial hidden state or scan pseudo-element; covered by Task 1 helper tests.
- A normal-motion section must use one stable 0.985-to-1 scale and upward-to-rest transform, not layout-changing animation; covered by Task 1 helper tests.
- A delayed reveal must retain its caller-provided delay, so staged landing groups preserve their order; covered by Task 1 helper tests.
- Re-entering the viewport after a completed reveal must not replay the scan; covered by Task 2 scan-eligibility tests.
- The scan treatment must remain silver/neutral and must not restore red hero ambient classes; covered by Task 2 source-level palette assertion and production build.

### Task 1: Testable scroll-reveal motion contract

**Files:**
- Create: `Frontend/src/utils/scrollReveal.js`
- Create: `Frontend/test/scrollReveal.test.mjs`
- Modify: `Frontend/src/components/CinematicFX.jsx`

**Interfaces:**
- Produces `createScrollRevealMotion({ reduceMotion, delay, y, amount, once })` returning Framer Motion `initial`, `whileInView`, `viewport`, and `transition` props.
- Consumes existing `Reveal` props and preserves their defaults.

- [ ] **Step 1: Write failing motion-contract tests**

Assert that normal motion starts at `{ opacity: 0, y: 20, scale: 0.985 }`, ends at `{ opacity: 1, y: 0, scale: 1 }`, keeps an explicit delay, and uses `viewport.once`. Assert that reduced motion returns `initial: false` and no animated target.

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `node --test test/scrollReveal.test.mjs` from `Frontend/`.
Expected: failure because `scrollReveal.js` does not exist.

- [ ] **Step 3: Implement the motion helper and wire it into `Reveal`**

Use the helper from `CinematicFX.jsx`; do not change caller markup or introduce page-specific scroll listeners.

- [ ] **Step 4: Run focused and full frontend tests**

Run: `npm test` from `Frontend/`.
Expected: all tests pass.

### Task 2: One-time silver scan feedback

**Files:**
- Modify: `Frontend/src/utils/scrollReveal.js`
- Modify: `Frontend/src/components/CinematicFX.jsx`
- Modify: `Frontend/src/index.css`
- Modify: `Frontend/test/scrollReveal.test.mjs`
- Modify: `Frontend/test/paletteContract.test.mjs`

**Interfaces:**
- Consumes `createScrollRevealMotion` from Task 1.
- Produces `shouldRenderRevealScan({ reduceMotion, hasRevealed, scan })` and the `reveal-scan` CSS effect.

- [ ] **Step 1: Write failing scan-eligibility and palette assertions**

Assert scan feedback is true only after a normal-motion viewport entry and only when the component has requested it. Assert the landing source remains free of `bg-brass` ambient wash classes and the scan CSS uses silver rather than signal red.

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `node --test test/scrollReveal.test.mjs test/paletteContract.test.mjs` from `Frontend/`.
Expected: failure because the scan helper and silver scan CSS do not exist.

- [ ] **Step 3: Implement `Reveal` scan state and CSS**

Add component-local viewport-entry state to `Reveal`; apply the `reveal-scan` class only after entry, only once, and never for reduced motion. Implement the pseudo-element with a silver gradient/box-shadow sweep and an opacity/background-position animation. Do not add a full-surface colored layer.

- [ ] **Step 4: Verify the complete frontend suite and build**

Run: `npm test && npm run lint && npm run build` from `Frontend/`.
Expected: commands exit 0; report existing unrelated lint warnings and the existing large-chunk warning separately.

## Self-review

- **Spec coverage:** Task 1 implements controlled once-per-visit scroll entry; Task 2 implements the selected Neon Cascade scan response without changing product structure or palette constraints.
- **Type consistency:** Task 1 defines the motion helper consumed by `Reveal`; Task 2 adds the scan helper in the same utility and consumes it only from `Reveal`.
- **Review focus:** Each reduced-motion, delay, replay, transform, and palette failure mode is assigned to a test in Tasks 1 or 2.
- **Proportion:** Two small testable tasks refine the shared animation primitive rather than modifying every landing/library section.
