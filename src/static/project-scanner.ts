import { resolve } from "node:path";
import type { AuditFinding, AuditReport, ScanNotice, StaticScanErrorReport, StaticScanResult } from "../types.js";
import { CODE_EXTENSIONS, limitDetails, ScanTarget, ScanTargetError, STYLE_EXTENSIONS } from "./scan-target.js";
import { hasConsoleCall, isServerPath } from "./source-text.js";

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

/** Returns the declared package names, or null when the text is not a JSON object. */
function declaredPackages(packageText: string): ReadonlySet<string> | null {
  try {
    const raw: unknown = JSON.parse(packageText.replace(/^\uFEFF/, ""));
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    const { dependencies, devDependencies } = raw as { dependencies?: unknown; devDependencies?: unknown };
    return new Set([...dependencyNames(dependencies), ...dependencyNames(devDependencies)]);
  } catch {
    return null;
  }
}

function detectFrameworks(declared: ReadonlySet<string>): string[] {
  const found = FRAMEWORK_PACKAGES
    .filter(([, packages]) => packages.some((name) => declared.has(name)))
    .map(([label]) => label);
  return found.length > 0 ? found : ["vanilla"];
}

export function runStaticProjectScan(targetDir: string): StaticScanResult {
  const started = Date.now();
  // A blank target usually comes from an unset variable, so it must not mean the current directory.
  const root = targetDir === "" ? "" : resolve(targetDir);
  try {
    return auditProject(root, started);
  } catch (err) {
    const error = err instanceof ScanTargetError
      ? err
      : new ScanTargetError("FILESYSTEM_ERROR", `Scan stopped unexpectedly: ${err instanceof Error ? err.message : String(err)}`);
    return errorReport(root, started, error);
  }
}

function errorReport(target: string, started: number, error: ScanTargetError): StaticScanErrorReport {
  return {
    target,
    mode: "static",
    prod: false,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - started,
    status: "error",
    error: error.toScanError(),
    passed: [],
    warnings: [],
    failures: [],
    exitCode: 2
  };
}

function auditProject(root: string, started: number): AuditReport {
  const target = new ScanTarget(root);
  const packageText = target.readPackageJson();
  const declared = packageText === undefined ? null : declaredPackages(packageText);
  const frameworks = detectFrameworks(declared ?? new Set());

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

  for (const { path, rel, ext } of target.files) {
    const content = target.read(path);
    if (content === undefined) continue;

    if (/^(astro|next|vite|svelte)\.config\./i.test(rel)) {
      if (/sourcemap\s*:\s*true/i.test(content) || /productionBrowserSourceMaps\s*:\s*true/i.test(content)) {
        sourcemapLeaks.push(rel);
      }
    }

    if (CODE_EXTENSIONS.has(ext) && !isServerPath(rel) && !rel.includes("cli.")) {
      if (hasConsoleCall(content, ext)) consoleHits.push(rel);
      if (/from\s+['"]gsap(\/[^'"]*)?['"]/.test(content)) usesGsap = true;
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

  target.assertComplete();
  if (target.files.length === 0 && declared === null) {
    throw new ScanTargetError(
      "NO_SCANNABLE_FILES",
      "Target has no supported source or style files and no valid root package.json. Ignored directories and symbolic links are not scanned. Pass the project root."
    );
  }

  const notices: ScanNotice[] = [];
  if (target.files.length === 0) {
    notices.push({ code: "NO_SOURCE_FILES", message: "No source or style files found. Only package.json dependencies were checked." });
  }
  if (packageText !== undefined && declared === null) {
    notices.push({ code: "INVALID_PACKAGE_JSON", message: "package.json is not a valid JSON object. Declared dependencies were not checked." });
  }
  if (target.skippedLinks.length > 0) {
    notices.push({ code: "SYMLINKS_SKIPPED", message: `${target.skippedLinks.length} symbolic link(s) inside the target were not followed.`, details: limitDetails(target.skippedLinks) });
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
    ...(notices.length > 0 ? { notices } : {}),
    exitCode
  };
}