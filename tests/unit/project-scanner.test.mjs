import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { runStaticProjectScan } from "../../dist/static/project-scanner.js";
import { createTempDir, fixtures, removeTempDir, writeFixture } from "../fixtures/workspace.mjs";

let tempDir;
before(() => {
  tempDir = createTempDir();
});
after(() => removeTempDir(tempDir));

// Not a shared fixture: the native engines do not match subpath imports yet (see PROGRESS.md).
test("runStaticProjectScan: gsap subpath import is GSAP", () => {
  const files = { "a.ts": "import { ScrollTrigger } from 'gsap/ScrollTrigger';\n" };
  const report = runStaticProjectScan(writeFixture(tempDir, { files }));
  assert.deepEqual(report.failures.map((f) => f.id), ["#4a"]);
});

for (const fixture of fixtures) {
  test(`runStaticProjectScan: ${fixture.name}`, () => {
    const report = runStaticProjectScan(writeFixture(tempDir, fixture));
    assert.deepEqual(report.detectedFrameworks, fixture.frameworks);
    assert.deepEqual(report.failures.map((f) => f.id).sort(), [...fixture.failures].sort());
    assert.deepEqual(report.warnings.map((w) => w.id).sort(), [...fixture.warnings].sort());
  });
}
