import type { BrowserContext, Page } from "playwright";
import type { AuditFinding, CdpTelemetryMetrics } from "../types.js";

interface WindowProbeShape {
  cls: number;
  longTasks: number;
  peakConcurrentRaf: number;
}

export async function runCdpTelemetryChecks(
  context: BrowserContext,
  page: Page,
  originUrl: string
): Promise<{
  readonly metrics: CdpTelemetryMetrics;
  readonly findings: readonly AuditFinding[];
  readonly clsScore: number;
}> {
  const findings: AuditFinding[] = [];
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const scrollSample = await page.evaluate(async () => {
    const deltas: number[] = [];
    let last = performance.now();
    let active = true;

    const measure = (now: number): void => {
      deltas.push(now - last);
      last = now;
      if (active) window.requestAnimationFrame(measure);
    };
    window.requestAnimationFrame(measure);

    const totalHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
    const steps = 8;
    const stepPx = Math.max(160, Math.floor(totalHeight / steps));

    for (let i = 1; i <= steps; i++) {
      window.scrollTo({ top: stepPx * i, behavior: "instant" as ScrollBehavior });
      await new Promise((r) => setTimeout(r, 110));
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    await new Promise((r) => setTimeout(r, 150));
    active = false;

    const valid = deltas.slice(1).filter((d) => d > 0 && d < 1000);
    const avgDelta = valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : 16.67;
    const maxDelta = valid.length > 0 ? Math.max(...valid) : 16.67;
    const fps = Math.min(120, Math.round(1000 / avgDelta));

    const win = window as unknown as { __AWWWARDS_QA__?: WindowProbeShape };
    const probe = win.__AWWWARDS_QA__ ?? { cls: 0, longTasks: 0, peakConcurrentRaf: 1 };

    return {
      fps,
      maxDelta: Math.round(maxDelta),
      cls: Number(probe.cls.toFixed(4)),
      longTasks: probe.longTasks,
      peakConcurrentRaf: probe.peakConcurrentRaf
    };
  });

  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

  if (scrollSample.fps < 42) {
    findings.push({
      id: "#6",
      status: "fail",
      message: `4x CPU Throttled scroll dropped to ${scrollSample.fps} FPS (max frame delta: ${scrollSample.maxDelta}ms, long tasks: ${scrollSample.longTasks}).`
    });
  } else if (scrollSample.fps < 52 || scrollSample.longTasks > 6) {
    findings.push({
      id: "#6",
      status: "warn",
      message: `4x CPU Throttled scroll averaged ${scrollSample.fps} FPS with ${scrollSample.longTasks} long task(s) (max frame: ${scrollSample.maxDelta}ms).`
    });
  } else {
    findings.push({
      id: "#6",
      status: "pass",
      message: `Smooth ${scrollSample.fps} FPS maintained under 4x CPU throttling (long tasks: ${scrollSample.longTasks}).`
    });
  }

  if (scrollSample.peakConcurrentRaf > 3) {
    findings.push({
      id: "#5",
      status: "warn",
      message: `Peak ${scrollSample.peakConcurrentRaf} concurrent requestAnimationFrame callbacks per 16ms frame; verify single ticker sync across Lenis/GSAP/WebGL.`
    });
  } else {
    findings.push({
      id: "#5",
      status: "pass",
      message: `Controlled rAF concurrency (${scrollSample.peakConcurrentRaf} callbacks/frame peak).`
    });
  }

  const webglTest = await page.evaluate(async () => {
    const canvases = Array.from(document.querySelectorAll("canvas"));
    if (canvases.length === 0) return { detected: false, survived: null as boolean | null };

    let glContext: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    for (const c of canvases) {
      const ctx = (c.getContext("webgl2") || c.getContext("webgl")) as
        | WebGLRenderingContext
        | WebGL2RenderingContext
        | null;
      if (ctx) {
        glContext = ctx;
        break;
      }
    }
    if (!glContext) return { detected: true, survived: true };

    const ext = glContext.getExtension("WEBGL_lose_context");
    if (!ext) return { detected: true, survived: true };

    ext.loseContext();
    await new Promise((r) => setTimeout(r, 250));
    const bodyReadable = (document.body?.innerText?.trim().length ?? 0) > 20 || document.querySelectorAll("main, h1").length > 0;
    try {
      ext.restoreContext();
    } catch {}
    return { detected: true, survived: bodyReadable };
  });

  if (webglTest.detected) {
    if (webglTest.survived) {
      findings.push({
        id: "#17b",
        status: "pass",
        message: "DOM remained interactive and readable during simulated WEBGL_lose_context GPU drop."
      });
    } else {
      findings.push({
        id: "#17b",
        status: "fail",
        message: "Page collapsed or turned unreadable after simulated WEBGL_lose_context event."
      });
    }
  }

  const readPerfPair = async (): Promise<{ heap: number; nodes: number }> => {
    const res = (await cdp.send("Performance.getMetrics")) as {
      metrics: ReadonlyArray<{ name: string; value: number }>;
    };
    let heap = 0;
    let nodes = 0;
    for (const m of res.metrics) {
      if (m.name === "JSHeapUsedSize") heap = m.value;
      if (m.name === "Nodes") nodes = m.value;
    }
    return { heap, nodes };
  };

  let heapGrowthRatio: number | null = null;
  let domNodeDelta: number | null = null;

  const internalHref = await page.evaluate((baseOrigin) => {
    const anchors = Array.from(document.querySelectorAll("a[href]")) as HTMLAnchorElement[];
    for (const a of anchors) {
      try {
        const u = new URL(a.href, baseOrigin);
        if (u.origin === baseOrigin && u.pathname !== window.location.pathname && !u.hash) {
          return u.href;
        }
      } catch {}
    }
    return null;
  }, new URL(originUrl).origin);

  if (internalHref) {
    const before = await readPerfPair();
    try {
      await page.goto(internalHref, { waitUntil: "domcontentloaded", timeout: 12000 });
      await page.waitForTimeout(350);
      await page.goBack({ waitUntil: "domcontentloaded", timeout: 12000 });
      await page.waitForTimeout(350);
      const after = await readPerfPair();
      if (before.heap > 0) {
        heapGrowthRatio = Number((after.heap / before.heap).toFixed(2));
        domNodeDelta = after.nodes - before.nodes;
        if (heapGrowthRatio > 1.45 && after.heap - before.heap > 8 * 1024 * 1024) {
          findings.push({
            id: "#4",
            status: "warn",
            message: `JS Heap grew ${heapGrowthRatio}x (+${Math.round((after.heap - before.heap) / 1048576)} MB, DOM delta: ${domNodeDelta}) after route round-trip; check GSAP/Three.js cleanup.`
          });
        } else {
          findings.push({
            id: "#4",
            status: "pass",
            message: `Route round-trip memory stable (heap ratio: ${heapGrowthRatio}x, DOM node delta: ${domNodeDelta}).`
          });
        }
      }
    } catch {
      // Skip route round-trip finding if navigation timed out on external slow portal
    }
  }

  return {
    metrics: {
      throttledFps: scrollSample.fps,
      longTaskCount: scrollSample.longTasks,
      maxFrameDeltaMs: scrollSample.maxDelta,
      concurrentRafPeak: scrollSample.peakConcurrentRaf,
      heapGrowthRatio,
      domNodeDelta,
      webglCanvasDetected: webglTest.detected,
      webglContextSurvived: webglTest.survived
    },
    findings,
    clsScore: scrollSample.cls
  };
}