<p align="center">
  <a href="../../README.md"><img src="../assets/lang/en.svg" width="100" alt="English"></a>
  <a href="./README.tr.md"><img src="../assets/lang/tr-active.svg" width="100" alt="Türkçe"></a>
  <a href="./README.es.md"><img src="../assets/lang/es.svg" width="100" alt="Español"></a>
  <a href="./README.fr.md"><img src="../assets/lang/fr.svg" width="100" alt="Français"></a>
  <a href="./README.de.md"><img src="../assets/lang/de.svg" width="100" alt="Deutsch"></a>
  <a href="./README.ja.md"><img src="../assets/lang/ja.svg" width="100" alt="日本語"></a>
  <a href="./README.zh-CN.md"><img src="../assets/lang/zh-CN.svg" width="100" alt="简体中文"></a>
</p>

<h1 id="awwwards-qa"><img src="../assets/hero.svg" width="100%" alt="awwwards-qa"></h1>

`awwwards-qa`, Awwwards başvurusuna hazırlanan projelerde kaynak koddaki riskli kalıpları statik olarak tarar. Çalışan önizlemede kaydırma takılmalarını, düzen kaymalarını (CLS) ve kırık etkileşimleri Playwright + Chromium CDP ile denetler.

[![v2.0.0](https://img.shields.io/badge/version-2.0.0-0a0a0a?style=flat-square)](../../package.json) [![MIT](https://img.shields.io/badge/license-MIT-0a0a0a?style=flat-square)](../../LICENSE) [![stack | TypeScript · Rust · Go](https://img.shields.io/badge/stack-TypeScript%20%C2%B7%20Rust%20%C2%B7%20Go-0a0a0a?style=flat-square)](#flow)

<p align="center">
  <a href="#start"><kbd>01 · Hızlı başlangıç</kbd></a>
  <a href="#cli"><kbd>02 · CLI</kbd></a>
  <a href="#flow"><kbd>03 · Mimari</kbd></a>
  <a href="#matrix"><kbd>04 · Altı denetim sütunu</kbd></a>
  <a href="#ranks"><kbd>05 · Başvuru öncesi hazırlık kademeleri</kbd></a>
  <a href="#ci"><kbd>06 · CI</kbd></a>
  <a href="#faq"><kbd>07 · Sorun giderme</kbd></a>
</p>

<a id="start"></a>
## Hızlı başlangıç

Git ile birlikte npm ve Node.js ≥ 20 veya Bun kullanın. Node 20 öneridir. [package.json](../../package.json) alt sınır belirtmez. Playwright Chromium yalnızca canlı denetimde gerekir.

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

İlk tarama bu depoyu inceler. Örnek çıktıda dizin yolu göreli olarak gösteriliyor.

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

`awwwards-qa` kök dizininde `../my-site` yerine projenizin yolunu yazın. Siteyi başka bir terminalde derleyip başlatın ve önizleme adresini kullanın.

~~~bash
node dist/cli.js --help
node dist/cli.js scan ../my-site --json
npx playwright install chromium
node dist/cli.js http://localhost:4321 --prod --json
~~~

`scan` varsayılan olarak `.` dizinini tarar. Metin için `--json` seçeneğini kaldırın. HTTPS üretim kontrollerini otomatik açar. HTTP için `--prod` kullanın. Protokol belirtilmezse HTTPS seçildiğinden yerelde `http://` yazın.

**Bun**

~~~bash
bun install
bun run build
bun dist/cli.js scan ../my-site --json
~~~

Rust ve Go isteğe bağlıdır. TypeScript tarayıcısı Astro, Svelte, Next.js, Tailwind CSS, GSAP, Lenis ve Three.js bağımlılıklarını tanır.

**[Rust](../../crates/fast-scan/Cargo.toml) · Cargo (edition 2021)**

~~~bash
cargo run --release --manifest-path crates/fast-scan/Cargo.toml -- scan ../my-site --json
~~~

**[Go](../../cmd/fast-scan/go.mod) · Go 1.22+**

~~~bash
go -C cmd/fast-scan run . scan ../../../my-site --json
~~~

<a id="flow"></a>
## Mimari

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

Statik analiz için üç tarayıcıdan birini seçebilirsiniz. [TypeScript](../../src/static/project-scanner.ts) tarayıcısı proje bağımlılıklarını okur ve kaynak kodda belirli kalıpları arar. [Rust](../../crates/fast-scan/src/main.rs) yalnızca standart kütüphaneyi kullanarak dosyaları sırayla tararken [Go](../../cmd/fast-scan/main.go) goroutine’lerle aynı anda en fazla 16 dosyayı inceler. Eşleştirme kuralları ve zaman damgası biçimleri tarayıcıya göre değişir.

Önizleme hazır olduğunda [Playwright](../../src/runtime/dom-network.ts) siteyi Chromium’da açar ve CDP üzerinden çalışma zamanı ölçümlerini toplar. CLI dosyaları değiştirmeden bulguları raporlar. [SKILL.md](../../SKILL.md) adımlarını izleyen ajan bu bulgulara göre sorunları düzeltir, siteyi yeniden derler ve her iki denetimi tekrarlar.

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
## Altı denetim sütunu

22 konu, koşula bağlı CLI bulgularını ve insan incelemesini kapsar. Statik eşleşmeler kusurları kaçırabilir. Elle denetim satırları bağımsız CLI sonucu üretmez.

<a id="hygiene"></a>
### 1. Konsol, ağ ve kod hijyeni

| ID | Sonuç | Koşul veya inceleme |
| --- | --- | --- |
| #1 | FAIL | İstemci konsol çağrıları, yakalanan kayıtlar veya sayfa hataları |
| #2 | FAIL | Favicon adresleri dışında HTTP ≥ 400 |
| #3 · #3a | FAIL | Yapılandırmada açık bırakılmış source map'ler veya üretim modunda ilk beş betik arasında erişilebilir JSON haritası |
| #3b | FAIL | Seçili izleyiciler engellendiğinde gövde metni ≤ 20 karakter |
| #4a · #4b | FAIL | GSAP temizleme (`revert` / `kill`) çağrılarını veya Three.js `.dispose()` kullanımını kontrol edin. Tarayıcı tek başına `kill()` çağrısını tanımaz. |
| #4 | WARN | İç sayfadan dönüşte heap oranı > 1,45 ve artış > 8 MiB |

<a id="motion"></a>
### 2. Performans, kaydırma ve 60 FPS hareket mimarisi

| ID | Sonuç | Koşul veya inceleme |
| --- | --- | --- |
| #5 | WARN | Lenis + GSAP için `gsap.ticker.add` eksik veya Peak rAF > 3 |
| #6 | FAIL / WARN | 42 FPS altı FAIL. Diğer durumlarda 52 FPS altı veya altıdan fazla uzun görev WARN |
| #7 | Elle | Arka plandaki sekmelerde ağır döngüleri ve sesi duraklatın |
| #8 | FAIL | `Content-Length` > 2.5 MiB |

<a id="craft"></a>
### 3. Tasarım sistemi ve görsel işçilik — SOTD özü

| ID | Sonuç | Koşul veya inceleme |
| --- | --- | --- |
| #9 | FAIL | 390×844, 1440×900, 1920×1080 veya 2560×1440 boyutunda yatay taşma > 1 px |
| #10 | Elle | Siteye özgü etkileşimi kullanım bağlamında deneyin |
| #11a · #11b | WARN | `::selection` doğrulanamadı veya olmayan sayfanın durum kodu 404 dışında |
| #11 | Elle | İç sayfaları, formları ve hata durumlarını ana sayfayla karşılaştırın |

<a id="mobile"></a>
### 4. Mobil görünüm alanı (svh/dvh), erişilebilirlik ve kullanıcı deneyimi

| ID | Sonuç | Koşul veya inceleme |
| --- | --- | --- |
| #9/#12 | WARN | `100vh`, `100vw`, `h-screen`, `w-screen` → `100svh`, `100dvh`, `w-full` |
| #12 | Elle | iOS Safari ve Android Chrome’u gerçek cihazlarda deneyin |
| #13a · #13b | FAIL | H1 yok veya birden fazla, `<main>` bölgesi (landmark) eksik, düğme ya da bağlantı etiketsiz veya gerekli alt özniteliği yok |
| #13c | WARN | `prefers-reduced-motion` aktifken `Tab` tuşu odağı `<body>` üzerinde bırakıyor |

<a id="content"></a>
### 5. İçerik bütünlüğü, teknik SEO ve başvuru stratejisi

| ID | Sonuç | Koşul veya inceleme |
| --- | --- | --- |
| #14 | FAIL | Geçici metin veya boş, `#` ya da `javascript:void` bağlantıları |
| #15 | FAIL | Kısa başlık (< 3 karakter) veya eksik açıklama, canonical, OG görseli ya da simge |
| #16 | Elle | Kapak şartlarını inceleyin ve oylama sırasında yeni sürüm yayımlamayın |

<a id="systems"></a>
### 6. İleri WebGL ve Developer Award sistem mühendisliği

| ID | Sonuç | Koşul veya inceleme |
| --- | --- | --- |
| #17a | FAIL | DPR 3 iken canvas çizim tamponu (drawing buffer) genişliği / CSS genişliği > 2,15 |
| #17b | FAIL | WebGL context kaybından sonra DOM okunamıyor. `WEBGL_lose_context` uzantısı yoksa test simülasyonsuz geçebilir |
| #18 | FAIL | CLS > 0.05 |
| #19 | Elle | Sayfa geçişinden sonra GPU kaynaklarının ve dinleyicilerin bırakıldığını doğrulayın |
| #20 | Elle | Hover koşullarını, görünür odağı ve azaltılmış hareketi sınayın |
| #21 | WARN | Production HTML yanıtında br, gzip veya zstd sıkıştırması yok |
| #22 | Elle | WebGL’nin toparlandığını ve yedek içeriğin okunabildiğini doğrulayın |

<a id="ranks"></a>
## Başvuru öncesi hazırlık kademeleri

Aynı sürümün statik ve canlı [raporlarındaki](../../src/types.ts) `failures` ve `warnings` sayılarını ayrı ayrı toplayın. Uyan en yüksek kademeyi seçin. Bunlar ekip için önerilerdir, CLI veya resmî jüri kademe atamaz.

![D → B → A → S · 4× CPU ≥ 55 FPS · Peak rAF ≤ 2 · CLS ≤ 0.05](../assets/ranks.svg)

| Kademe | FAIL | WARN | Exit Code | Ek koşullar |
| --- | ---: | ---: | ---: | --- |
| **RANK D · Draft Build** | ≥ 1 | — | 1 | — |
| **RANK B · Nominee Ready** | 0 | ≥ 1 | 0 | — |
| **RANK A · SOTD Contender** | 0 | 0 | 0 | Altı sütun da incelendi ve temiz |
| **RANK S · Developer Award Tier** | 0 | 0 | 0 | A + 4x-CPU ≥ 55 FPS, Peak rAF ≤ 2, CLS ≤ 0.05 |

`telemetry.throttledFps` CPU dört kat yavaşlatıldığında kaydırma sırasında ölçülen kare hızını gösterir. `telemetry.concurrentRafPeak` ise 16 ms’lik bir aralıkta zamanlanan en yüksek `requestAnimationFrame` callback sayısıdır. CLS değeri `#18` bulgusunun mesajında yer alır.

İki işlem de 0 ile sonlandığında bu statik rozeti README dosyanıza kopyalayın. Her sürümde yeniden doğrulayın.

~~~markdown
[![Awwwards QA: Jury Ready](https://img.shields.io/badge/Awwwards%20QA-Jury%20Ready-0a0a0a?style=flat-square)](https://github.com/aydinogluomer-sys/awwwards-qa)
~~~

[![Awwwards QA · Rank D](https://img.shields.io/badge/Awwwards%20QA-Rank%20D-ff7868?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank B](https://img.shields.io/badge/Awwwards%20QA-Rank%20B-c3cbd4?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank A](https://img.shields.io/badge/Awwwards%20QA-Rank%20A-ffc063?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks) [![Awwwards QA · Rank S](https://img.shields.io/badge/Awwwards%20QA-Rank%20S-c9f31d?style=flat-square&labelColor=0a0a0a)](https://github.com/aydinogluomer-sys/awwwards-qa#ranks)

<details>
<summary>Kademe rozetini kopyala</summary>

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

Site deposunda `PREVIEW_URL` değişkenini yayımlanan sürümün adresine ayarlayın ve elle başlatılan iş akışını `.github/workflows/qa.yml` olarak kaydedin. Exit 0 uyarılara izin verir. Exit 1 başarısız kontrol veya çalışmayı durduran hata üzerine işi keser.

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
## Sorun giderme

- **Chromium eksik mi?** `awwwards-qa` kök dizininde `npx playwright install chromium` çalıştırın.
- **Tarama beklenmedik şekilde temiz mi?** Hedef yolu doğrulayın. Olmayan dizin de sıfır hata döndürebilir.
- **JSON olmadan Exit 1 mi?** stderr çıktısını, önizlemeye erişimi ve URL protokolünü kontrol edin.

<a id="contribute"></a>
## Katkı ve lisans

Bu kontrolleri çalıştırın. Pull request açıklamasına yeniden üretme adımlarını ve bulgu kimliklerini ekleyin.

~~~bash
npm run typecheck
npm run build
npm run scan
~~~

[MIT](../../LICENSE) · Ömer Aydınoğlu
