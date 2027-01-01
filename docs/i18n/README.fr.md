<p align="center">
  <a href="../../README.md"><img src="../assets/lang/en.svg" width="100" alt="English"></a>
  <a href="./README.tr.md"><img src="../assets/lang/tr.svg" width="100" alt="Türkçe"></a>
  <a href="./README.es.md"><img src="../assets/lang/es.svg" width="100" alt="Español"></a>
  <a href="./README.fr.md"><img src="../assets/lang/fr-active.svg" width="100" alt="Français"></a>
  <a href="./README.de.md"><img src="../assets/lang/de.svg" width="100" alt="Deutsch"></a>
  <a href="./README.ja.md"><img src="../assets/lang/ja.svg" width="100" alt="日本語"></a>
  <a href="./README.zh-CN.md"><img src="../assets/lang/zh-CN.svg" width="100" alt="简体中文"></a>
</p>

<h1 id="awwwards-qa"><img src="../assets/hero.svg" width="100%" alt="awwwards-qa"></h1>

Avant de présenter un site aux Awwwards, repérez les pratiques à risque dans le code et testez l’aperçu en direct pour détecter les saccades de défilement, les décalages de mise en page et les interactions défectueuses.

[![v2.0.0](https://img.shields.io/badge/version-2.0.0-0a0a0a?style=flat-square)](../../package.json) [![MIT](https://img.shields.io/badge/license-MIT-0a0a0a?style=flat-square)](../../LICENSE) [![stack | TypeScript · Rust · Go](https://img.shields.io/badge/stack-TypeScript%20%C2%B7%20Rust%20%C2%B7%20Go-0a0a0a?style=flat-square)](#flow)

<p align="center">
  <a href="#start"><kbd>01 · Démarrage rapide</kbd></a>
  <a href="#cli"><kbd>02 · CLI</kbd></a>
  <a href="#flow"><kbd>03 · Architecture</kbd></a>
  <a href="#matrix"><kbd>04 · Six piliers de l’audit</kbd></a>
  <a href="#ranks"><kbd>05 · Niveaux de préparation</kbd></a>
  <a href="#ci"><kbd>06 · CI</kbd></a>
  <a href="#faq"><kbd>07 · Dépannage</kbd></a>
</p>

<a id="start"></a>
## Démarrage rapide

Utilisez Git et Node.js ≥ 20 avec npm, ou Bun. Node 20 est recommandé. [package.json](../../package.json) ne fixe aucun minimum. Seul l’audit en direct exige Chromium de Playwright.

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

La première analyse porte sur ce dépôt. Le chemin est relatif dans cet exemple.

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

À la racine du dépôt `awwwards-qa`, remplacez `../my-site` par votre projet. Compilez et servez le site dans un autre terminal, puis utilisez son URL de prévisualisation.

~~~bash
node dist/cli.js --help
node dist/cli.js scan ../my-site --json
npx playwright install chromium
node dist/cli.js http://localhost:4321 --prod --json
~~~

`scan` cible `.` par défaut. Omettez `--json` pour obtenir du texte. HTTPS active les contrôles de production. En HTTP, utilisez `--prod`. En local, précisez `http://` car sans protocole le moteur choisit HTTPS.

**Bun**

~~~bash
bun install
bun run build
bun dist/cli.js scan ../my-site --json
~~~

Rust et Go sont facultatifs. L’analyseur TypeScript reconnaît Astro, Svelte, Next.js, Tailwind CSS, GSAP, Lenis et Three.js.

**[Rust](../../crates/fast-scan/Cargo.toml) · Cargo (edition 2021)**

~~~bash
cargo run --release --manifest-path crates/fast-scan/Cargo.toml -- scan ../my-site --json
~~~

**[Go](../../cmd/fast-scan/go.mod) · Go 1.22+**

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

Pour l’analyse statique, choisissez l’un des trois outils. [TypeScript](../../src/static/project-scanner.ts) lit les dépendances du projet et recherche des motifs dans le code. [Rust](../../crates/fast-scan/src/main.rs) traite les fichiers en série avec la seule bibliothèque standard, tandis que [Go](../../cmd/fast-scan/main.go) utilise des goroutines pour examiner jusqu’à 16 fichiers à la fois. Les règles de détection et le format des horodatages varient selon l’outil.

Une fois l’aperçu disponible, [Playwright](../../src/runtime/dom-network.ts) l’ouvre dans Chromium et recueille les mesures via CDP. La CLI signale les problèmes sans modifier les fichiers. Un agent qui suit [SKILL.md](../../SKILL.md) peut alors les corriger, recompiler le site et relancer les deux contrôles.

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
## Six piliers de l’audit

Les 22 thèmes associent résultats conditionnels de la CLI et vérifications humaines. L’analyse statique peut manquer des défauts. Les lignes manuelles n’ont pas de résultat CLI distinct.

<a id="hygiene"></a>
### 1. Console, réseau et hygiène du code

| ID | Résultat | Condition ou vérification |
| --- | --- | --- |
| #1 | FAIL | Appels à la console côté client, journaux capturés ou erreurs de page |
| #2 | FAIL | HTTP ≥ 400 sauf pour les URL du favicon |
| #3 · #3a | FAIL | `source maps` activées dans la configuration ou carte JSON publique parmi les cinq premiers scripts en production |
| #3b | FAIL | Texte du corps ≤ 20 caractères après blocage de certains traceurs |
| #4a · #4b | FAIL | Vérifier les appels de nettoyage GSAP (`revert`/`kill`) ou `.dispose()` de Three.js. Un appel à `kill()` seul ne suffit pas à la détection. |
| #4 | WARN | Après un aller-retour interne, ratio de heap JS > 1,45 et hausse > 8 MiB |

<a id="motion"></a>
### 2. Performances, défilement et architecture des animations à 60 FPS

| ID | Résultat | Condition ou vérification |
| --- | --- | --- |
| #5 | WARN | Lenis + GSAP sans `gsap.ticker.add` ou Peak rAF > 3 |
| #6 | FAIL / WARN | FAIL sous 42 FPS. Sinon WARN sous 52 FPS ou au-delà de six tâches longues |
| #7 | Manuel | Suspendez les boucles coûteuses et le son dans les onglets masqués |
| #8 | FAIL | `Content-Length` > 2.5 MiB |

<a id="craft"></a>
### 3. Système de design et qualité visuelle — cœur SOTD

| ID | Résultat | Condition ou vérification |
| --- | --- | --- |
| #9 | FAIL | Débordement horizontal > 1 px à 390×844, 1440×900, 1920×1080 ou 2560×1440 |
| #10 | Manuel | Testez l’interaction emblématique en contexte |
| #11a · #11b | WARN | `::selection` non vérifié ou route absente avec un statut autre que 404 |
| #11 | Manuel | Comparez les pages internes, formulaires et états d’erreur à l’accueil |

<a id="mobile"></a>
### 4. Zone d’affichage mobile (svh/dvh), accessibilité et UX

| ID | Résultat | Condition ou vérification |
| --- | --- | --- |
| #9/#12 | WARN | `100vh`, `100vw`, `h-screen`, `w-screen` → `100svh`, `100dvh`, `w-full` |
| #12 | Manuel | Testez Safari sous iOS et Chrome sous Android sur des appareils réels |
| #13a · #13b | FAIL | H1 absent ou multiple, landmark `<main>` absent, boutons ou liens sans libellé, attributs alt requis manquants |
| #13c | WARN | Avec les animations réduites, Tab laisse le focus sur body |

<a id="content"></a>
### 5. Intégrité du contenu, SEO technique et stratégie de candidature

| ID | Résultat | Condition ou vérification |
| --- | --- | --- |
| #14 | FAIL | Texte provisoire ou liens vides, `#` ou `javascript:void` |
| #15 | FAIL | Titre court (< 3 caractères) ou absence de description, lien canonique, image OG ou icône |
| #16 | Manuel | Vérifiez les exigences de couverture et gelez les déploiements pendant le vote |

<a id="systems"></a>
### 6. WebGL avancé et ingénierie des systèmes pour le Developer Award

| ID | Résultat | Condition ou vérification |
| --- | --- | --- |
| #17a | FAIL | Largeur du tampon du canvas / largeur CSS > 2,15 à DPR 3 |
| #17b | FAIL | DOM illisible après perte du contexte. Sans l'extension `WEBGL_lose_context`, le contrôle peut réussir sans simulation |
| #18 | FAIL | CLS > 0.05 |
| #19 | Manuel | Vérifiez la libération des ressources GPU et la suppression des écouteurs après navigation |
| #20 | Manuel | Vérifiez les conditions de survol, le focus visible et la réduction des animations |
| #21 | WARN | Réponse HTML en production sans compression br, gzip ou zstd |
| #22 | Manuel | Vérifiez la reprise de WebGL et la lisibilité du contenu de secours |

<a id="ranks"></a>
## Niveaux de préparation

Additionnez séparément les nombres de `failures` et `warnings` des [rapports](../../src/types.ts) statique et en direct pour une même révision. Retenez le niveau applicable le plus élevé. Ces repères d’équipe sont indépendants de la CLI et du jury officiel.

![D → B → A → S · 4× CPU ≥ 55 FPS · Peak rAF ≤ 2 · CLS ≤ 0.05](../assets/ranks.svg)

| Niveau | FAIL | WARN | Exit Code | Critères supplémentaires |
| --- | ---: | ---: | ---: | --- |
| **RANK D · Draft Build** | ≥ 1 | — | 1 | — |
| **RANK B · Nominee Ready** | 0 | ≥ 1 | 0 | — |
| **RANK A · SOTD Contender** | 0 | 0 | 0 | Six piliers vérifiés sans problème |
| **RANK S · Developer Award Tier** | 0 | 0 | 0 | A + 4x-CPU ≥ 55 FPS, Peak rAF ≤ 2, CLS ≤ 0.05 |

`telemetry.throttledFps` indique la fréquence d’images pendant le défilement avec un processeur ralenti 4×. `telemetry.concurrentRafPeak` correspond au nombre maximal de callbacks `requestAnimationFrame` programmés sur une tranche de 16 ms. Le CLS figure dans le message du constat `#18`.

Si les deux commandes renvoient 0, copiez ce badge statique dans votre README. Vérifiez-le à chaque version.

~~~markdown
[![Awwwards QA: Jury Ready](https://img.shields.io/badge/Awwwards%20QA-Jury%20Ready-0a0a0a?style=flat-square)](https://github.com/aydinogluomer-sys/awwwards-qa)
~~~

[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)

<details>
<summary>Copier un badge de niveau</summary>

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

Dans le dépôt du site, faites pointer `PREVIEW_URL` vers la révision déployée et enregistrez ce flux manuel dans `.github/workflows/qa.yml`. Exit 0 autorise les avertissements. Exit 1 arrête le travail en cas d’échec ou d’erreur fatale.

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
## Dépannage

- **Chromium absent ?** Lancez `npx playwright install chromium` à la racine du dépôt `awwwards-qa`.
- **Analyse trop propre ?** Vérifiez le chemin. Un dossier inexistant peut donner zéro échec.
- **Exit 1 sans JSON ?** Vérifiez stderr, la disponibilité de l’aperçu en direct et le protocole de l’URL.

<a id="contribute"></a>
## Contributions et licence

Lancez ces vérifications et joignez les étapes de reproduction et les identifiants des constats à votre pull request.

~~~bash
npm run typecheck
npm run build
npm run scan
~~~

[MIT](../../LICENSE) · Ömer Aydınoğlu
