import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Fixture sources live in JSON so that scanning this repository never reads them as code.
export const fixtures = ["framework-detection.json", "source-matching.json"].flatMap((name) =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"))
);

export function createTempDir() {
  return mkdtempSync(join(tmpdir(), "awwwards-qa-test-"));
}

export function removeTempDir(dir) {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

/** Writes one fixture to a new project directory below parent and returns its path. */
export function writeFixture(parent, fixture) {
  const root = mkdtempSync(join(parent, "project-"));
  const packageText = fixture.packageRaw ?? (fixture.package && JSON.stringify(fixture.package, null, 2));
  if (packageText !== undefined) writeFileSync(join(root, "package.json"), packageText);
  for (const [path, content] of Object.entries(fixture.files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}
