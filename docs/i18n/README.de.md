<p align="center">
  <a href="../../README.md"><img src="../assets/lang/en.svg" width="100" alt="English"></a>
  <a href="./README.tr.md"><img src="../assets/lang/tr.svg" width="100" alt="Türkçe"></a>
  <a href="./README.es.md"><img src="../assets/lang/es.svg" width="100" alt="Español"></a>
  <a href="./README.fr.md"><img src="../assets/lang/fr.svg" width="100" alt="Français"></a>
  <a href="./README.de.md"><img src="../assets/lang/de-active.svg" width="100" alt="Deutsch"></a>
  <a href="./README.ja.md"><img src="../assets/lang/ja.svg" width="100" alt="日本語"></a>
  <a href="./README.zh-CN.md"><img src="../assets/lang/zh-CN.svg" width="100" alt="简体中文"></a>
</p>

<h1 id="awwwards-qa"><img src="../assets/hero.svg" width="100%" alt="awwwards-qa"></h1>

Vor der Einreichung bei Awwwards prüft `awwwards-qa` den Quellcode auf riskante Muster und die laufende Vorschau auf ruckelndes Scrollen, Layoutverschiebungen und fehlerhafte Interaktionen.

[![v2.0.0](https://img.shields.io/badge/version-2.0.0-0a0a0a?style=flat-square)](../../package.json) [![MIT](https://img.shields.io/badge/license-MIT-0a0a0a?style=flat-square)](../../LICENSE) [![stack | TypeScript · Rust · Go](https://img.shields.io/badge/stack-TypeScript%20%C2%B7%20Rust%20%C2%B7%20Go-0a0a0a?style=flat-square)](#flow)

<p align="center">
  <a href="#start"><kbd>01 · Schnellstart</kbd></a>
  <a href="#cli"><kbd>02 · CLI</kbd></a>
  <a href="#flow"><kbd>03 · Architektur</kbd></a>
  <a href="#matrix"><kbd>04 · Sechs Prüfsäulen</kbd></a>
  <a href="#ranks"><kbd>05 · Bereitschaftsstufen</kbd></a>
  <a href="#ci"><kbd>06 · CI</kbd></a>
  <a href="#faq"><kbd>07 · Fehlerbehebung</kbd></a>
</p>

<a id="start"></a>
## Schnellstart

Voraussetzungen sind Git und entweder Node.js ≥ 20 mit npm oder Bun. Node 20 ist eine Empfehlung. [package.json](../../package.json) legt keine Mindestversion fest. Nur die Live-Prüfung benötigt Playwright Chromium.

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

Der erste Scan prüft dieses Repository. Die Beispielausgabe zeigt einen relativen Pfad.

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

Die Befehle im Stammverzeichnis des Repositorys `awwwards-qa` ausführen und `../my-site` durch den Projektpfad ersetzen. Die Website in einem zweiten Terminal bauen und starten, dann die Vorschau-URL verwenden.

~~~bash
node dist/cli.js --help
node dist/cli.js scan ../my-site --json
npx playwright install chromium
node dist/cli.js http://localhost:4321 --prod --json
~~~

`scan` prüft standardmäßig `.`. Für die Textausgabe `--json` weglassen. HTTPS aktiviert die Produktionsprüfungen automatisch. Bei HTTP dafür `--prod` verwenden. Lokale URLs mit `http://` angeben, da ohne Protokoll HTTPS gilt.

**Bun**

~~~bash
bun install
bun run build
bun dist/cli.js scan ../my-site --json
~~~

Rust und Go sind optional. Der TypeScript-Scanner erkennt Astro, Svelte, Next.js, Tailwind CSS, GSAP, Lenis und Three.js.

**[Rust](../../crates/fast-scan/Cargo.toml) · Cargo (edition 2021)**

~~~bash
cargo run --release --manifest-path crates/fast-scan/Cargo.toml -- scan ../my-site --json
~~~

**[Go](../../cmd/fast-scan/go.mod) · Go 1.22+**

~~~bash
go -C cmd/fast-scan run . scan ../../../my-site --json
~~~

<a id="flow"></a>
## Architektur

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

Für die statische Analyse stehen drei Scanner zur Wahl. [TypeScript](../../src/static/project-scanner.ts) liest die Projektabhängigkeiten und sucht im Quellcode nach Mustern. Während [Rust](../../crates/fast-scan/src/main.rs) die Dateien allein mit der Standardbibliothek nacheinander verarbeitet, prüft [Go](../../cmd/fast-scan/main.go) mit Goroutinen bis zu 16 Dateien gleichzeitig. Die Erkennungsregeln und das Format der Zeitstempel variieren je nach Scanner.

Sobald die Vorschau läuft, öffnet [Playwright](../../src/runtime/dom-network.ts) die Website in Chromium und erfasst über CDP die Laufzeitdaten. Die CLI meldet Befunde, ohne Dateien zu ändern. Ein Agent kann anhand von [SKILL.md](../../SKILL.md) die Fehler beheben, die Website neu bauen und beide Prüfungen wiederholen.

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
## Sechs Prüfsäulen

Die 22 Themen verbinden bedingte CLI-Befunde mit manuellen Prüfungen. Statische Muster können Fehler übersehen. Manuelle Zeilen haben kein eigenes CLI-Ergebnis.

<a id="hygiene"></a>
### 1. Konsole, Netzwerk und Codehygiene

| ID | Ergebnis | Bedingung oder Prüfung |
| --- | --- | --- |
| #1 | FAIL | Clientseitige Konsolenaufrufe, erfasste Meldungen oder Seitenfehler |
| #2 | FAIL | HTTP ≥ 400 außer bei Favicon-URLs |
| #3 · #3a | FAIL | Aktive Source Maps in der Konfiguration oder öffentliche JSON-Map unter den ersten fünf Skripten im Produktionsmodus |
| #3b | FAIL | Text im Seitenkörper ≤ 20 Zeichen bei blockierten ausgewählten Trackern |
| #4a · #4b | FAIL | Hinweise auf GSAP-Bereinigung oder Three.js-Aufruf `.dispose()` fehlen |
| #4 | WARN | Nach internem Seitenwechsel und Rückkehr Heap-Verhältnis > 1,45 und Zuwachs > 8 MiB |

<a id="motion"></a>
### 2. Leistung, Scrollen und Animationsarchitektur mit 60 FPS

| ID | Ergebnis | Bedingung oder Prüfung |
| --- | --- | --- |
| #5 | WARN | Lenis + GSAP ohne `gsap.ticker.add` oder Peak rAF > 3 |
| #6 | FAIL / WARN | FAIL unter 42 FPS. Sonst WARN unter 52 FPS oder bei mehr als sechs langen Tasks |
| #7 | Manuell | Aufwendige Schleifen und Audio in ausgeblendeten Tabs pausieren |
| #8 | FAIL | `Content-Length` > 2.5 MiB |

<a id="craft"></a>
### 3. Designsystem und visuelle Qualität — SOTD-Kern

| ID | Ergebnis | Bedingung oder Prüfung |
| --- | --- | --- |
| #9 | FAIL | Horizontaler Überlauf > 1 px bei 390×844, 1440×900, 1920×1080 oder 2560×1440 |
| #10 | Manuell | Die charakteristische Interaktion im Kontext ausprobieren |
| #11a · #11b | WARN | `::selection` ungeprüft oder fehlende Route liefert einen anderen Status als 404 |
| #11 | Manuell | Unterseiten, Formulare und Fehlerzustände mit der Startseite vergleichen |

<a id="mobile"></a>
### 4. Mobiler Viewport (svh/dvh), Barrierefreiheit und UX

| ID | Ergebnis | Bedingung oder Prüfung |
| --- | --- | --- |
| #9/#12 | WARN | `100vh`, `100vw`, `h-screen`, `w-screen` → `100svh`, `100dvh`, `w-full` |
| #12 | Manuell | iOS Safari und Android Chrome auf echten Geräten testen |
| #13a · #13b | FAIL | H1 fehlt oder ist mehrfach vorhanden, `<main>`-Landmark fehlt, Schaltflächen oder Links ohne Beschriftung, erforderliche alt-Attribute fehlen |
| #13c | WARN | Bei reduzierter Bewegung bleibt der Fokus nach Tab auf body |

<a id="content"></a>
### 5. Inhaltsintegrität, technisches SEO und Einreichungsstrategie

| ID | Ergebnis | Bedingung oder Prüfung |
| --- | --- | --- |
| #14 | FAIL | Platzhaltertext oder leere Links, `#` oder `javascript:void` |
| #15 | FAIL | Kurzer Titel (< 3 Zeichen) oder fehlende Beschreibung, kanonische URL, OG-Grafik oder Icon |
| #16 | Manuell | Titelbildvorgaben prüfen und Deployments während der Abstimmung pausieren |

<a id="systems"></a>
### 6. Fortgeschrittenes WebGL und Systemtechnik für den Developer Award

| ID | Ergebnis | Bedingung oder Prüfung |
| --- | --- | --- |
| #17a | FAIL | Canvas-Pufferbreite / CSS-Breite > 2,15 bei DPR 3 |
| #17b | FAIL | DOM nach Kontextverlust unlesbar. Ohne `WEBGL_lose_context`-Extension kann der Test ohne Simulation bestehen |
| #18 | FAIL | CLS > 0.05 |
| #19 | Manuell | Nach der Navigation prüfen, ob GPU-Ressourcen freigegeben und Listener entfernt wurden |
| #20 | Manuell | Hover-Bedingungen, sichtbaren Fokus und reduzierte Bewegung prüfen |
| #21 | WARN | HTML-Antwort im Produktionsmodus ohne br-, gzip- oder zstd-Komprimierung |
| #22 | Manuell | WebGL-Wiederherstellung und Lesbarkeit der Ersatzinhalte prüfen |

<a id="ranks"></a>
## Bereitschaftsstufen

Die Anzahl der `failures` und `warnings` aus beiden [Berichten](../../src/types.ts) derselben Revision jeweils addieren. Es gilt die höchste passende Stufe. Diese Empfehlungen für Teams sind unabhängig von CLI und offizieller Jury.

![D → B → A → S · 4× CPU ≥ 55 FPS · Peak rAF ≤ 2 · CLS ≤ 0.05](../assets/ranks.svg)

| Stufe | FAIL | WARN | Exit Code | Zusatzkriterien |
| --- | ---: | ---: | ---: | --- |
| **RANK D · Draft Build** | ≥ 1 | — | 1 | — |
| **RANK B · Nominee Ready** | 0 | ≥ 1 | 0 | — |
| **RANK A · SOTD Contender** | 0 | 0 | 0 | Alle sechs Säulen geprüft und ohne Befund |
| **RANK S · Developer Award Tier** | 0 | 0 | 0 | A + 4x-CPU ≥ 55 FPS, Peak rAF ≤ 2, CLS ≤ 0.05 |

`telemetry.throttledFps` zeigt die Bildrate beim Scrollen mit vierfacher CPU-Verlangsamung. `telemetry.concurrentRafPeak` gibt die höchste Anzahl der innerhalb eines 16-ms-Intervalls registrierten `requestAnimationFrame`-Callbacks an. Der CLS-Wert steht in der Meldung zu `#18`.

Wenn beide Läufe 0 zurückgeben, kann dieses statische Badge in die README übernommen werden. Bei jeder Veröffentlichung erneut prüfen.

~~~markdown
[![Awwwards QA: Jury Ready](https://img.shields.io/badge/Awwwards%20QA-Jury%20Ready-0a0a0a?style=flat-square)](https://github.com/aydinogluomer-sys/awwwards-qa)
~~~

[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)

<details>
<summary>Rangabzeichen kopieren</summary>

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

Im Website-Repository `PREVIEW_URL` auf die bereitgestellte Revision setzen und diesen manuell gestarteten Workflow als `.github/workflows/qa.yml` speichern. Exit 0 erlaubt Warnungen. Exit 1 stoppt den Job bei einer fehlgeschlagenen Prüfung oder einem fatalen Fehler.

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
## Fehlerbehebung

- **Chromium fehlt?** Im Stammverzeichnis des Repositorys `awwwards-qa` `npx playwright install chromium` ausführen.
- **Unerwartet sauberer Scan?** Zielpfad prüfen. Ein fehlender Ordner kann null Fehler liefern.
- **Exit 1 ohne JSON?** stderr, Erreichbarkeit der Vorschau und URL-Protokoll prüfen.

<a id="contribute"></a>
## Beiträge und Lizenz

Die folgenden Prüfungen ausführen und im Pull Request die Schritte zur Reproduktion sowie die Befund-IDs angeben.

~~~bash
npm run typecheck
npm run build
npm run scan
~~~

[MIT](../../LICENSE) · Ömer Aydınoğlu
