import { execFileSync } from "node:child_process";
import {
  chmodSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync
} from "node:fs";
import { dirname, join } from "node:path";

const isWindows = process.platform === "win32";
const EVERYONE = "*S-1-1-0";

/** Writes files given as { "relative/path": "content" }; a path ending in "/" creates a directory. */
export function writeTree(root, tree) {
  mkdirSync(root, { recursive: true });
  for (const [path, content] of Object.entries(tree)) {
    const full = join(root, path);
    mkdirSync(path.endsWith("/") ? full : dirname(full), { recursive: true });
    if (!path.endsWith("/")) writeFileSync(full, content);
  }
  return root;
}

/** Links to a directory. Windows uses a junction, which needs no special privilege. */
export function linkDirectory(target, link) {
  symlinkSync(target, link, isWindows ? "junction" : "dir");
}

/** Links to a file, or returns the reason this platform cannot. */
export function tryLinkFile(target, link) {
  try {
    symlinkSync(target, link, "file");
    return undefined;
  } catch (error) {
    if (error.code !== "EPERM") throw error;
    return "creating file symlinks needs Developer Mode or elevation on this Windows machine";
  }
}

/** Creates a directory link whose destination no longer exists. */
export function linkMissingDirectory(link) {
  const target = `${link}-removed`;
  mkdirSync(target);
  linkDirectory(target, link);
  rmSync(target, { recursive: true });
}

/**
 * Runs action while path is unreadable and always restores access. Returns a skip reason,
 * without running action, when the current user can still read the path (for example root).
 */
export async function whileUnreadable(path, action) {
  const isDirectory = lstatSync(path).isDirectory();
  if (isWindows) execFileSync("icacls", [path, "/deny", `${EVERYONE}:(RD)`], { stdio: "ignore" });
  else chmodSync(path, 0o000);
  try {
    if (canRead(path, isDirectory)) return "the current user bypasses filesystem permissions";
    await action();
    return undefined;
  } finally {
    if (isWindows) execFileSync("icacls", [path, "/remove:d", EVERYONE], { stdio: "ignore" });
    else chmodSync(path, isDirectory ? 0o755 : 0o644);
  }
}

function canRead(path, isDirectory) {
  try {
    if (isDirectory) readdirSync(path);
    else readFileSync(path);
    return true;
  } catch {
    return false;
  }
}
