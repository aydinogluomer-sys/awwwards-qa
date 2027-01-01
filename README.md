<div align="center">

# `awwwards-qa`

**Autonomous Pre-Submission QA Agent Skill, Static Framework Scanner & CDP Browser Audit Engine**  
*Built in Strict TypeScript for Awwwards Site of the Day (SOTD) & Developer Award Jury Standards*

[![Version](https://img.shields.io/badge/VERSION-2.0.0-0a0a0a.svg?style=flat-square)](./package.json)
[![Language: TypeScript](https://img.shields.io/badge/LANGUAGE-STRICT_TYPESCRIPT-0a0a0a.svg?style=flat-square)](./tsconfig.json)
[![Runtime: Node and Bun](https://img.shields.io/badge/RUNTIME-NODE.JS_AND_BUN-0a0a0a.svg?style=flat-square)](./package.json)
[![Engine: Playwright + CDP](https://img.shields.io/badge/ENGINE-PLAYWRIGHT_CDP-0a0a0a.svg?style=flat-square)](https://playwright.dev)
[![License: MIT](https://img.shields.io/badge/LICENSE-MIT-0a0a0a.svg?style=flat-square)](./LICENSE)

[**Quick Start**](#quick-start) · [**Architecture**](#modular-v2-architecture) · [**CDP Telemetry**](#live-cdp-telemetry-output) · [**22-Point Matrix**](#the-22-point-developer-award-matrix) · [**CI Gatekeeper**](#github-actions-ci-gatekeeper)

</div>

---

## Why `awwwards-qa` Exists

Visually ambitious websites regularly lose the **Awwwards Developer Award** over preventable engineering blind spots that standard SEO or Lighthouse audits often miss:

- **Competing `requestAnimationFrame` loops** across **Lenis**, **GSAP**, and **Three.js / R3F** causing micro-stutters on 120Hz displays.
- **Frame drops under 4x CPU throttling** from layout-thrashing CSS animations or main-thread long tasks.
- **SPA memory & VRAM leaks** from unreverted `gsap.context()` blocks, active `ScrollTrigger` pins, or undisposed WebGL geometries across route transitions.
- **Retina GPU overload & context crashes** when `<canvas>` ignores `Math.min(devicePixelRatio, 2)` or collapses on `WEBGL_lose_context`.
- **Production hygiene slips** like exposed `.js.map` files, `100vw` horizontal scrollbar leaks on Windows, or preloaders freezing under **uBlock Origin / Brave Shields**.

**`awwwards-qa` v2.0** combines a **millisecond static scanner** (understanding **Astro, Svelte, Next.js, Tailwind CSS, and Vanilla JS**), a **Chromium DevTools Protocol (CDP) telemetry probe**, and an **autonomous agent skill (`SKILL.md`)** with structured `--json` output.

---

## Modular v2 Architecture

~~~mermaid
flowchart LR
    A["/awwwards-qa or CLI"] --> B["Static Framework Scanner\n(Astro · Svelte · Next.js · Tailwind)"]
    B --> C["Production Bundle\n(npm run build + preview)"]
    C --> D["Playwright + Chromium CDP\n(4x CPU FPS · Multi-rAF · Heap · WebGL · 4 Viewports)"]
    D -->|"Exit Code 1 (--json defects)"| B
    D -->|"Exit Code 0 (Zero failures)"| E["Jury-Ready Build"]
~~~

~~~text
awwwards-qa/
├── src/
│   ├── cli.ts                    # Node.js & Bun CLI orchestrator (human + --json modes)
│   ├── types.ts                  # Strict TypeScript report & CDP telemetry contracts
│   ├── probes/
│   │   └── browser-probes.ts     # Zero-dependency Vanilla JS rAF concurrency & CLS observers
│   ├── static/
│   │   └── project-scanner.ts    # Astro / Svelte / Next.js / Tailwind / GSAP / Three.js scanner
│   └── runtime/
│       ├── cdp-telemetry.ts      # Chromium CDP: 4x CPU FPS, LongTasks, JSHeap & WebGL loss
│       └── dom-network.ts        # 4-viewport overflow, 3x DPR cap, AdBlock, SEO & A11y runner
├── SKILL.md                      # Autonomous self-repair loop for Claude Code / AI agents
└── tsconfig.json                 # strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes
~~~

---

## Quick Start

### macOS / Linux (Node.js or Bun)

~~~bash
git clone https://github.com/aydinogluomer-sys/awwwards-qa.git ~/.claude/skills/awwwards-qa
cd ~/.claude/skills/awwwards-qa && npm install && npm run build && npx playwright install chromium
~~~

### Windows PowerShell

~~~powershell
git clone https://github.com/aydinogluomer-sys/awwwards-qa.git "$HOME\.claude\skills\awwwards-qa"
cd "$HOME\.claude\skills\awwwards-qa"; npm install; npm run build; npx playwright install chromium
~~~

---

## Usage

### 1. Autonomous Fix + Verify Loop (Claude Code)

Open **Claude Code** inside any web project and run `/awwwards-qa`.

### 2. Live Chromium + CDP Audit (CLI)

~~~bash
node ~/.claude/skills/awwwards-qa/dist/cli.js http://localhost:4321
node ~/.claude/skills/awwwards-qa/dist/cli.js https://your-studio-site.com --prod
bun ~/.claude/skills/awwwards-qa/src/cli.ts https://your-studio-site.com --prod --json
~~~

### 3. Millisecond Static Source-Tree Scan

~~~bash
node ~/.claude/skills/awwwards-qa/dist/cli.js scan ./my-astro-or-nextjs-app
~~~

---

## Live CDP Telemetry Output

~~~text
🔍 Awwwards SOTD & Dev Award QA [Live Chromium + CDP Audit]: https://www.awwwards.com
   CDP Telemetry -> 4x-CPU FPS: 58 · Peak rAF/frame: 2 · LongTasks: 1 · Heap Roundtrip: 1.08x
================================================================
✅ PASSED (15)
   [#2  ] Zero 404/500 or failed requests in Network tab.
   [#8  ] No single asset exceeding 2.5 MB (NetworkIdle: 7543ms).
   [#3a ] No exposed production JS source maps (.js.map) detected.
   [#21 ] HTTP compression (br) active with X-Content-Type-Options.
   [#15 ] Title, Meta Description, Canonical, OG:Image, and Favicon present.
   [#6  ] Smooth 58 FPS maintained under 4x CPU throttling (long tasks: 1).
   [#5  ] Controlled rAF concurrency (2 callbacks/frame peak).
   [#4  ] Route round-trip memory stable (heap ratio: 1.08x, DOM node delta: 14).
   [#9  ] Zero horizontal overflow (100vw trap) at Mobile (390x844).
   [#9  ] Zero horizontal overflow (100vw trap) at Laptop (1440x900).
   [#9  ] Zero horizontal overflow (100vw trap) at Desktop (1920x1080).
   [#9  ] Zero horizontal overflow (100vw trap) at Ultrawide / 4K (2560x1440).
   [#13c] Page interactive under prefers-reduced-motion; keyboard Tab focus active.
   [#11b] Custom 404 route returns proper HTTP 404 status.
   [#3b ] Site & preloader mounted cleanly under AdBlock simulation (analytics blocked).

❌ FAILED — MUST FIX BEFORE SUBMISSION (5)
   [#1  ] 2 console output(s) detected.
   [#13a] Semantic/H1 defect -> H1 count: 1, <main> landmark: false
   [#13b] Accessibility gap -> Unlabeled icon buttons/links: 22, missing img alt: 0
   [#14 ] Placeholder text: false, dead href="#" or empty anchor count: 4
   [#18 ] High Cumulative Layout Shift (CLS) detected during scroll: 0.337 (limit <= 0.05).
================================================================
Completed in 9840ms · Exit Code: 1
~~~

---

## The 22-Point Developer Award Matrix

Illustrative coverage across static framework analysis (`scan`), headless Chromium + CDP probes (`audit`), and final creative review:

- **01 · Zero Console Hygiene (`Static + CDP`):** Flags client `console.*` in source and fails on runtime console warnings/errors.
- **02 · Network Integrity (`Playwright`):** Fails on `>= 400` HTTP responses, missing fonts, broken media, or CORS errors.
- **03 · Source Maps & AdBlock Survival (`Static + Playwright`):** Audits `astro`/`next`/`vite` configs + `.js.map` URLs; aborts analytics to verify preloader mount.
- **04 · Memory & VRAM Leak Cleanup (`Static + CDP`):** Verifies `gsap.context`/`.dispose()` in code and measures `JSHeapUsedSize` + DOM delta across route round-trips.
- **05 · Single `rAF` Ticker Sync (`Static + Probe`):** Checks `gsap.ticker` sync and measures peak concurrent `requestAnimationFrame` callbacks per 16ms frame.
- **06 · 60 FPS Under 4x CPU Throttle (`CDP`):** Engages `Emulation.setCPUThrottlingRate(4)` during scroll to measure FPS and `50ms+` LongTasks.
- **07 · `visibilitychange` & Resize Safety (`Skill`):** Enforces background render/audio pause and debounced ScrollTrigger/canvas resize recalculation.
- **08 · Asset Weight Budget `<= 2.5 MB` (`Playwright`):** Flags oversized uncompressed textures, videos, images, or JS bundles on initial load.
- **09 · 4-Viewport Grid & `100vw` Overflow (`Static + Playwright`):** Warns on `100vw`/`w-screen` and asserts `scrollWidth <= innerWidth` across `390px`–`2560px`.
- **10 · Cohesive Signature Interaction (`Manual`):** Human creative review: one memorable concept-driven mechanic over disconnected effects.
- **11 · Custom `404` & `::selection` Polish (`Playwright`):** Inspects `::selection` CSS rules and verifies HTTP `404` status on non-existent routes.
- **12 · Mobile Viewport (`100svh`) & Touch (`Static + Manual`):** Flags `100vh`/`h-screen` traps; reminds on physical iOS/Android device verification.
- **13 · Semantic HTML, A11y & Motion (`Playwright`):** Asserts single `<h1>`, `<main>`, icon `aria-label`s, `alt` attributes, Tab focus, and `reduced-motion`.
- **14 · Zero Placeholders & Dead Anchors (`Playwright`):** Detects `Lorem ipsum` / `Coming soon` copy and dead `href="#"` or `javascript:void(0)` links.
- **15 · Meta, OpenGraph & Submission Media (`Playwright + Manual`):** Verifies `<title>`, description, canonical, `og:image`, and favicon; reminds on cover specs.
- **16 · Voting-Week Code Freeze (`Manual`):** Operational reminder to freeze risky production deployments during active jury voting.
- **17 · WebGL DPR Cap (`<= 2x`) & GPU Loss (`Playwright + CDP`):** Emulates `3x` Retina DPR to verify `<canvas>` clamping and triggers `WEBGL_lose_context` survival test.
- **18 · Core Web Vitals `CLS <= 0.05` (`Probe`):** Streams `PerformanceObserver` layout-shift entries across full-page scroll.
- **19 · SPA Route Transition Resilience (`Skill + CDP`):** Audits route back/forward stability, focus restoration, and listener teardown.
- **20 · Fluid CSS & Hover Isolation (`Skill`):** Enforces `clamp()` typography and `@media (hover: hover) and (pointer: fine)` cursor gating.
- **21 · Brotli/Gzip & Security Headers (`Playwright`):** Verifies `br`/`gzip`/`zstd` compression and `X-Content-Type-Options` in `--prod` mode.
- **22 · Native Browser Respect (`Skill + CDP`):** Preserves `Cmd/Ctrl+Click`, text selection, and DOM readability when WebGL context drops.

---

## GitHub Actions CI Gatekeeper

~~~yaml
name: Awwwards Pre-Flight QA

on:
  pull_request:
    branches: [main]

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci && npm run build
      - name: Run awwwards-qa v2
        run: |
          git clone https://github.com/aydinogluomer-sys/awwwards-qa.git .awwwards-qa
          cd .awwwards-qa && npm install && npm run build && npx playwright install --with-deps chromium
          cd ..
          node .awwwards-qa/dist/cli.js scan .
          npx serve -s dist -l 4321 &
          sleep 3
          node .awwwards-qa/dist/cli.js http://localhost:4321
~~~

---

## Architecture Rationale & Native Companion Tracks (Rust / Go)

The core engine runs on **Strict TypeScript (Node.js & Bun) + Playwright CDP** so creative frontend teams (Astro, SvelteKit, Next.js, Nuxt, Vite) get low-friction execution without cross-platform binary setup—since headless Chromium boot, network I/O, and WebGL shader compilation typically dominate wall-clock runtime.

- **Optional Native Extensions (Rust / Go):** Where compiled native binaries offer clear leverage is **large monorepo AST analysis** and **containerless CI orchestration**. Zero-dependency native static scanners ship directly inside this repository (`crates/fast-scan` in **Rust** and `cmd/fast-scan` in **Go**) emitting the exact `AuditReport` JSON contract.

---

## License

Released under the [MIT License](./LICENSE) © Ömer Aydınoğlu.

