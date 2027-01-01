import { chromium } from "playwright";
import { RAF_AND_CLS_INIT_SCRIPT } from "../probes/browser-probes.js";
import type { AuditFinding, AuditReport } from "../types.js";
import { runCdpTelemetryChecks } from "./cdp-telemetry.js";

const VIEWPORTS = [
  { label: "Mobile (390x844)", width: 390, height: 844 },
  { label: "Laptop (1440x900)", width: 1440, height: 900 },
  { label: "Desktop (1920x1080)", width: 1920, height: 1080 },
  { label: "Ultrawide / 4K (2560x1440)", width: 2560, height: 1440 }
] as const;

const ANALYTICS_PATTERNS = [
  "google-analytics.com",
  "googletagmanager.com",
  "hotjar.com",
  "sentry.io",
  "clarity.ms",
  "connect.facebook.net"
];

export async function runLiveBrowserAudit(targetUrl: string, prod: boolean): Promise<AuditReport> {
  const started = Date.now();
  const passed: AuditFinding[] = [];
  const warnings: AuditFinding[] = [];
  const failures: AuditFinding[] = [];

  const pushFinding = (f: AuditFinding): void => {
    if (f.status === "pass") passed.push(f);
    else if (f.status === "warn") warnings.push(f);
    else failures.push(f);
  };

  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 3
    });
    await context.addInitScript(RAF_AND_CLS_INIT_SCRIPT);

    const page = await context.newPage();
    const consoleLogs: string[] = [];
    const badResponses: string[] = [];
    const bloatedAssets: string[] = [];
    const scriptUrls: string[] = [];
    let mainDocHeaders: Record<string, string> = {};

    page.on("console", (msg) => {
      const t = msg.type();
      if (t === "log" || t === "warning" || t === "error" || t === "debug") {
        consoleLogs.push(`[console.${t}] ${msg.text()}`);
      }
    });
    page.on("pageerror", (err) => {
      consoleLogs.push(`[pageerror] ${err.message}`);
    });

    page.on("response", async (res) => {
      const url = res.url();
      const status = res.status();
      if (status >= 400 && !url.includes("favicon")) {
        badResponses.push(`${status} ${url}`);
      }
      if (url.endsWith(".js") || url.includes(".js?")) {
        scriptUrls.push(url);
      }
      const lenHeader = res.headers()["content-length"];
      if (lenHeader) {
        const bytes = Number(lenHeader);
        if (!Number.isNaN(bytes) && bytes > 2.5 * 1024 * 1024) {
          bloatedAssets.push(`${(bytes / 1048576).toFixed(2)} MB -> ${url}`);
        }
      }
    });

    const navStart = Date.now();
    const mainRes = await page.goto(targetUrl, { waitUntil: "networkidle", timeout: 35000 });
    const idleMs = Date.now() - navStart;
    if (mainRes) {
      mainDocHeaders = mainRes.headers();
    }

    if (consoleLogs.length === 0) {
      pushFinding({ id: "#1", status: "pass", message: "Zero client console outputs or uncaught errors." });
    } else {
      pushFinding({
        id: "#1",
        status: "fail",
        message: `${consoleLogs.length} console output(s) detected.`,
        details: consoleLogs.slice(0, 6)
      });
    }

    if (badResponses.length === 0) {
      pushFinding({ id: "#2", status: "pass", message: "Zero 404/500 or failed requests in Network tab." });
    } else {
      pushFinding({
        id: "#2",
        status: "fail",
        message: `${badResponses.length} failing network request(s) detected.`,
        details: badResponses.slice(0, 6)
      });
    }

    if (bloatedAssets.length === 0) {
      pushFinding({
        id: "#8",
        status: "pass",
        message: `No single asset exceeding 2.5 MB (NetworkIdle: ${idleMs}ms).`
      });
    } else {
      pushFinding({
        id: "#8",
        status: "fail",
        message: "Uncompressed or oversized asset(s) exceeding 2.5 MB budget.",
        details: bloatedAssets
      });
    }

    if (prod) {
      let exposedMap: string | null = null;
      for (const sUrl of scriptUrls.slice(0, 5)) {
        const clean = sUrl.split("?")[0];
        if (!clean) continue;
        try {
          const mapRes = await context.request.get(`${clean}.map`, { timeout: 5000 });
          if (mapRes.status() === 200 && (mapRes.headers()["content-type"] ?? "").includes("json")) {
            exposedMap = `${clean}.map`;
            break;
          }
        } catch {}
      }
      if (exposedMap) {
        pushFinding({ id: "#3a", status: "fail", message: `Exposed production JS source map: ${exposedMap}` });
      } else {
        pushFinding({ id: "#3a", status: "pass", message: "No exposed production JS source maps (.js.map) detected." });
      }

      const encoding = mainDocHeaders["content-encoding"] ?? "";
      const nosniff = mainDocHeaders["x-content-type-options"] ?? "";
      if (/(br|gzip|zstd)/i.test(encoding)) {
        pushFinding({
          id: "#21",
          status: "pass",
          message: `HTTP compression (${encoding}) active${nosniff ? " with X-Content-Type-Options" : ""}.`
        });
      } else {
        pushFinding({
          id: "#21",
          status: "warn",
          message: "Main document missing Brotli/Gzip content-encoding header."
        });
      }
    }

    const domAudit = await page.evaluate(() => {
      const h1Count = document.querySelectorAll("h1").length;
      const hasMain = Boolean(document.querySelector("main, [role='main']"));

      const unlabeledInteractive = Array.from(document.querySelectorAll("button, a")).filter((el) => {
        const text = (el.textContent ?? "").trim();
        const aria = el.getAttribute("aria-label") ?? el.getAttribute("aria-labelledby") ?? el.getAttribute("title");
        const imgAlt = el.querySelector("img[alt]:not([alt=''])");
        return text.length === 0 && !aria && !imgAlt;
      }).length;

      const missingAlt = Array.from(document.querySelectorAll("img")).filter(
        (img) => !img.hasAttribute("alt") && img.getAttribute("role") !== "presentation"
      ).length;

      const bodyText = document.body?.innerText ?? "";
      const hasPlaceholder = /\b(lorem ipsum|coming soon)\b/i.test(bodyText);
      const deadAnchors = Array.from(document.querySelectorAll("a")).filter((a) => {
        const h = (a.getAttribute("href") ?? "").trim();
        return h === "#" || h === "" || h.toLowerCase().startsWith("javascript:void");
      }).length;

      const titleOk = document.title.trim().length > 2;
      const descOk = Boolean(document.querySelector("meta[name='description'][content]"));
      const ogOk = Boolean(document.querySelector("meta[property='og:image'][content]"));
      const canonicalOk = Boolean(document.querySelector("link[rel='canonical'][href]"));
      const iconOk = Boolean(document.querySelector("link[rel*='icon'][href]"));

      const canvases = Array.from(document.querySelectorAll("canvas"));
      let unclampedCanvas = false;
      for (const c of canvases) {
        const rect = c.getBoundingClientRect();
        if (rect.width > 0 && c.width / rect.width > 2.15) {
          unclampedCanvas = true;
        }
      }

      let selectionRule: "found" | "missing" | "cors" = "missing";
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules)) {
            if (rule.cssText.includes("::selection")) {
              selectionRule = "found";
              break;
            }
          }
        } catch {
          if (selectionRule === "missing") selectionRule = "cors";
        }
      }

      return {
        h1Count,
        hasMain,
        unlabeledInteractive,
        missingAlt,
        hasPlaceholder,
        deadAnchors,
        seoOk: titleOk && descOk && ogOk && canonicalOk && iconOk,
        canvasCount: canvases.length,
        unclampedCanvas,
        selectionRule
      };
    });

    if (domAudit.h1Count === 1 && domAudit.hasMain) {
      pushFinding({ id: "#13a", status: "pass", message: "Single <h1> and semantic <main> landmark verified." });
    } else {
      pushFinding({
        id: "#13a",
        status: "fail",
        message: `Semantic/H1 defect -> H1 count: ${domAudit.h1Count}, <main> landmark: ${domAudit.hasMain}`
      });
    }

    if (domAudit.unlabeledInteractive === 0 && domAudit.missingAlt === 0) {
      pushFinding({ id: "#13b", status: "pass", message: "All buttons, links, and images carry accessible labels/alt attributes." });
    } else {
      pushFinding({
        id: "#13b",
        status: "fail",
        message: `Accessibility gap -> Unlabeled icon buttons/links: ${domAudit.unlabeledInteractive}, missing img alt: ${domAudit.missingAlt}`
      });
    }

    if (!domAudit.hasPlaceholder && domAudit.deadAnchors === 0) {
      pushFinding({ id: "#14", status: "pass", message: "Zero placeholder copy or dead href=\"#\" anchors." });
    } else {
      pushFinding({
        id: "#14",
        status: "fail",
        message: `Placeholder text: ${domAudit.hasPlaceholder}, dead href="#" or empty anchor count: ${domAudit.deadAnchors}`
      });
    }

    if (domAudit.seoOk) {
      pushFinding({ id: "#15", status: "pass", message: "Title, Meta Description, Canonical, OG:Image, and Favicon present." });
    } else {
      pushFinding({ id: "#15", status: "fail", message: "Incomplete SEO/OpenGraph metadata (Title/Description/Canonical/OG:Image/Favicon)." });
    }

    if (domAudit.canvasCount > 0) {
      if (domAudit.unclampedCanvas) {
        pushFinding({ id: "#17a", status: "fail", message: "Canvas DPR exceeds 2x on simulated 3x Retina display; clamp Math.min(devicePixelRatio, 2)." });
      } else {
        pushFinding({ id: "#17a", status: "pass", message: "WebGL/Canvas resolution properly clamped <= 2x under 3x Retina DPR." });
      }
    }

    if (domAudit.selectionRule === "found") {
      pushFinding({ id: "#11a", status: "pass", message: "Custom ::selection CSS styling verified." });
    } else if (domAudit.selectionRule === "cors") {
      pushFinding({ id: "#11a", status: "warn", message: "Custom ::selection CSS rule could not be verified (cross-origin stylesheet)." });
    } else {
      pushFinding({ id: "#11a", status: "warn", message: "No custom ::selection CSS rule detected in same-origin stylesheets." });
    }

    const telemetryOutcome = await runCdpTelemetryChecks(context, page, targetUrl);
    for (const f of telemetryOutcome.findings) pushFinding(f);

    if (telemetryOutcome.clsScore <= 0.05) {
      pushFinding({
        id: "#18",
        status: "pass",
        message: `Cumulative Layout Shift within Developer Award budget (CLS: ${telemetryOutcome.clsScore}).`
      });
    } else {
      pushFinding({
        id: "#18",
        status: "fail",
        message: `High Cumulative Layout Shift (CLS) detected during scroll: ${telemetryOutcome.clsScore} (limit <= 0.05).`
      });
    }

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(180);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      if (overflow) {
        pushFinding({ id: "#9", status: "fail", message: `Horizontal scrollbar / 100vw overflow detected at ${vp.label}.` });
      } else {
        pushFinding({ id: "#9", status: "pass", message: `Zero horizontal overflow (100vw trap) at ${vp.label}.` });
      }
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.keyboard.press("Tab");
    const hasFocusedEl = await page.evaluate(() => Boolean(document.activeElement && document.activeElement !== document.body));
    if (hasFocusedEl) {
      pushFinding({ id: "#13c", status: "pass", message: "Page interactive under prefers-reduced-motion; keyboard Tab focus active." });
    } else {
      pushFinding({ id: "#13c", status: "warn", message: "Tab keypress did not move focus from document.body." });
    }

    try {
      const origin = new URL(targetUrl).origin;
      const res404 = await context.request.get(`${origin}/awwwards-qa-nonexistent-404-probe`, { timeout: 8000 });
      if (res404.status() === 404) {
        pushFinding({ id: "#11b", status: "pass", message: "Custom 404 route returns proper HTTP 404 status." });
      } else {
        pushFinding({ id: "#11b", status: "warn", message: `Non-existent route returned HTTP ${res404.status()} instead of 404.` });
      }
    } catch {}

    const adblockContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await adblockContext.route("**/*", (route) => {
      const u = route.request().url();
      if (ANALYTICS_PATTERNS.some((p) => u.includes(p))) {
        return route.abort();
      }
      return route.continue();
    });
    const adPage = await adblockContext.newPage();
    await adPage.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
    await adPage.waitForTimeout(1200);
    const adblockAlive = await adPage.evaluate(() => (document.body?.innerText?.trim().length ?? 0) > 20);
    if (adblockAlive) {
      pushFinding({ id: "#3b", status: "pass", message: "Site & preloader mounted cleanly under AdBlock simulation (analytics blocked)." });
    } else {
      pushFinding({ id: "#3b", status: "fail", message: "Site froze or rendered blank when analytics trackers were blocked." });
    }
    await adblockContext.close();
    await context.close();

    const exitCode: 0 | 1 = failures.length > 0 ? 1 : 0;
    return {
      target: targetUrl,
      mode: "runtime",
      prod,
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - started,
      passed,
      warnings,
      failures,
      telemetry: telemetryOutcome.metrics,
      exitCode
    };
  } finally {
    await browser.close();
  }
}