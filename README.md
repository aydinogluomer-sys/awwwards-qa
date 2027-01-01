<p align="center">
  <a href="./README.md"><img src="./docs/assets/lang/en-active.svg" width="100" alt="English"></a>
  <a href="./docs/i18n/README.tr.md"><img src="./docs/assets/lang/tr.svg" width="100" alt="Türkçe"></a>
  <a href="./docs/i18n/README.es.md"><img src="./docs/assets/lang/es.svg" width="100" alt="Español"></a>
  <a href="./docs/i18n/README.fr.md"><img src="./docs/assets/lang/fr.svg" width="100" alt="Français"></a>
  <a href="./docs/i18n/README.de.md"><img src="./docs/assets/lang/de.svg" width="100" alt="Deutsch"></a>
  <a href="./docs/i18n/README.ja.md"><img src="./docs/assets/lang/ja.svg" width="100" alt="日本語"></a>
  <a href="./docs/i18n/README.zh-CN.md"><img src="./docs/assets/lang/zh-CN.svg" width="100" alt="简体中文"></a>
</p>

<h1 id="awwwards-qa"><img src="./docs/assets/hero.svg" width="100%" alt="awwwards-qa"></h1>

For teams preparing an Awwwards submission, scan source files for risky patterns and test a running preview for scroll jank, layout shifts and broken interactions.

