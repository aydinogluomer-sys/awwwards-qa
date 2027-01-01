#!/usr/bin/env node
import type { AuditReport, CliOptions } from "./types.js";
import { runLiveBrowserAudit } from "./runtime/dom-network.js";
import { runStaticProjectScan } from "./static/project-scanner.js";

function parseArgs(argv: readonly string[]): CliOptions {
  const args = argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    return { command: "help", target: "", prod: false, json: false };
  }

  const json = args.includes("--json");
  const prodFlag = args.includes("--prod");
  const positional = args.filter((a) => !a.startsWith("-"));

  if (positional[0] === "scan") {
    return {
      command: "scan",
      target: positional[1] ?? ".",
      prod: false,
      json
    };
  }

  let rawUrl = positional[0] ?? "http://localhost:4321";
  if (!/^https?:\/\//i.test(rawUrl)) {
    rawUrl = `https://${rawUrl}`;
  }
  const prod = prodFlag || rawUrl.startsWith("https://");
  return { command: "audit", target: rawUrl, prod, json };
}

function printHumanReport(report: AuditReport): void {
  const title = report.mode === "static" ? "Static Architecture Scan" : "Live Chromium + CDP Audit";
  console.log(`\n🔍 Awwwards SOTD & Dev Award QA [${title}]: ${report.target}`);
  if (report.detectedFrameworks) {
    console.log(`   Stack detected: ${report.detectedFrameworks.join(", ")}`);
  }
  if (report.telemetry) {
    const t = report.telemetry;
    console.log(
      `   CDP Telemetry -> 4x-CPU FPS: ${t.throttledFps} | Peak rAF/frame: ${t.concurrentRafPeak} | LongTasks: ${t.longTaskCount}${
        t.heapGrowthRatio !== null ? ` | Heap Roundtrip: ${t.heapGrowthRatio}x` : ""
      }`
    );
  }
  console.log("=".repeat(64));

  console.log(`✅ PASSED (${report.passed.length})`);
  for (const p of report.passed) {
    console.log(`   [${p.id.padEnd(4)}] ${p.message}`);
  }

  if (report.warnings.length > 0) {
    console.log(`\n⚠️  WARNINGS / MANUAL VERIFICATION (${report.warnings.length})`);
    for (const w of report.warnings) {
      console.log(`   [${w.id.padEnd(4)}] ${w.message}`);
      for (const d of w.details ?? []) console.log(`          ${d}`);
    }
  }

  if (report.failures.length > 0) {
    console.log(`\n❌ FAILED — MUST FIX BEFORE SUBMISSION (${report.failures.length})`);
    for (const f of report.failures) {
      console.log(`   [${f.id.padEnd(4)}] ${f.message}`);
      for (const d of f.details ?? []) console.log(`          ${d}`);
    }
  }

  console.log("=".repeat(64));
  console.log(`Completed in ${report.durationMs}ms | Exit Code: ${report.exitCode}\n`);
}

function printHelp(): void {
  console.log(`
awwwards-qa v2.0.0 — Strict TypeScript + CDP Audit Engine (Node.js & Bun)

Usage:
  awwwards-qa <url> [--prod] [--json]   Run live Playwright + CDP telemetry audit
  awwwards-qa scan [dir] [--json]       Scan Astro/Svelte/Next/Tailwind source tree
  awwwards-qa --help                    Show this help screen
`);
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv);
  if (opts.command === "help") {
    printHelp();
    process.exit(0);
  }

  const report =
    opts.command === "scan"
      ? runStaticProjectScan(opts.target)
      : await runLiveBrowserAudit(opts.target, opts.prod);

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHumanReport(report);
  }

  process.exit(report.exitCode);
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Fatal audit error: ${msg}`);
  process.exit(1);
});