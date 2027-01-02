import { lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import type { ScanError, ScanErrorCode } from "../types.js";

/*
 * Scan contract shared with the Go and Rust engines:
 * - Eligible files are regular files with a code or style extension, plus a parseable package.json in the root.
 * - Ignored directories are skipped by name below the target. The target itself is always scanned.
 * - The target may be a symbolic link. Links below it are reported but never followed, which keeps
 *   the scan inside the target and makes cycles impossible.
 * - An unreadable directory or eligible file makes the whole scan incomplete.
 */

const IGNORED_DIRS = new Set([
  "node_modules", ".git", ".next", ".astro", ".svelte-kit",
  "dist", "build", "out", "coverage", ".awwwards-qa"
]);

export const CODE_EXTENSIONS: ReadonlySet<string> = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".astro", ".svelte", ".vue"]);
export const STYLE_EXTENSIONS: ReadonlySet<string> = new Set([".css", ".scss", ".astro", ".svelte", ".tsx", ".jsx"]);

const DETAIL_LIMIT = 8;

/** Ends a scan that cannot produce a trustworthy verdict. */
export class ScanTargetError extends Error {
  constructor(readonly code: ScanErrorCode, message: string, readonly details?: readonly string[]) {
    super(message);
  }

  toScanError(): ScanError {
    return { code: this.code, message: this.message, ...(this.details ? { details: this.details } : {}) };
  }
}

export interface SourceFile {
  readonly path: string;
  readonly rel: string;
  readonly ext: string;
}

export function limitDetails(paths: readonly string[]): string[] {
  return [...paths].sort().slice(0, DETAIL_LIMIT);
}

function errorCode(err: unknown): string {
  return (err as NodeJS.ErrnoException | undefined)?.code ?? "";
}

const isMissing = (err: unknown): boolean => ["ENOENT", "ENOTDIR"].includes(errorCode(err));
const isDenied = (err: unknown): boolean => ["EACCES", "EPERM"].includes(errorCode(err));

/** Maps a failure on the target itself. Failures below the target are SCAN_INCOMPLETE instead. */
function targetError(err: unknown): ScanTargetError {
  if (isMissing(err)) {
    return new ScanTargetError("TARGET_NOT_FOUND", "Target directory does not exist or is a broken symbolic link. Check the path and try again.");
  }
  if (isDenied(err)) {
    return new ScanTargetError("TARGET_UNREADABLE", "Target directory cannot be read. Grant read permission and try again.");
  }
  const reason = err instanceof Error ? err.message : String(err);
  return new ScanTargetError("FILESYSTEM_ERROR", `Target directory could not be accessed: ${reason}`);
}

function listTarget(root: string): string[] {
  let isDirectory: boolean;
  let entries: string[] = [];
  try {
    isDirectory = statSync(root).isDirectory();
    if (isDirectory) entries = readdirSync(root);
  } catch (err) {
    throw targetError(err);
  }
  if (!isDirectory) {
    throw new ScanTargetError("TARGET_NOT_DIRECTORY", "Target is not a directory. Pass the project directory instead of a file.");
  }
  if (entries.length === 0) {
    throw new ScanTargetError("TARGET_EMPTY", "Target directory is empty. Pass a directory that contains a web project.");
  }
  return entries;
}

/** Lists and reads the eligible files of one target and remembers every path it could not read. */
export class ScanTarget {
  readonly files: SourceFile[] = [];
  readonly skippedLinks: string[] = [];
  private readonly unreadable: string[] = [];

  /** Throws a ScanTargetError when root is not a readable, non-empty directory. */
  constructor(private readonly root: string) {
    this.walk(root, listTarget(root));
  }

  read(path: string): string | undefined {
    return this.attempt(path, () => readFileSync(path, "utf8"));
  }

  /** Root package.json text, or undefined when there is no readable regular file with that name. */
  readPackageJson(): string | undefined {
    const path = join(this.root, "package.json");
    try {
      if (!lstatSync(path).isFile()) return undefined;
    } catch {
      return undefined; // Missing, or already recorded as unreadable by the walk.
    }
    return this.read(path);
  }

  /** Call after reading: throws when any directory or eligible file was unreadable. */
  assertComplete(): void {
    if (this.unreadable.length === 0) return;
    throw new ScanTargetError(
      "SCAN_INCOMPLETE",
      `${this.unreadable.length} path(s) in the target could not be read, so no verdict was produced. Check permissions and file locks, then try again.`,
      limitDetails(this.unreadable)
    );
  }

  private relativePath(path: string): string {
    return relative(this.root, path).replace(/\\/g, "/");
  }

  private attempt<T>(path: string, read: () => T): T | undefined {
    try {
      return read();
    } catch {
      this.unreadable.push(this.relativePath(path));
      return undefined;
    }
  }

  private walk(dir: string, entries: readonly string[]): void {
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry)) continue;
      const path = join(dir, entry);
      const stats = this.attempt(path, () => lstatSync(path));
      if (!stats) continue;
      if (stats.isSymbolicLink()) {
        this.skippedLinks.push(this.relativePath(path));
      } else if (stats.isDirectory()) {
        this.walk(path, this.attempt(path, () => readdirSync(path)) ?? []);
      } else if (stats.isFile()) {
        const ext = extname(entry).toLowerCase();
        if (CODE_EXTENSIONS.has(ext) || STYLE_EXTENSIONS.has(ext)) {
          this.files.push({ path, rel: this.relativePath(path), ext });
        }
      }
    }
  }
}