[![v2.0.0](https://img.shields.io/badge/version-2.0.0-0a0a0a?style=flat-square)](./package.json) [![MIT](https://img.shields.io/badge/license-MIT-0a0a0a?style=flat-square)](./LICENSE) [![stack | TypeScript · Rust · Go](https://img.shields.io/badge/stack-TypeScript%20%C2%B7%20Rust%20%C2%B7%20Go-0a0a0a?style=flat-square)](#flow)

<p align="center">
  <a href="#start"><kbd>01 · Quick start</kbd></a>
  <a href="#cli"><kbd>02 · CLI</kbd></a>
  <a href="#flow"><kbd>03 · Architecture</kbd></a>
  <a href="#matrix"><kbd>04 · Six audit pillars</kbd></a>
  <a href="#ranks"><kbd>05 · Pre-Flight Readiness Ranks</kbd></a>
  <a href="#ci"><kbd>06 · CI</kbd></a>
  <a href="#faq"><kbd>07 · Troubleshooting</kbd></a>
</p>

<a id="start"></a>
## Quick start

Use Git and Node.js ≥ 20 with npm, or Bun. Node 20 is a recommendation. [package.json](./package.json) sets no minimum. Only live audits need Playwright Chromium.

**macOS / Linux**

~~~bash
git clone https://github.com/aydinogluomer-sys/awwwards-qa.git
cd awwwards-qa
npm install && npm run build && npm run scan
~~~

**Windows PowerShell**

~~~powershell
git clone https://github.com/aydinogluomer-sys/awwwards-qa.git
Set-Location awwwards-qa
npm install
npm run build
npm run scan
~~~

The first scan checks this repository. The example below uses a relative path for readability.

~~~text
🔍 Awwwards SOTD & Dev Award QA [Static Architecture Scan]: ./awwwards-qa
   Stack detected: vanilla
================================================================
✅ PASSED (3)
   [#3  ] No explicit production sourcemap leaks in framework configs.
   [#1  ] Zero client-side console.log/warn/debug statements in source tree.
   [#9/#12] No 100vh/100vw or Tailwind w-screen/h-screen traps found.
================================================================
Completed in 3ms | Exit Code: 0
~~~

<a id="cli"></a>
## CLI

From the root of the `awwwards-qa` repository, replace `../my-site` with your project. Build and serve that site in another terminal, then use its preview URL.

~~~bash
node dist/cli.js --help
node dist/cli.js scan ../my-site --json
npx playwright install chromium
node dist/cli.js http://localhost:4321 --prod --json
~~~

`scan` defaults to `.`. Omit `--json` for text. HTTPS enables production checks automatically. Use `--prod` for the same checks over HTTP. Include `http://` locally because bare hosts default to HTTPS.

**Bun**

~~~bash
bun install
bun run build
bun dist/cli.js scan ../my-site --json
~~~

Rust and Go are optional. The TypeScript scanner recognizes Astro, Svelte, Next.js, Tailwind CSS, GSAP, Lenis and Three.js.

**[Rust](./crates/fast-scan/Cargo.toml) · Cargo (edition 2021)**

~~~bash
cargo run --release --manifest-path crates/fast-scan/Cargo.toml -- scan ../my-site --json
~~~

**[Go](./cmd/fast-scan/go.mod) · Go 1.22+**

~~~bash
go -C cmd/fast-scan run . scan ../../../my-site --json
~~~

<a id="flow"></a>
## Architecture

~~~mermaid
%%{init: {"theme":"base","themeVariables":{"primaryColor":"#101110","primaryTextColor":"#f5f5f5","primaryBorderColor":"#767971","lineColor":"#829b21","edgeLabelBackground":"#181918","secondaryColor":"#181918","tertiaryColor":"#181918"}}}%%
flowchart TD
    A["Tier 1 · Static scan"] --> T["Strict TypeScript"]
    A --> R["Rust · std"]
    A --> G["Go · goroutines"]
    T --> P["Build + preview"]
    R --> P
    G --> P
    P --> B["Tier 2 · Playwright + Chromium CDP"]
    B --> C["Tier 3 · SKILL.md · Autonomous Repair Loop"]
    C -->|Fix and rescan| A
    C -->|Both exit 0| D["Human review"]
    classDef gate fill:#c9f31d,color:#0a0a0a,stroke:#809819
    class D gate
~~~

For a static scan, choose one of three tools. [TypeScript](./src/static/project-scanner.ts) reads project dependencies and looks for patterns in the source. The [Rust](./crates/fast-scan/src/main.rs) scanner uses only the standard library and checks files sequentially, while [Go](./cmd/fast-scan/main.go) uses goroutines to inspect up to 16 files at once. Match rules and timestamp formats vary by scanner.

Once the preview is running, [Playwright](./src/runtime/dom-network.ts) opens it in Chromium and collects runtime metrics through CDP. The CLI reports findings without changing files. An agent following [SKILL.md](./SKILL.md) can then fix the issues, rebuild the site and repeat both checks.

~~~text
awwwards-qa/
├── src/
│   ├── cli.ts
│   ├── types.ts
│   ├── static/project-scanner.ts
│   ├── probes/browser-probes.ts
│   └── runtime/
│       ├── dom-network.ts
│       └── cdp-telemetry.ts
├── crates/fast-scan/
│   ├── Cargo.toml
│   └── src/main.rs
├── cmd/fast-scan/
│   ├── go.mod
│   └── main.go
├── docs/i18n/
│   ├── README.tr.md
│   ├── README.es.md
│   ├── README.fr.md
│   ├── README.de.md
│   ├── README.ja.md
│   └── README.zh-CN.md
├── package.json
├── tsconfig.json
├── SKILL.md
├── LICENSE
└── README.md
~~~

<a id="matrix"></a>
## Six audit pillars

The 22 topics combine conditional CLI findings and human review. Static matches can miss defects. Manual rows have no independent CLI result.

<a id="hygiene"></a>
### 1. Console, Network & Code Hygiene

| ID | Result | Condition or review |
| --- | --- | --- |
| #1 | FAIL | Client console calls, captured logs or page errors |
| #2 | FAIL | HTTP ≥ 400 except favicon URLs |
| #3 · #3a | FAIL | Source maps enabled in config or public JSON map among the first five scripts in production mode |
| #3b | FAIL | Body text ≤ 20 characters with selected trackers blocked |
| #4a · #4b | FAIL | Missing GSAP cleanup markers or Three.js `.dispose()` |
| #4 | WARN | Internal round trip with heap ratio > 1.45 and growth > 8 MiB |

<a id="motion"></a>
### 2. Performance, Scroll & 60 FPS Motion Architecture

| ID | Result | Condition or review |
| --- | --- | --- |
| #5 | WARN | Lenis + GSAP without `gsap.ticker.add` or Peak rAF > 3 |
| #6 | FAIL / WARN | FAIL below 42 FPS. Otherwise WARN below 52 FPS or above six long tasks |
| #7 | Manual | Pause heavy loops and audio in hidden tabs |
| #8 | FAIL | `Content-Length` > 2.5 MiB |

<a id="craft"></a>
### 3. Design System & Visual Craft — SOTD Core

| ID | Result | Condition or review |
| --- | --- | --- |
| #9 | FAIL | Horizontal overflow > 1 px at 390×844, 1440×900, 1920×1080 or 2560×1440 |
| #10 | Manual | Try the signature interaction in context |
| #11a · #11b | WARN | Unverified `::selection` or missing route returning a status other than 404 |
| #11 | Manual | Compare inner pages, forms and error states with the homepage |

<a id="mobile"></a>
### 4. Mobile Viewport (svh/dvh), Accessibility & UX

| ID | Result | Condition or review |
| --- | --- | --- |
| #9/#12 | WARN | `100vh`, `100vw`, `h-screen`, `w-screen` → `100svh`, `100dvh`, `w-full` |
| #12 | Manual | Test on real iOS Safari and Android Chrome devices |
| #13a · #13b | FAIL | Missing or multiple H1s, missing main landmark, unlabeled buttons or links, missing required alt attributes |
| #13c | WARN | Tab leaves focus on body under reduced motion |

<a id="content"></a>
### 5. Content Integrity, Technical SEO & Submission Strategy

| ID | Result | Condition or review |
| --- | --- | --- |
| #14 | FAIL | Placeholder copy or empty, `#` or `javascript:void` links |
| #15 | FAIL | Short title (< 3 characters) or missing description, canonical, OG image or icon |
| #16 | Manual | Check cover requirements and freeze deployments during voting |

<a id="systems"></a>
### 6. Deep WebGL & Developer Award Systems Engineering

| ID | Result | Condition or review |
| --- | --- | --- |
| #17a | FAIL | Canvas buffer width / CSS width > 2.15 at DPR 3 |
| #17b | FAIL | Unreadable DOM after context loss. Without the extension the check can pass without simulation |
| #18 | FAIL | CLS > 0.05 |
| #19 | Manual | Verify GPU disposal and listener cleanup after navigation |
| #20 | Manual | Check hover gating, visible focus and reduced motion |
| #21 | WARN | Production document lacks br, gzip or zstd compression |
| #22 | Manual | Verify WebGL recovery and readable fallback content |

<a id="ranks"></a>
## Pre-Flight Readiness Ranks

Add `failures` and `warnings` counts across the static and live [reports](./src/types.ts) for one revision. Use the highest matching rank. These are suggested team criteria, independent of CLI output and official judging.

![D → B → A → S · 4× CPU ≥ 55 FPS · Peak rAF ≤ 2 · CLS ≤ 0.05](./docs/assets/ranks.svg)

| Rank | FAIL | WARN | Exit Code | Extra criteria |
| --- | ---: | ---: | ---: | --- |
| **RANK D · Draft Build** | ≥ 1 | — | 1 | — |
| **RANK B · Nominee Ready** | 0 | ≥ 1 | 0 | — |
| **RANK A · SOTD Contender** | 0 | 0 | 0 | All six pillars reviewed and clear |
| **RANK S · Developer Award Tier** | 0 | 0 | 0 | A + 4x-CPU ≥ 55 FPS, Peak rAF ≤ 2, CLS ≤ 0.05 |

`telemetry.throttledFps` measures scroll performance under 4× CPU slowdown. `telemetry.concurrentRafPeak` is the highest number of `requestAnimationFrame` callbacks scheduled in any 16 ms window. Find CLS in the message for `#18`.

After both runs exit 0, copy this static badge into your README. Recheck each release.

~~~markdown
[![Awwwards QA: Jury Ready](https://img.shields.io/badge/Awwwards%20QA-Jury%20Ready-0a0a0a?style=flat-square)](https://github.com/aydinogluomer-sys/awwwards-qa)
~~~

[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)

<details>
<summary>Copy a rank badge</summary>

~~~markdown
[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)
~~~

~~~markdown
[![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)
~~~

~~~markdown
[![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)
~~~

~~~markdown
[![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)
~~~

</details>

<a id="ci"></a>
## GitHub Actions · CI Gatekeeper

In the site repository, set `PREVIEW_URL` to the deployed revision and save this manual workflow as `.github/workflows/qa.yml`. Exit 0 allows warnings. Exit 1 stops the job on a failure or fatal error.

~~~yaml
name: Awwwards QA
on: [workflow_dispatch]
jobs:
  qa:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          path: site
      - uses: actions/checkout@v4
        with:
          repository: aydinogluomer-sys/awwwards-qa
          path: qa
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - working-directory: qa
        env:
          PREVIEW_URL: ${{ vars.PREVIEW_URL }}
        run: |
          set -e
          test -n "$PREVIEW_URL"
          npm install
          npm run build
          node dist/cli.js scan ../site --json
          npx playwright install --with-deps chromium
          node dist/cli.js "$PREVIEW_URL" --prod --json
~~~

<a id="faq"></a>
## Troubleshooting

- **Chromium missing?** Run `npx playwright install chromium` from the root of the `awwwards-qa` repository.
- **Unexpectedly clean scan?** Verify the target path. An absent directory can return zero failures.
- **Exit 1 without JSON?** Check stderr, preview availability and the URL scheme.

<a id="contribute"></a>
## Contributing and license

Run these checks and include reproduction steps and finding IDs in your pull request.

~~~bash
npm run typecheck
npm run build
npm run scan
~~~

[MIT](./LICENSE) · Ömer Aydınoğlu
