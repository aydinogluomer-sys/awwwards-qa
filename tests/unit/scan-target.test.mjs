import assert from "node:assert/strict";
import { test } from "node:test";
import { runStaticProjectScan } from "../../dist/static/project-scanner.js";

test("runStaticProjectScan returns an error report for a path the platform rejects", () => {
  const report = runStaticProjectScan("bad\0path");
  assert.equal(report.status, "error");
  assert.equal(report.error.code, "FILESYSTEM_ERROR");
  assert.equal(report.exitCode, 2);
  assert.deepEqual([report.passed, report.warnings, report.failures], [[], [], []]);
});
