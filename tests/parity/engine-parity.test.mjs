import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { after, before, describe, test } from "node:test";
import { createTempDir, fixtures, removeTempDir, writeFixture } from "../fixtures/workspace.mjs";
import { engines, expectedResult, repoRoot, scan } from "./engines.mjs";

const clean = { frameworks: ["vanilla"], failures: [], warnings: [] };

for (const engine of engines) {
  describe(`${engine.name} engine`, { skip: engine.skip, concurrency: availableParallelism() }, () => {
    let tempDir;
    let command;

    before(() => {
      tempDir = createTempDir();
      command = engine.prepare(tempDir);
    });
    after(() => removeTempDir(tempDir));

    for (const fixture of fixtures) {
      test(fixture.name, async () => {
        assert.deepEqual(await scan(command, writeFixture(tempDir, fixture)), expectedResult(fixture));
      });
    }

    test("this repository scans clean", async () => {
      assert.deepEqual(await scan(command, repoRoot), expectedResult(clean));
    });
  });
}
