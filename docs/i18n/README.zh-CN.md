<p align="center">
  <a href="../../README.md"><img src="../assets/lang/en.svg" width="100" alt="English"></a>
  <a href="./README.tr.md"><img src="../assets/lang/tr.svg" width="100" alt="Türkçe"></a>
  <a href="./README.es.md"><img src="../assets/lang/es.svg" width="100" alt="Español"></a>
  <a href="./README.fr.md"><img src="../assets/lang/fr.svg" width="100" alt="Français"></a>
  <a href="./README.de.md"><img src="../assets/lang/de.svg" width="100" alt="Deutsch"></a>
  <a href="./README.ja.md"><img src="../assets/lang/ja.svg" width="100" alt="日本語"></a>
  <a href="./README.zh-CN.md"><img src="../assets/lang/zh-CN-active.svg" width="100" alt="简体中文"></a>
</p>

<h1 id="awwwards-qa"><img src="../assets/hero.svg" width="100%" alt="awwwards-qa"></h1>

在向 Awwwards 提交网站前，扫描源代码中的风险模式，并在运行中的预览站点检查滚动卡顿、布局偏移和交互故障。

[![v2.0.0](https://img.shields.io/badge/version-2.0.0-0a0a0a?style=flat-square)](../../package.json) [![MIT](https://img.shields.io/badge/license-MIT-0a0a0a?style=flat-square)](../../LICENSE) [![stack | TypeScript · Rust · Go](https://img.shields.io/badge/stack-TypeScript%20%C2%B7%20Rust%20%C2%B7%20Go-0a0a0a?style=flat-square)](#flow)

<p align="center">
  <a href="#start"><kbd>01 · 快速开始</kbd></a>
  <a href="#cli"><kbd>02 · CLI</kbd></a>
  <a href="#flow"><kbd>03 · 架构</kbd></a>
  <a href="#matrix"><kbd>04 · 六大审计维度</kbd></a>
  <a href="#ranks"><kbd>05 · 提交前就绪等级</kbd></a>
  <a href="#ci"><kbd>06 · CI</kbd></a>
  <a href="#faq"><kbd>07 · 故障排查</kbd></a>
</p>

<a id="start"></a>
## 快速开始

使用 Git 和带 npm 的 Node.js ≥ 20，或使用 Bun。Node 20 为推荐版本，[package.json](../../package.json) 未规定最低版本。只有运行时审计需要 Playwright Chromium。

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

首次扫描检查本仓库。以下终端输出示例使用相对路径。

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

在 `awwwards-qa` 仓库根目录中，将 `../my-site` 换成项目路径。在另一个终端构建并启动网站，然后使用其预览地址。

~~~bash
node dist/cli.js --help
node dist/cli.js scan ../my-site --json
npx playwright install chromium
node dist/cli.js http://localhost:4321 --prod --json
~~~

`scan` 默认扫描 `.`。省略 `--json` 可输出文本。HTTPS 自动启用生产环境检查，HTTP 下用 `--prod` 启用。未指定协议时默认使用 HTTPS，因此本地地址需写明 `http://`。

**Bun**

~~~bash
bun install
bun run build
bun dist/cli.js scan ../my-site --json
~~~

Rust 和 Go 为可选组件。TypeScript 扫描器可识别 Astro、Svelte、Next.js、Tailwind CSS、GSAP、Lenis 和 Three.js。

**[Rust](../../crates/fast-scan/Cargo.toml) · Cargo (edition 2021)**

~~~bash
cargo run --release --manifest-path crates/fast-scan/Cargo.toml -- scan ../my-site --json
~~~

**[Go](../../cmd/fast-scan/go.mod) · Go 1.22+**

~~~bash
go -C cmd/fast-scan run . scan ../../../my-site --json
~~~

<a id="flow"></a>
## 架构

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

静态分析时可从三种扫描器中任选一种。[TypeScript](../../src/static/project-scanner.ts) 读取项目依赖，在源码中匹配特定模式。[Rust](../../crates/fast-scan/src/main.rs) 仅使用标准库逐个扫描文件，而 [Go](../../cmd/fast-scan/main.go) 通过 goroutine 最多同时检查 16 个文件。不同扫描器的匹配规则和时间戳格式有所不同。

预览服务启动后，[Playwright](../../src/runtime/dom-network.ts) 在 Chromium 中打开网站，通过 CDP 采集运行时指标。CLI 只报告问题，不修改文件。智能体可以根据报告，按照 [SKILL.md](../../SKILL.md) 的步骤修复问题、重新构建网站并再次执行两项检查。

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
## 六大审计维度

22 个主题涵盖按条件触发的 CLI 检查和人工复核。静态匹配可能遗漏问题。人工项目没有独立的 CLI 结果。

<a id="hygiene"></a>
### 1. 控制台、网络与代码规范

| ID | 结果 | 触发条件或复核内容 |
| --- | --- | --- |
| #1 | FAIL | 客户端控制台调用、捕获的日志或页面错误 |
| #2 | FAIL | 除 favicon 地址外，HTTP 状态码 ≥ 400 |
| #3 · #3a | FAIL | 配置启用了 `Source Map`，或生产模式下前五个脚本中存在公开的 JSON 映射 |
| #3b | FAIL | 屏蔽指定跟踪器后，正文不超过 20 个字符 |
| #4a · #4b | FAIL | 缺少 GSAP 清理标记或 Three.js 的 `.dispose()` 调用 |
| #4 | WARN | 访问站内页面并返回后，堆内存比率 > 1.45 且增量 > 8 MiB |

<a id="motion"></a>
### 2. 性能、滚动与 60 FPS 动效架构

| ID | 结果 | 触发条件或复核内容 |
| --- | --- | --- |
| #5 | WARN | 同时使用 Lenis 和 GSAP 却没有 `gsap.ticker.add`，或 Peak rAF > 3 |
| #6 | FAIL / WARN | 低于 42 FPS 为 FAIL。其余情况下，低于 52 FPS 或长任务超过六个为 WARN |
| #7 | 人工 | 在隐藏的标签页中暂停高负载循环和音频 |
| #8 | FAIL | `Content-Length` > 2.5 MiB |

<a id="craft"></a>
### 3. 设计系统与视觉细节 — SOTD 核心

| ID | 结果 | 触发条件或复核内容 |
| --- | --- | --- |
| #9 | FAIL | 在 390×844、1440×900、1920×1080 或 2560×1440 下横向溢出超过 1 px |
| #10 | 人工 | 在实际使用场景中体验标志性交互 |
| #11a · #11b | WARN | 无法验证 `::selection`，或不存在的路由返回非 404 状态码 |
| #11 | 人工 | 将内页、表单和错误状态与首页对比 |

<a id="mobile"></a>
### 4. 移动视口（svh/dvh）、无障碍与用户体验

| ID | 结果 | 触发条件或复核内容 |
| --- | --- | --- |
| #9/#12 | WARN | `100vh`, `100vw`, `h-screen`, `w-screen` → `100svh`, `100dvh`, `w-full` |
| #12 | 人工 | 在真实设备上测试 iOS Safari 和 Android Chrome |
| #13a · #13b | FAIL | H1 缺失或重复、缺少 `<main>` 地标区域、按钮或链接缺少标签、缺少必要的 alt 属性 |
| #13c | WARN | 开启减少动态效果后，按 Tab 焦点仍停留在 body |

<a id="content"></a>
### 5. 内容完整性、技术 SEO 与提交策略

| ID | 结果 | 触发条件或复核内容 |
| --- | --- | --- |
| #14 | FAIL | 占位文案、空链接、`#` 或 `javascript:void` 链接 |
| #15 | FAIL | 标题少于三个字符，或缺少描述、canonical、OG 图片或图标 |
| #16 | 人工 | 核对封面要求，投票期间暂停部署 |

<a id="systems"></a>
### 6. 高级 WebGL 与 Developer Award 系统工程

| ID | 结果 | 触发条件或复核内容 |
| --- | --- | --- |
| #17a | FAIL | DPR 为 3 时，canvas 缓冲区宽度 / CSS 宽度 > 2.15 |
| #17b | FAIL | 上下文丢失后 DOM 不可读。不支持 `WEBGL_lose_context` 扩展时可能未经模拟就通过 |
| #18 | FAIL | CLS > 0.05 |
| #19 | 人工 | 检查页面跳转后是否释放 GPU 资源并移除监听器 |
| #20 | 人工 | 检查悬停适用条件、焦点可见性和减少动态效果设置 |
| #21 | WARN | 生产环境 HTML 响应未采用 br、gzip 或 zstd 压缩 |
| #22 | 人工 | 确认 WebGL 能恢复，且备用内容可读 |

<a id="ranks"></a>
## 提交前就绪等级

分别汇总同一版本静态和运行时[报告](../../src/types.ts)中的 `failures` 和 `warnings` 数量，选择符合条件的最高等级。这是供团队参考的建议标准，独立于 CLI 输出和官方评审。

![D → B → A → S · 4× CPU ≥ 55 FPS · Peak rAF ≤ 2 · CLS ≤ 0.05](../assets/ranks.svg)

| 等级 | FAIL | WARN | Exit Code | 附加条件 |
| --- | ---: | ---: | ---: | --- |
| **RANK D · Draft Build** | ≥ 1 | — | 1 | — |
| **RANK B · Nominee Ready** | 0 | ≥ 1 | 0 | — |
| **RANK A · SOTD Contender** | 0 | 0 | 0 | 六大维度均已复核且无问题 |
| **RANK S · Developer Award Tier** | 0 | 0 | 0 | A + 4x-CPU ≥ 55 FPS, Peak rAF ≤ 2, CLS ≤ 0.05 |

`telemetry.throttledFps` 表示 CPU 降速 4 倍时的滚动帧率。`telemetry.concurrentRafPeak` 表示单个 16 ms 时间段内注册的 `requestAnimationFrame` 回调函数数量的峰值。CLS 见 `#18` 的消息。

两次运行都返回 0 后，将以下静态徽章复制到项目 README 中。每次发布时重新核对。

~~~markdown
[![Awwwards QA: Jury Ready](https://img.shields.io/badge/Awwwards%20QA-Jury%20Ready-0a0a0a?style=flat-square)](https://github.com/aydinogluomer-sys/awwwards-qa)
~~~

[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)

<details>
<summary>复制等级徽章</summary>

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

在网站仓库中将 `PREVIEW_URL` 指向已部署的目标版本，并将此手动触发的工作流保存为 `.github/workflows/qa.yml`。Exit 0 允许警告。检查失败或发生致命错误时，Exit 1 会终止任务。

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
## 故障排查

- **找不到 Chromium？** 在 `awwwards-qa` 仓库根目录运行 `npx playwright install chromium`。
- **扫描结果意外地没有问题？** 检查目标路径。目录不存在时也可能返回零项失败。
- **Exit 1 却没有 JSON？** 检查标准错误输出、预览站点的可用性和 URL 协议。

<a id="contribute"></a>
## 贡献与许可

运行以下检查，并在拉取请求中附上复现步骤和问题编号。

~~~bash
npm run typecheck
npm run build
npm run scan
~~~

[MIT](../../LICENSE) · Ömer Aydınoğlu
