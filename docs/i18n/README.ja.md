<p align="center">
  <a href="../../README.md"><img src="../assets/lang/en.svg" width="100" alt="English"></a>
  <a href="./README.tr.md"><img src="../assets/lang/tr.svg" width="100" alt="Türkçe"></a>
  <a href="./README.es.md"><img src="../assets/lang/es.svg" width="100" alt="Español"></a>
  <a href="./README.fr.md"><img src="../assets/lang/fr.svg" width="100" alt="Français"></a>
  <a href="./README.de.md"><img src="../assets/lang/de.svg" width="100" alt="Deutsch"></a>
  <a href="./README.ja.md"><img src="../assets/lang/ja-active.svg" width="100" alt="日本語"></a>
  <a href="./README.zh-CN.md"><img src="../assets/lang/zh-CN.svg" width="100" alt="简体中文"></a>
</p>

<h1 id="awwwards-qa"><img src="../assets/hero.svg" width="100%" alt="awwwards-qa"></h1>

Awwwards への応募前にソースコードの問題になりやすいパターンを探し、プレビューでスクロールの引っかかり、レイアウトのずれ、操作の不具合を確認できます。

[![v2.0.0](https://img.shields.io/badge/version-2.0.0-0a0a0a?style=flat-square)](../../package.json) [![MIT](https://img.shields.io/badge/license-MIT-0a0a0a?style=flat-square)](../../LICENSE) [![stack | TypeScript · Rust · Go](https://img.shields.io/badge/stack-TypeScript%20%C2%B7%20Rust%20%C2%B7%20Go-0a0a0a?style=flat-square)](#flow)

<p align="center">
  <a href="#start"><kbd>01 · クイックスタート</kbd></a>
  <a href="#cli"><kbd>02 · CLI</kbd></a>
  <a href="#flow"><kbd>03 · アーキテクチャ</kbd></a>
  <a href="#matrix"><kbd>04 · 監査の6つの柱</kbd></a>
  <a href="#ranks"><kbd>05 · 応募前の準備ランク</kbd></a>
  <a href="#ci"><kbd>06 · CI</kbd></a>
  <a href="#faq"><kbd>07 · トラブルシューティング</kbd></a>
</p>

<a id="start"></a>
## クイックスタート

Git と、npm 付きの Node.js ≥ 20 または Bun を使います。Node 20 は推奨値で、[package.json](../../package.json) に最低バージョンの指定はありません。Playwright の Chromium が必要なのは実行時監査だけです。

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

最初のスキャンはこのリポジトリが対象です。実際のターミナル出力は以下のとおりです。パスは相対表記にしています。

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

`awwwards-qa` リポジトリのルートディレクトリで `../my-site` を対象プロジェクトのパスに置き換えます。別の端末でサイトをビルドして起動し、プレビュー URL を使います。

~~~bash
node dist/cli.js --help
node dist/cli.js scan ../my-site --json
npx playwright install chromium
node dist/cli.js http://localhost:4321 --prod --json
~~~

`scan` の既定の対象は `.` です。テキスト出力には `--json` を省きます。HTTPS では本番用チェックが自動で有効になります。HTTP では `--prod` を指定します。プロトコルの既定は HTTPS なのでローカルでは `http://` を明記します。

**Bun**

~~~bash
bun install
bun run build
bun dist/cli.js scan ../my-site --json
~~~

Rust と Go は任意です。TypeScript スキャナーは Astro、Svelte、Next.js、Tailwind CSS、GSAP、Lenis、Three.js を認識します。

**[Rust](../../crates/fast-scan/Cargo.toml) · Cargo (edition 2021)**

~~~bash
cargo run --release --manifest-path crates/fast-scan/Cargo.toml -- scan ../my-site --json
~~~

**[Go](../../cmd/fast-scan/go.mod) · Go 1.22+**

~~~bash
go -C cmd/fast-scan run . scan ../../../my-site --json
~~~

<a id="flow"></a>
## アーキテクチャ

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

静的解析には3種類のスキャナーから1つを選びます。[TypeScript](../../src/static/project-scanner.ts) はプロジェクトの依存関係を読み込み、ソースコードから特定のパターンを探します。[Rust](../../crates/fast-scan/src/main.rs) は標準ライブラリだけでファイルを順番に処理し、[Go](../../cmd/fast-scan/main.go) は goroutine を使って最大16ファイルを同時に調べます。検出ルールとタイムスタンプの形式はスキャナーによって異なります。

プレビューが起動すると、[Playwright](../../src/runtime/dom-network.ts) が Chromium でサイトを開き、CDP 経由で実行時の指標を収集します。CLI はファイルを変更せずに結果を報告します。その結果をもとに、エージェントは [SKILL.md](../../SKILL.md) の手順に従って修正と再ビルドを行い、両方の検査を繰り返します。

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
## 監査の6つの柱

22項目には条件に応じた CLI の検出と目視・手動確認が含まれます。静的照合では見落としがあり得ます。手動の行に独立した CLI 結果はありません。

<a id="hygiene"></a>
### 1. コンソール、ネットワーク、コードの健全性

| ID | 結果 | 条件または確認事項 |
| --- | --- | --- |
| #1 | FAIL | クライアントのコンソール呼び出し、記録されたログ、ページエラー |
| #2 | FAIL | favicon の URL を除く HTTP ≥ 400 |
| #3 · #3a | FAIL | 設定でソースマップが有効、または本番モードで最初の5本のスクリプトに公開 JSON マップがある |
| #3b | FAIL | 指定のトラッカーをブロックしたときに本文が20文字以下 |
| #4a · #4b | FAIL | GSAP のクリーンアップ処理（`revert` / `kill`）または Three.js の `.dispose()` を確認する。`kill()` 単独では検出されない |
| #4 | WARN | 内部ページを往復した後のヒープ比率 > 1.45 かつ増加量 > 8 MiB |

<a id="motion"></a>
### 2. パフォーマンス、スクロール、60 FPS のモーション設計

| ID | 結果 | 条件または確認事項 |
| --- | --- | --- |
| #5 | WARN | Lenis + GSAP で `gsap.ticker.add` がない、または Peak rAF > 3 |
| #6 | FAIL / WARN | 42 FPS 未満は FAIL。それ以外で52 FPS 未満または長時間タスクが6件を超える場合は WARN |
| #7 | 手動 | 非表示タブで重いループと音声を一時停止する |
| #8 | FAIL | `Content-Length` > 2.5 MiB |

<a id="craft"></a>
### 3. デザインシステムと視覚的な完成度 — SOTD の中核

| ID | 結果 | 条件または確認事項 |
| --- | --- | --- |
| #9 | FAIL | 390×844、1440×900、1920×1080、2560×1440 のいずれかで横にはみ出す幅が 1 px を超える |
| #10 | 手動 | サイトを特徴づける操作を実際の利用場面で試す |
| #11a · #11b | WARN | `::selection` を確認できない、または存在しないパスが404以外を返す |
| #11 | 手動 | 下層ページ、フォーム、エラー表示をトップページと比較する |

<a id="mobile"></a>
### 4. モバイルの表示領域（svh/dvh）、アクセシビリティと UX

| ID | 結果 | 条件または確認事項 |
| --- | --- | --- |
| #9/#12 | WARN | `100vh`, `100vw`, `h-screen`, `w-screen` → `100svh`, `100dvh`, `w-full` |
| #12 | 手動 | 実機の iOS Safari と Android Chrome で試す |
| #13a · #13b | FAIL | H1 がないか複数ある、`<main>` ランドマークがない、ボタンやリンクにラベルがない、必要な alt 属性がない |
| #13c | WARN | `prefers-reduced-motion`（視差効果・動きの軽減）が有効なときに Tab を押してもフォーカスが body に残る |

<a id="content"></a>
### 5. コンテンツの整合性、技術的 SEO と応募戦略

| ID | 結果 | 条件または確認事項 |
| --- | --- | --- |
| #14 | FAIL | 仮の文章、空のリンク、`#` または `javascript:void` のリンク |
| #15 | FAIL | タイトルが3文字未満、または説明、canonical、OG 画像、アイコンが欠落 |
| #16 | 手動 | カバーの要件を確認し、投票中はデプロイを停止する |

<a id="systems"></a>
### 6. 高度な WebGL と Developer Award のためのシステム設計

| ID | 結果 | 条件または確認事項 |
| --- | --- | --- |
| #17a | FAIL | DPR 3 で canvas のバッファ幅 / CSS 幅 > 2.15 |
| #17b | FAIL | コンテキスト消失後に DOM が読めない。`WEBGL_lose_context` 拡張がない環境ではシミュレーションなしで通過する場合があります |
| #18 | FAIL | CLS > 0.05 |
| #19 | 手動 | ページ遷移後の GPU リソース解放とリスナー削除を確認する |
| #20 | 手動 | ホバーの適用条件、フォーカス表示、`prefers-reduced-motion`（視差効果・動きの軽減）を確認する |
| #21 | WARN | 本番環境の HTML レスポンスに br、gzip、zstd の圧縮がない |
| #22 | 手動 | WebGL の復旧と代替コンテンツの読みやすさを確認する |

<a id="ranks"></a>
## 応募前の準備ランク

同じリビジョンの静的・実行時[レポート](../../src/types.ts)で `failures` と `warnings` の件数をそれぞれ合計し、該当する最高ランクを選びます。チーム用の目安であり、CLI の判定や公式審査とは独立しています。

![D → B → A → S · 4× CPU ≥ 55 FPS · Peak rAF ≤ 2 · CLS ≤ 0.05](../assets/ranks.svg)

| ランク | FAIL | WARN | Exit Code | 追加条件 |
| --- | ---: | ---: | ---: | --- |
| **RANK D · Draft Build** | ≥ 1 | — | 1 | — |
| **RANK B · Nominee Ready** | 0 | ≥ 1 | 0 | — |
| **RANK A · SOTD Contender** | 0 | 0 | 0 | 6つの柱をすべて確認し問題なし |
| **RANK S · Developer Award Tier** | 0 | 0 | 0 | A + 4x-CPU ≥ 55 FPS, Peak rAF ≤ 2, CLS ≤ 0.05 |

`telemetry.throttledFps` は CPU を4倍遅くしたときのスクロール中のフレームレートです。`telemetry.concurrentRafPeak` は 16 ms の区間内に登録された `requestAnimationFrame` コールバック数の最大値です。CLS は `#18` のメッセージで確認できます。

両方の終了コードが0なら、次の静的バッジを README に貼り付けます。リリースごとに再確認してください。

~~~markdown
[![Awwwards QA: Jury Ready](https://img.shields.io/badge/Awwwards%20QA-Jury%20Ready-0a0a0a?style=flat-square)](https://github.com/aydinogluomer-sys/awwwards-qa)
~~~

[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)

<details>
<summary>ランクバッジをコピー</summary>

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

サイトのリポジトリで `PREVIEW_URL` にデプロイ済みの対象版の URL を設定し、手動起動のワークフローを `.github/workflows/qa.yml` として保存します。Exit 0 は警告を許容します。検査失敗または致命的なエラーでは Exit 1 でジョブが停止します。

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
## トラブルシューティング

- **Chromium が見つからない場合** `awwwards-qa` リポジトリのルートディレクトリで `npx playwright install chromium` を実行します。
- **予想に反して問題が出ない場合** 対象パスを確認します。存在しないディレクトリでも失敗が0件になる場合があります。
- **JSON なしで Exit 1 になる場合** 標準エラー出力、プレビューへの接続、URL のプロトコルを確認します。

<a id="contribute"></a>
## 貢献とライセンス

以下の検査を実行し、プルリクエストに再現手順と検出項目の ID を記載してください。

~~~bash
npm run typecheck
npm run build
npm run scan
~~~

[MIT](../../LICENSE) · Ömer Aydınoğlu
