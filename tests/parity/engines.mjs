import { execFile, spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const exe = process.platform === "win32" ? ".exe" : "";

function isInstalled(command, versionArg) {
  return spawnSync(command, [versionArg], { stdio: "ignore" }).status === 0;
}

function build(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} build failed: ${result.error?.message ?? result.stderr}`);
  }
}

/**
 * Each engine compiles at most once per test file. Only a missing toolchain is skipped;
 * an installed toolchain that cannot build is a test failure.
 */
export const engines = [
  {
    name: "Node.js",
    skip: false,
    prepare: () => [process.execPath, join(repoRoot, "dist", "cli.js")]
  },
  {
    name: "Bun",
    skip: !isInstalled("bun", "--version") && "bun is not installed",
    prepare: () => ["bun", join(repoRoot, "src", "cli.ts")]
  },
  {
    name: "Go",
    skip: !isInstalled("go", "version") && "go is not installed",
    prepare: (tempDir) => {
      const binary = join(tempDir, `go-scan${exe}`);
      build("go", ["build", "-o", binary, "."], join(repoRoot, "cmd", "fast-scan"));
      return [binary];
    }
  },
  {
    name: "Rust",
    skip: !isInstalled("cargo", "--version") && "cargo is not installed",
    prepare: () => {
      const crate = join(repoRoot, "crates", "fast-scan");
      const targetDir = join(crate, "target");
      build("cargo", ["build", "--quiet", "--target-dir", targetDir], crate);
      return [join(targetDir, "debug", `awwwards-fast-scan${exe}`)];
    }
  }
];

/** Runs the scanner with raw arguments and resolves with its output and process exit code. */
export function run([command, ...prefix], args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(command, [...prefix, ...args], options, (error, stdout, stderr) => {
      // A numeric code is the scanner's own exit status; anything else means it did not run.
      if (error && typeof error.code !== "number") return reject(error);
      resolve({ stdout, stderr, exitCode: child.exitCode });
    });
  });
}

/** Runs a static scan and keeps only the fields every engine must agree on. */
export async function scan(command, target) {
  const { stdout, exitCode } = await run(command, ["scan", target, "--json"]);
  return normalize(JSON.parse(stdout), exitCode);
}

function normalize(report, processExitCode) {
  const findings = (items) => items.map(({ id, status }) => `${id}:${status}`).sort();
  return {
    detectedFrameworks: report.detectedFrameworks,
    failures: findings(report.failures),
    warnings: findings(report.warnings),
    exitCode: report.exitCode,
    processExitCode
  };
}

export function expectedResult({ frameworks, failures, warnings }) {
  const exitCode = failures.length > 0 ? 1 : 0;
  return {
    detectedFrameworks: frameworks,
    failures: failures.map((id) => `${id}:fail`).sort(),
    warnings: warnings.map((id) => `${id}:warn`).sort(),
    exitCode,
    processExitCode: exitCode
  };
}
