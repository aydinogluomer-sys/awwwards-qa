<p align="center">
  <a href="../../README.md"><img src="../assets/lang/en.svg" width="100" alt="English"></a>
  <a href="./README.tr.md"><img src="../assets/lang/tr.svg" width="100" alt="Türkçe"></a>
  <a href="./README.es.md"><img src="../assets/lang/es-active.svg" width="100" alt="Español"></a>
  <a href="./README.fr.md"><img src="../assets/lang/fr.svg" width="100" alt="Français"></a>
  <a href="./README.de.md"><img src="../assets/lang/de.svg" width="100" alt="Deutsch"></a>
  <a href="./README.ja.md"><img src="../assets/lang/ja.svg" width="100" alt="日本語"></a>
  <a href="./README.zh-CN.md"><img src="../assets/lang/zh-CN.svg" width="100" alt="简体中文"></a>
</p>

<h1 id="awwwards-qa"><img src="../assets/hero.svg" width="100%" alt="awwwards-qa"></h1>

Antes de presentar un sitio a Awwwards, busca patrones de riesgo en el código y comprueba en la vista previa si hay tirones al desplazarse, desplazamientos de layout (CLS) o interacciones rotas.

[![v2.0.0](https://img.shields.io/badge/version-2.0.0-0a0a0a?style=flat-square)](../../package.json) [![MIT](https://img.shields.io/badge/license-MIT-0a0a0a?style=flat-square)](../../LICENSE) [![stack | TypeScript · Rust · Go](https://img.shields.io/badge/stack-TypeScript%20%C2%B7%20Rust%20%C2%B7%20Go-0a0a0a?style=flat-square)](#flow)

<p align="center">
  <a href="#start"><kbd>01 · Inicio rápido</kbd></a>
  <a href="#cli"><kbd>02 · CLI</kbd></a>
  <a href="#flow"><kbd>03 · Arquitectura</kbd></a>
  <a href="#matrix"><kbd>04 · Seis pilares de auditoría</kbd></a>
  <a href="#ranks"><kbd>05 · Niveles de preparación</kbd></a>
  <a href="#ci"><kbd>06 · CI</kbd></a>
  <a href="#faq"><kbd>07 · Resolución de problemas</kbd></a>
</p>

<a id="start"></a>
## Inicio rápido

Usa Git y Node.js ≥ 20 con npm, o Bun. Node 20 es una recomendación. [package.json](../../package.json) no fija un mínimo. Solo la auditoría en vivo requiere Chromium de Playwright.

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

El primer análisis revisa este repositorio. El ejemplo muestra una ruta relativa.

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

Desde la raíz del repositorio `awwwards-qa`, sustituye `../my-site` por tu proyecto. Compila y sirve el sitio en otra terminal y usa la URL de la vista previa.

~~~bash
node dist/cli.js --help
node dist/cli.js scan ../my-site --json
npx playwright install chromium
node dist/cli.js http://localhost:4321 --prod --json
~~~

`scan` usa `.` por defecto. Omite `--json` para obtener texto. HTTPS activa los controles de producción. Con HTTP usa `--prod`. Escribe `http://` en local porque los hosts sin protocolo usan HTTPS.

**Bun**

~~~bash
bun install
bun run build
bun dist/cli.js scan ../my-site --json
~~~

Rust y Go son opcionales. El analizador TypeScript reconoce Astro, Svelte, Next.js, Tailwind CSS, GSAP, Lenis y Three.js.

**[Rust](../../crates/fast-scan/Cargo.toml) · Cargo (edition 2021)**

~~~bash
cargo run --release --manifest-path crates/fast-scan/Cargo.toml -- scan ../my-site --json
~~~

**[Go](../../cmd/fast-scan/go.mod) · Go 1.22+**

~~~bash
go -C cmd/fast-scan run . scan ../../../my-site --json
~~~

<a id="flow"></a>
## Arquitectura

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

Para el análisis estático, elige una de las tres herramientas. [TypeScript](../../src/static/project-scanner.ts) lee las dependencias del proyecto y busca patrones en el código. [Rust](../../crates/fast-scan/src/main.rs) analiza los archivos en serie usando solo la biblioteca estándar, mientras que [Go](../../cmd/fast-scan/main.go) usa goroutines para examinar hasta 16 archivos a la vez. Las reglas de detección y el formato de las marcas de tiempo varían según la herramienta.

Cuando la vista previa está lista, [Playwright](../../src/runtime/dom-network.ts) la abre en Chromium y recoge métricas mediante CDP. La CLI informa de los problemas sin modificar archivos. Un agente que siga [SKILL.md](../../SKILL.md) puede corregirlos, volver a compilar el sitio y repetir ambas pruebas.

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
## Seis pilares de auditoría

Los 22 temas combinan hallazgos condicionales de la CLI y revisión humana. El análisis estático puede omitir defectos. Las filas manuales carecen de resultado independiente en la CLI.

<a id="hygiene"></a>
### 1. Consola, red e higiene del código

| ID | Resultado | Condición o revisión |
| --- | --- | --- |
| #1 | FAIL | Llamadas a la consola del cliente, registros capturados o errores de página |
| #2 | FAIL | HTTP ≥ 400 salvo las URL del favicon |
| #3 · #3a | FAIL | `source maps` activos en la configuración o mapa JSON público entre los cinco primeros scripts en producción |
| #3b | FAIL | Texto del cuerpo ≤ 20 caracteres al bloquear rastreadores seleccionados |
| #4a · #4b | FAIL | Faltan indicios de limpieza de GSAP o `.dispose()` de Three.js |
| #4 | WARN | Tras visitar una ruta interna y volver, relación de heap > 1,45 y aumento > 8 MiB |

<a id="motion"></a>
### 2. Rendimiento, desplazamiento y arquitectura de animación a 60 FPS

| ID | Resultado | Condición o revisión |
| --- | --- | --- |
| #5 | WARN | Lenis + GSAP sin `gsap.ticker.add` o Peak rAF > 3 |
| #6 | FAIL / WARN | FAIL por debajo de 42 FPS. En otro caso, WARN por debajo de 52 FPS o con más de seis tareas largas |
| #7 | Manual | Pausa los bucles costosos y el audio en pestañas ocultas |
| #8 | FAIL | `Content-Length` > 2.5 MiB |

<a id="craft"></a>
### 3. Sistema de diseño y calidad visual — núcleo SOTD

| ID | Resultado | Condición o revisión |
| --- | --- | --- |
| #9 | FAIL | Desbordamiento horizontal > 1 px a 390×844, 1440×900, 1920×1080 o 2560×1440 |
| #10 | Manual | Prueba la interacción distintiva en contexto |
| #11a · #11b | WARN | `::selection` sin verificar o ruta inexistente con estado distinto de 404 |
| #11 | Manual | Compara páginas interiores, formularios y estados de error con la página de inicio |

<a id="mobile"></a>
### 4. Área visible móvil (svh/dvh), accesibilidad y UX

| ID | Resultado | Condición o revisión |
| --- | --- | --- |
| #9/#12 | WARN | `100vh`, `100vw`, `h-screen`, `w-screen` → `100svh`, `100dvh`, `w-full` |
| #12 | Manual | Prueba Safari en iOS y Chrome en Android en dispositivos reales |
| #13a · #13b | FAIL | Falta H1 o hay varios, falta el landmark `<main>`, hay controles o enlaces sin etiqueta o faltan atributos alt obligatorios |
| #13c | WARN | Con movimiento reducido, Tab deja el foco en body |

<a id="content"></a>
### 5. Integridad del contenido, SEO técnico y estrategia de presentación

| ID | Resultado | Condición o revisión |
| --- | --- | --- |
| #14 | FAIL | Texto provisional o enlaces vacíos, `#` o `javascript:void` |
| #15 | FAIL | Título corto (< 3 caracteres) o falta descripción, canonical, imagen OG o icono |
| #16 | Manual | Revisa los requisitos de portada y suspende los despliegues durante la votación |

<a id="systems"></a>
### 6. WebGL avanzado e ingeniería de sistemas para el Developer Award

| ID | Resultado | Condición o revisión |
| --- | --- | --- |
| #17a | FAIL | Ancho del búfer del canvas / ancho CSS > 2,15 con DPR 3 |
| #17b | FAIL | DOM ilegible al perder el contexto. Sin la extensión `WEBGL_lose_context`, la prueba puede pasar sin simulación |
| #18 | FAIL | CLS > 0.05 |
| #19 | Manual | Verifica la liberación de recursos de GPU y la eliminación de event listeners tras navegar |
| #20 | Manual | Comprueba las condiciones de hover, el foco visible y el movimiento reducido |
| #21 | WARN | Respuesta HTML en producción sin compresión br, gzip o zstd |
| #22 | Manual | Verifica la recuperación de WebGL y la legibilidad del contenido alternativo |

<a id="ranks"></a>
## Niveles de preparación

Suma por separado los recuentos de `failures` y `warnings` de los [informes](../../src/types.ts) estático y en vivo de la misma revisión. Elige el nivel más alto aplicable. Son criterios sugeridos para el equipo, independientes de la CLI y del jurado oficial.

![D → B → A → S · 4× CPU ≥ 55 FPS · Peak rAF ≤ 2 · CLS ≤ 0.05](../assets/ranks.svg)

| Nivel | FAIL | WARN | Exit Code | Criterios adicionales |
| --- | ---: | ---: | ---: | --- |
| **RANK D · Draft Build** | ≥ 1 | — | 1 | — |
| **RANK B · Nominee Ready** | 0 | ≥ 1 | 0 | — |
| **RANK A · SOTD Contender** | 0 | 0 | 0 | Los seis pilares revisados y sin problemas |
| **RANK S · Developer Award Tier** | 0 | 0 | 0 | A + 4x-CPU ≥ 55 FPS, Peak rAF ≤ 2, CLS ≤ 0.05 |

`telemetry.throttledFps` indica la tasa de fotogramas durante el desplazamiento con la CPU ralentizada 4×. `telemetry.concurrentRafPeak` indica el número máximo de callbacks de `requestAnimationFrame` programados en un intervalo de 16 ms. El CLS aparece en el mensaje del hallazgo `#18`.

Si ambas ejecuciones terminan con 0, copia esta insignia estática en tu README. Revísala en cada versión.

~~~markdown
[![Awwwards QA: Jury Ready](https://img.shields.io/badge/Awwwards%20QA-Jury%20Ready-0a0a0a?style=flat-square)](https://github.com/aydinogluomer-sys/awwwards-qa)
~~~

[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)

<details>
<summary>Copiar una insignia de nivel</summary>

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

En el repositorio del sitio, apunta `PREVIEW_URL` a la revisión desplegada y guarda este flujo manual como `.github/workflows/qa.yml`. Exit 0 permite avisos. Exit 1 detiene el trabajo ante un fallo o error fatal.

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
## Resolución de problemas

- **¿Falta Chromium?** Ejecuta `npx playwright install chromium` en la raíz del repositorio `awwwards-qa`.
- **¿Análisis demasiado limpio?** Verifica la ruta. Un directorio inexistente puede devolver cero fallos.
- **¿Exit 1 sin JSON?** Comprueba stderr, la disponibilidad de la vista previa y el protocolo de la URL.

<a id="contribute"></a>
## Contribuciones y licencia

Ejecuta estas pruebas e incluye los pasos de reproducción y los identificadores de los hallazgos en tu pull request.

~~~bash
npm run typecheck
npm run build
npm run scan
~~~

[MIT](../../LICENSE) · Ömer Aydınoğlu
