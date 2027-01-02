import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import type { AuditFinding, AuditReport } from "../types.js";

const IGNORED_DIRS = new Set([
  "node_modules", ".git", ".next", ".astro", ".svelte-kit",
  "dist", "build", "out", "coverage", ".awwwards-qa"
]);

const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".astro", ".svelte", ".vue"]);
const STYLE_EXTENSIONS = new Set([".css", ".scss", ".astro", ".svelte", ".tsx", ".jsx"]);

function walkFiles(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir)) {
    if (IGNORED_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, acc);
    else if (st.isFile()) acc.push(full);
  }
  return acc;
}

/** Report label and the npm packages that imply it, in report order. */
const FRAMEWORK_PACKAGES: ReadonlyArray<readonly [label: string, packages: readonly string[]]> = [
  ["astro", ["astro"]],
  ["svelte", ["svelte"]],
  ["nextjs", ["next"]],
  ["tailwindcss", ["tailwindcss"]],
  ["gsap", ["gsap"]],
  ["lenis", ["lenis", "@studio-freight/lenis"]],
  ["threejs", ["three", "@react-three/fiber"]]
];

function dependencyNames(value: unknown): string[] {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? Object.keys(value) : [];
}

function detectFrameworks(rootDir: string): string[] {
  const pkgPath = join(rootDir, "package.json");
  if (!existsSync(pkgPath)) return ["vanilla"];
  try {
    const raw = JSON.parse(readFileSync(pkgPath, "utf8").replace(/^\uFEFF/, "")) as {
      dependencies?: unknown;
      devDependencies?: unknown;
    };
    const declared = new Set([...dependencyNames(raw.dependencies), ...dependencyNames(raw.devDependencies)]);
    const found = FRAMEWORK_PACKAGES
      .filter(([, packages]) => packages.some((name) => declared.has(name)))
      .map(([label]) => label);
    return found.length > 0 ? found : ["vanilla"];
  } catch {
    return ["vanilla"];
  }
}

export function runStaticProjectScan(targetDir: string): AuditReport {
  const started = Date.now();
  const root = resolve(targetDir);
  const frameworks = detectFrameworks(root);
  const files = walkFiles(root);

  const passed: AuditFinding[] = [];
  const warnings: AuditFinding[] = [];
  const failures: AuditFinding[] = [];

  const consoleHits: string[] = [];
  const vhHits: string[] = [];
  const sourcemapLeaks: string[] = [];
  let usesGsap = frameworks.includes("gsap");
  let hasGsapCleanup = false;
  let usesThree = frameworks.includes("threejs");
  let hasThreeDispose = false;
  let usesLenis = frameworks.includes("lenis");
  let syncsLenisWithGsap = false;

  for (const file of files) {
    const rel = relative(root, file).replace(/\\/g, "/");
    const ext = extname(file).toLowerCase();
    if (!CODE_EXTENSIONS.has(ext) && !STYLE_EXTENSIONS.has(ext)) continue;

    const content = readFileSync(file, "utf8");

    if (/^(astro|next|vite|svelte)\.config\./i.test(rel)) {
      if (/sourcemap\s*:\s*true/i.test(content) || /productionBrowserSourceMaps\s*:\s*true/i.test(content)) {
        sourcemapLeaks.push(rel);
      }
    }

    if (CODE_EXTENSIONS.has(ext) && !rel.includes("server") && !rel.includes("cli.")) {
      if (/\bconsole\.(log|debug|warn)\s*\(/.test(content)) consoleHits.push(rel);
      if (/from\s+['"]gsap/.test(content)) usesGsap = true;
      if (/gsap\.context\s*\(|useGSAP\s*\(|\.revert\s*\(|ScrollTrigger\.getAll\(\)/.test(content)) hasGsapCleanup = true;
      if (/from\s+['"]three['"]/.test(content)) usesThree = true;
      if (/\.dispose\s*\(/.test(content)) hasThreeDispose = true;
      if (/from\s+['"](@studio-freight\/)?lenis/.test(content)) usesLenis = true;
      if (/gsap\.ticker\.add/.test(content)) syncsLenisWithGsap = true;
    }

    if (STYLE_EXTENSIONS.has(ext)) {
      if (/\b(100vh|100vw|h-screen|w-screen)\b/.test(content)) vhHits.push(rel);
    }
  }

  if (sourcemapLeaks.length > 0) {
    failures.push({ id: "#3", status: "fail", message: "Production source maps enabled in build config.", details: sourcemapLeaks.slice(0, 6) });
  } else {
    passed.push({ id: "#3", status: "pass", message: "No explicit production sourcemap leaks in framework configs." });
  }

  if (consoleHits.length > 0) {
    failures.push({ id: "#1", status: "fail", message: `Client-side console statements found in ${consoleHits.length} file(s).`, details: consoleHits.slice(0, 8) });
  } else {
    passed.push({ id: "#1", status: "pass", message: "Zero client-side console.log/warn/debug statements in source tree." });
  }

  if (vhHits.length > 0) {
    warnings.push({ id: "#9/#12", status: "warn", message: `Detected 100vh/100vw or h-screen/w-screen traps in ${vhHits.length} file(s); prefer 100svh/100dvh and w-full.`, details: vhHits.slice(0, 8) });
  } else {
    passed.push({ id: "#9/#12", status: "pass", message: "No 100vh/100vw or Tailwind w-screen/h-screen traps found." });
  }

  if (usesGsap && !hasGsapCleanup) {
    failures.push({ id: "#4a", status: "fail", message: "GSAP usage detected without gsap.context() / useGSAP() / revert() cleanup." });
  } else if (usesGsap) {
    passed.push({ id: "#4a", status: "pass", message: "GSAP cleanup lifecycle (context/useGSAP/revert) present." });
  }

  if (usesThree && !hasThreeDispose) {
    failures.push({ id: "#4b", status: "fail", message: "Three.js detected without explicit .dispose() calls." });
  } else if (usesThree) {
    passed.push({ id: "#4b", status: "pass", message: "Three.js .dispose() resource cleanup calls detected." });
  }

  if (usesGsap && usesLenis && !syncsLenisWithGsap) {
    warnings.push({ id: "#5", status: "warn", message: "Both Lenis and GSAP detected without gsap.ticker.add() synchronization." });
  } else if (usesGsap && usesLenis) {
    passed.push({ id: "#5", status: "pass", message: "Lenis + GSAP single ticker synchronization detected." });
  }

  const exitCode: 0 | 1 = failures.length > 0 ? 1 : 0;
  return {
    target: root,
    mode: "static",
    prod: false,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - started,
    passed,
    warnings,
    failures,
    detectedFrameworks: frameworks,
    exitCode
  };
}