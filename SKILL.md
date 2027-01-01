---
name: awwwards-qa
description: Autonomous pre-submission QA skill & Strict TypeScript CDP/Playwright audit engine for Awwwards SOTD and Developer Award. Scans Astro/Svelte/Next.js/Tailwind source trees and verifies 22 runtime jury checks (4x-CPU FPS, single rAF, WebGL context loss, heap leaks, 3x DPR cap, AdBlock survival, CLS, a11y).
---

# Awwwards SOTD & Developer Award — Autonomous QA Skill (v2.0)

When invoked, audit and repair the project against **Awwwards Site of the Day (SOTD)** and **Developer Award** engineering standards. **Do not declare completion until both the static scanner and the live CDP/Playwright runner exit with `code 0`.**

## Step 1: Fast Static Architecture Scan (`scan --json`)

Run the static framework scanner against the project root first:

~~~bash
node "$HOME/.claude/skills/awwwards-qa/dist/cli.js" scan . --json
~~~

Inspect every finding and fix architectural anti-patterns directly in source (`src/`, `app/`, `components/`, `styles/`):

1. **Zero Console Hygiene (`#1`):** Remove client-side `console.log`, `console.warn`, and `console.debug` calls.
2. **Single `rAF` Ticker Synchronization (`#5`):** Unify **Lenis**, **GSAP**, and **Three.js / R3F** under one frame loop (`gsap.ticker.add(...)` + `gsap.ticker.lagSmoothing(0)`).
3. **Memory & VRAM Cleanup (`#4`, `#19`):**
   - Wrap GSAP animations in `gsap.context()` / `useGSAP()` (or Svelte `onDestroy`) and call `.revert()`.
   - Kill `ScrollTrigger` instances, `ResizeObserver`s, and global listeners across SPA transitions.
   - Dispose Three.js `geometry`, `material`, `texture`, and `renderer` instances on unmount.
4. **WebGL & Background Resilience (`#7`, `#17`, `#22`):**
   - Pause heavy render loops and audio on `document.addEventListener('visibilitychange', ...)`.
   - Clamp canvas DPR to `Math.min(window.devicePixelRatio, 2)`.
   - Handle `webglcontextlost` gracefully so DOM content stays readable.
5. **Fluid Viewport & Input Isolation (`#9`, `#11`, `#12`, `#20`):**
   - Replace `100vh`/`h-screen` and `100vw`/`w-screen` traps with `100svh`/`100dvh` and `w-full`.
   - Gate custom cursors and hover states behind `@media (hover: hover) and (pointer: fine)`.
   - Provide branded `::selection`, visible `:focus-visible` rings, and `prefers-reduced-motion: reduce` support.
6. **Production Source Maps (`#3`):** Disable client `sourcemap` in `astro.config.*`, `next.config.*`, `svelte.config.*`, or `vite.config.*`.

## Step 2: Production Build & Live CDP + Playwright Loop

1. Build the production bundle (`npm run build`) and boot the preview server (`npm run preview` or `npm run start`).
2. Execute the headless Chromium + CDP telemetry engine:

~~~bash
node "$HOME/.claude/skills/awwwards-qa/dist/cli.js" <PREVIEW_URL> --json
~~~

3. Review `failures`, `warnings`, and `telemetry` (`throttledFps` under 4x CPU slowdown, `concurrentRafPeak`, `longTaskCount`, `heapGrowthRatio`, and `cls`).
4. Patch every `[#ID]` failure, rebuild, and re-run until `"exitCode": 0`.

## Step 3: Final Human Jury Sign-Off

Once `"exitCode": 0` is reached, remind the user to confirm the 4 human-judged checks:
- [ ] **Signature Interaction (`#10`):** One cohesive, concept-anchored interaction rather than disconnected effects.
- [ ] **Physical Mobile Devices (`#12`):** Tested on real iOS Safari and Android Chrome hardware.
- [ ] **Visual Craft & Sub-page Parity (`#9`, `#11`):** Inner routes and form states match homepage polish.
- [ ] **Submission Pack & Voting Freeze (`#15`, `#16`):** Cover media (typically 1600x1200 px — verify current Awwwards dashboard specs) ready and production deployments frozen during jury voting.