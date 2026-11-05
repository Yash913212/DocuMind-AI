# Neon Cascade Motion System Design

## Intent

Give DocuMind AI a premium, high-energy futuristic motion language that makes engineering research feel active and responsive without compromising focus, page performance, accessibility, or the existing dark signal-red visual system. The user selected the **Neon Cascade** direction from the visual companion: energetic scanning beams, controlled data-stream motion, and vivid red edge light.

## Goals

- Make route changes, primary actions, active navigation, uploads, source inspection, and 3D-map activation feel more tangible.
- Concentrate high-energy effects around meaningful moments rather than continuously animating every surface.
- Keep the current product structure, copy, backend contracts, and visual palette intact.
- Respect `prefers-reduced-motion`; reduced-motion users retain all state feedback without looping decorative motion.
- Use transform, opacity, and isolated pseudo-elements for animation wherever possible; add no dependency.

## Non-goals

- No new backend endpoint, AI workflow, product area, dashboard, or navigation item.
- No strobing, autoplay sound, cursor-following effect, or unbounded particle system.
- No raster assets or design-system rebrand; effects remain code-native and build on existing Framer Motion, CSS, and Three.js.

## Approaches Considered

1. **Orbital Command** — Premium orbital cores and magnetic controls; polished and controlled but not as visibly energetic as requested.
2. **Neon Cascade (selected)** — Red scan beams, travelling energy lines, charged action states, and decisive kinetic transitions. It best matches the requested premium/high-energy futuristic character when effects are limited to state changes and focused zones.
3. **Kinetic Precision** — Subtle scanlines and data-chart feedback; elegant but too reserved for the requested impact.

## Motion Direction

The application remains ink-black/indigo with moonlit-silver type and signal-red energy. Motion has a clear hierarchy:

1. **System ambience:** slow, low-opacity beam movement and a faint cadence of red signal light only on the landing surface and active workspaces.
2. **Navigation and routing:** routes enter with a quick depth-and-opacity transition; the active rail item receives an animated signal trace rather than a constant glow.
3. **Action feedback:** primary buttons charge from left to right on hover/press, uploads use visible progress motion, and status indicators pulse only when status changes or work is in progress.
4. **Content response:** newly available chat evidence, document cards, and map activation reveal with short staggered motion and one red scan pass.

## Surface Changes

### Application shell and rail

- Evolve `CinematicFX` into a shared Neon Cascade backdrop with two slow diagonal beam passes, a faint grid drift, and a red light bloom that appears after the shell is ready.
- Add reusable motion tokens for fast interaction (about 160–220 ms), route changes (about 320–420 ms), and ambient loops (8–18 s).
- Animate the active rail state with a short signal-line sweep and add a restrained icon tilt/scale on hover. Avoid continuous icon animation.
- Keep the existing visible focus treatment; hover-only effects never hide a keyboard state.

### Landing page

- Strengthen the existing hero atmosphere with layered diagonal scan beams and a bounded data-stream treatment behind the neural globe.
- Give primary CTA controls a charge-pass effect, while secondary controls retain restrained elevation feedback.
- Enhance section entry with staggered reveal plus a once-only scan edge; do not repeat while the user scrolls back and forth.
- Retain the existing marquee but add a pause on hover/focus and remove continuous motion in reduced-motion mode.

### Operator workspaces

- Add a shared, reusable `NeonAction`/motion-frame treatment for upload, refresh, attach, and primary navigation controls: edge sweep on pointer hover and compact press feedback.
- Chat evidence groups receive a short reveal and source-chip feedback; streaming/chat state does not invent progress or sources that the backend has not supplied.
- Library cards use a border trace and subtle lift on hover, while upload progress retains semantic live text.
- Knowledge Map activation gets a deliberate scan-to-activate affordance; WebGL remains unmounted until the user activates it. Its effect must not reintroduce pre-activation rendering.

### Three.js and performance

- Retain the deterministic neural lattice and visibility/reduced-motion frame-loop gate.
- Avoid raising particle count, device pixel ratio, render resolution, or continuous WebGL work.
- Decorative CSS effects are inert/pauseable when the browser requests reduced motion; offscreen heavy effects are not mounted or looped.

## Accessibility and Responsiveness

- `prefers-reduced-motion` removes decorative loops, beam sweeps, marquee movement, hover transforms, and ambient animated glows; meaningful semantic state remains visible in static form.
- Use `:focus-visible` equivalents for all keyboard-reachable controls; do not require pointer movement to reveal information.
- The mobile rail remains label-first and compact. Beam/background layers stay behind content, never alter tap targets, and scale down at narrow widths.

## Implementation Boundaries

- Touch only frontend components/styles/tests and documentation.
- Reuse React 19, Framer Motion, Tailwind CSS v4, and existing Three.js dependencies.
- Preserve hash view IDs, existing document/upload callbacks, health semantics, and FastAPI API contracts.

## Builder Decisions

The following details were settled after an implementation review:

- **Active workspaces:** Chat, Library, Compare, Knowledge Map, and Study use the shared workspace ambience. Landing keeps its own hero-specific atmosphere. This avoids stacking two independent decorative systems on the home route.
- **Shell-ready signal:** Reuse `MotionSafeLayer`'s existing first-frame readiness gate. Ambient layers begin only after `AppContent` has painted; health loading and network availability never delay route rendering or motion readiness.
- **Once-only section reveal:** Existing landing `whileInView` reveals are once per mounted page visit. They reset only after the landing route unmounts and later remounts; no local-storage or cross-session persistence is added.
- **New content triggers:** Chat evidence animates only when a newly rendered response contains sources, and Library animation follows newly mounted document IDs. Filter/sort changes and unrelated rerenders do not replay data-arrival animations or imply backend progress.

## Acceptance Checks

- Fresh tests cover the new motion-preference/activation logic before its implementation, including reduced-motion suppression and no pre-activation WebGL mounting.
- `npm test`, `npm run lint`, and `npm run build` exit successfully; lint warnings that existed before this motion work are reported separately.
- Desktop and mobile rendering are inspected in a browser, including keyboard focus and reduced-motion emulation.
- The visual result is compared against the selected Neon Cascade concept: diagonal signal movement, focused action charging, controlled route/content reveals, and no uncontrolled full-screen animation.
