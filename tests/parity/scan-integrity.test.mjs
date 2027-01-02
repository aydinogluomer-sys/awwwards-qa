import assert from "node:assert/strict";
import { mkdtempSync, realpathSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import {
  linkDirectory, linkMissingDirectory, tryLinkFile, whileUnreadable, writeTree
} from "../fixtures/filesystem.mjs";
import { createTempDir, removeTempDir } from "../fixtures/workspace.mjs";
import { engines, run } from "./engines.mjs";

const CLEAN = "export const add = (a, b) => a + b;\n";
// Split so that scanning this repository does not report this file.
const CONSOLE_CALL = `${"console"}.log(1);\n`;
const GSAP_PACKAGE = JSON.stringify({ dependencies: { gsap: "^3.0.0" } });

/** The Rust engine reports Windows paths with a verbatim prefix (see PROGRESS.md). */
const plainPath = (path) => path.replace(/^\\\\\?\\/, "");
const ids = (findings) => findings.map(({ id }) => id).sort();
const noticeCodes = (report) => (report.notices ?? []).map(({ code }) => code).sort();

for (const engine of engines) {
  describe(`${engine.name} scan integrity`, { skip: engine.skip, concurrency: availableParallelism() }, () => {
    let tempDir;
    let command;

    before(() => {
      tempDir = createTempDir();
      command = engine.prepare(tempDir);
    });
    after(() => removeTempDir(tempDir));

    const workspace = () => mkdtempSync(join(tempDir, "case-"));
    const project = (tree) => writeTree(join(workspace(), "project"), tree);

    async function assertError(target, code, { details, options } = {}) {
      const json = await run(command, ["scan", target, "--json"], options);
      const report = JSON.parse(json.stdout);
      assert.equal(report.status, "error");
      assert.equal(report.error.code, code);
      assert.match(report.error.message, /\S/);
      assert.deepEqual(report.error.details, details);
      assert.equal(report.mode, "static");
      assert.deepEqual([report.passed, report.warnings, report.failures], [[], [], []]);
      assert.equal("detectedFrameworks" in report, false);
      assert.equal(report.exitCode, 2);
      assert.equal(json.exitCode, 2);
      assert.equal(json.stderr, "");

      const human = await run(command, ["scan", target], options);
      assert.equal(human.exitCode, 2);
      assert.equal(human.stdout, "");
      assert.ok(human.stderr.includes(code) && human.stderr.includes(report.error.message), human.stderr);
      return report;
    }

    async function assertCompleted(target, { failures = [], warnings = [], notices = [], options } = {}) {
      const { stdout, stderr, exitCode } = await run(command, ["scan", target, "--json"], options);
      const report = JSON.parse(stdout);
      assert.equal("error" in report || "status" in report, false, stdout);
      assert.deepEqual(ids(report.failures), failures);
      assert.deepEqual(ids(report.warnings), warnings);
      assert.deepEqual(noticeCodes(report), notices);
      assert.equal(report.exitCode, failures.length > 0 ? 1 : 0);
      assert.equal(exitCode, report.exitCode);
      assert.equal(stderr, "");
      return report;
    }

    test("01 missing directory", async () => {
      const target = join(workspace(), "missing");
      const report = await assertError(target, "TARGET_NOT_FOUND");
      assert.equal(report.target, resolve(target));
    });
    test("01 missing directory below a file", async () => {
      await assertError(join(project({ "a.js": CLEAN }), "a.js", "sub"), "TARGET_NOT_FOUND");
    });
    test("01 blank target", async () => {
      await assertError("", "TARGET_NOT_FOUND", { options: { cwd: project({ "a.js": CLEAN }) } });
    });
    test("01 target with characters Windows forbids", async () => {
      await assertError(join(workspace(), "a<b>|c"), "TARGET_NOT_FOUND");
    });
    test("02 file instead of directory", async () => {
      await assertError(join(project({ "a.js": CLEAN }), "a.js"), "TARGET_NOT_DIRECTORY");
    });
    test("03 empty directory", () => assertError(project({}), "TARGET_EMPTY"));
    test("04 empty nested directories", () => assertError(project({ "a/b/": "", "c/": "" }), "NO_SCANNABLE_FILES"));
    test("05 only ignored directories", async () => {
      const target = project({ "node_modules/pkg/index.js": CONSOLE_CALL, "dist/app.js": CLEAN, ".git/hook.js": CLEAN });
      await assertError(target, "NO_SCANNABLE_FILES");
    });
    test("06 only unsupported files", async () => {
      await assertError(project({ "notes.md": "x", "data.json": "{}", "nested/a.txt": "x", ".js": "x" }), "NO_SCANNABLE_FILES");
    });
    test("06 nested package.json only", () => assertError(project({ "app/package.json": "{}" }), "NO_SCANNABLE_FILES"));
    test("06 malformed package.json only", () => assertError(project({ "package.json": "{" }), "NO_SCANNABLE_FILES"));

    test("07 valid source file", () => assertCompleted(project({ "src/a.JS": CLEAN })));
    test("07 source that is not valid UTF-8", async () => {
      const target = project({ "src/a.js": Buffer.concat([Buffer.from([0x2f, 0x2f, 0xe9, 0x0a]), Buffer.from(CONSOLE_CALL)]) });
      await assertCompleted(target, { failures: ["#1"] });
    });
    test("08 valid style file", () => assertCompleted(project({ "a.css": ".a { height: 100vh; }" }), { warnings: ["#9/#12"] }));
    test("09 package.json only", () => assertCompleted(project({ "package.json": "{}" }), { notices: ["NO_SOURCE_FILES"] }));
    test("09 package.json only keeps dependency checks", async () => {
      await assertCompleted(project({ "package.json": GSAP_PACKAGE }), { failures: ["#4a"], notices: ["NO_SOURCE_FILES"] });
    });
    test("09 malformed package.json with source", async () => {
      const report = await assertCompleted(project({ "package.json": "{", "a.js": CLEAN }), { notices: ["INVALID_PACKAGE_JSON"] });
      assert.deepEqual(report.detectedFrameworks, ["vanilla"]);
    });
    test("10 missing package.json with source", () => assertCompleted(project({ "a.ts": CONSOLE_CALL }), { failures: ["#1"] }));
    test("11 supported and unsupported files", async () => {
      await assertCompleted(project({ "a.js": CLEAN, "notes.md": CONSOLE_CALL, "b.py": CONSOLE_CALL }));
    });

    test("12 relative path", async () => {
      const target = project({ "a.js": CONSOLE_CALL });
      for (const [relative, cwd] of [["project", dirname(target)], ["./project/", dirname(target)], [".", target]]) {
        const report = await assertCompleted(relative, { failures: ["#1"], options: { cwd } });
        assert.equal(realpathSync.native(plainPath(report.target)), realpathSync.native(target));
      }
    });
    test("12 relative path that does not exist", async () => {
      await assertError("missing", "TARGET_NOT_FOUND", { options: { cwd: workspace() } });
    });
    test("13 absolute path", async () => {
      const target = project({ "a.js": CLEAN });
      const report = await assertCompleted(target);
      assert.equal(realpathSync.native(plainPath(report.target)), realpathSync.native(target));
    });
    for (const [name, directory] of [["14 path with spaces", "my web project"], ["15 unicode path", "Yaşama Sanatı 雪 🚀"]]) {
      test(name, async () => {
        const target = writeTree(join(workspace(), directory), { "src/şık dosya.js": CONSOLE_CALL });
        const report = await assertCompleted(target, { failures: ["#1"] });
        assert.equal(basename(report.target), directory);
        assert.deepEqual(report.failures[0].details, ["src/şık dosya.js"]);
      });
    }
    test("15 explicit target named like an ignored directory", async () => {
      await assertCompleted(writeTree(join(workspace(), "dist"), { "a.js": CONSOLE_CALL }), { failures: ["#1"] });
    });
    test("15 hidden directory is scanned", () => assertCompleted(project({ ".config/a.js": CONSOLE_CALL }), { failures: ["#1"] }));

    test("16 broken symlink as target", async () => {
      const link = join(workspace(), "link");
      linkMissingDirectory(link);
      await assertError(link, "TARGET_NOT_FOUND");
    });
    test("16 broken symlink inside target", async () => {
      const target = project({ "a.js": CLEAN });
      linkMissingDirectory(join(target, "gone"));
      const report = await assertCompleted(target, { notices: ["SYMLINKS_SKIPPED"] });
      assert.deepEqual(report.notices[0].details, ["gone"]);
    });
    test("16 symlink to a valid directory as target", async () => {
      const link = join(workspace(), "link");
      linkDirectory(project({ "a.js": CONSOLE_CALL }), link);
      await assertCompleted(link, { failures: ["#1"] });
    });
    test("17 circular symlink inside target", async () => {
      const target = project({ "src/a.js": CONSOLE_CALL });
      linkDirectory(target, join(target, "src", "loop"));
      const report = await assertCompleted(target, { failures: ["#1"], notices: ["SYMLINKS_SKIPPED"] });
      assert.deepEqual(report.failures[0].details, ["src/a.js"]);
    });
    test("17 circular symlink as target", async () => {
      const link = join(workspace(), "loop");
      linkDirectory(link, link);
      await assertError(link, "FILESYSTEM_ERROR");
    });
    test("18 directory symlink outside target", async () => {
      const target = project({ "a.js": CLEAN });
      linkDirectory(project({ "b.js": CONSOLE_CALL }), join(target, "shared"));
      await assertCompleted(target, { notices: ["SYMLINKS_SKIPPED"] });
    });
    test("18 only a symlink outside target", async () => {
      const target = project({});
      linkDirectory(project({ "b.js": CLEAN }), join(target, "shared"));
      await assertError(target, "NO_SCANNABLE_FILES");
    });
    test("18 file symlink outside target", async (t) => {
      const target = project({ "a.js": CLEAN });
      const reason = tryLinkFile(join(project({ "b.js": CONSOLE_CALL }), "b.js"), join(target, "b.js"));
      if (reason) return t.skip(reason);
      await assertCompleted(target, { notices: ["SYMLINKS_SKIPPED"] });
    });

    for (const [name, tree, path, code, details] of [
      ["19 unreadable target directory", { "a.js": CLEAN }, "", "TARGET_UNREADABLE", undefined],
      ["19 unreadable nested directory", { "a.js": CONSOLE_CALL, "src/b.js": CLEAN }, "src", "SCAN_INCOMPLETE", ["src"]],
      ["20 unreadable source file", { "a.js": CONSOLE_CALL, "src/b.js": CLEAN }, "src/b.js", "SCAN_INCOMPLETE", ["src/b.js"]],
      ["20 unreadable package.json", { "a.js": CLEAN, "package.json": "{}" }, "package.json", "SCAN_INCOMPLETE", ["package.json"]]
    ]) {
      test(name, async (t) => {
        const target = project(tree);
        const reason = await whileUnreadable(join(target, path), () => assertError(target, code, { details }));
        if (reason) t.skip(reason);
      });
    }
    test("20 unreadable files that are not eligible", async (t) => {
      const target = project({ "a.js": CLEAN, "secret.txt": "x", "node_modules/b.js": CLEAN });
      const reason = await whileUnreadable(join(target, "secret.txt"), async () => {
        const nested = await whileUnreadable(join(target, "node_modules"), () => assertCompleted(target));
        assert.equal(nested, undefined);
      });
      if (reason) t.skip(reason);
    });
  });
}
