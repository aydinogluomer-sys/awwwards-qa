# Handoff · v2.0.0 → v2.1.0

Baseline commit 0fbfe0a on main. Development happens on develop/v3. v2.1 TASK 01 (Rust build fix and engine baseline) is commit 5985211. TASK 02 (framework detection parity) is commit cdf59d5. TASK 03 (invalid targets and scan integrity) is commit 0a3f9f8. TASK 03B-1 (console and GSAP matching) is commit 859ee99. TASK 03B-2 (import and cleanup parity) is commit 779edad. TASK 03B-3 (server path matching) is commit 91d508f. TASK 03B-4 (sourcemap matching) is done and committed after it.

## Verified Windows environment · 2027-01-02

- Node.js 26.3.0, npm 11.16.0, TypeScript 5.9.3, Playwright 1.66.1, Go 1.27.5, Bun 1.5.0, Rustup 1.29.3, Rust and Cargo 1.101.0. Clippy and rustfmt run.
- Windows PowerShell 5.1 is installed. TASK 01 checks ran in PowerShell 7.7.1.
- Cargo and Bun are on the registry PATH. Sessions started before their installation must reload PATH or restart.
- NODE_TLS_REJECT_UNAUTHORIZED was set to 0 in the TASK 01 agent session. It was unset in the TASK 02 session.
- Chromium 161.0.8219.4 comes from the earlier maintainer transcript. It was not rechecked, and no full live audit has been run.

## TASK 01 · Rust build fix

Nine `r#"..."#` literals containing finding IDs such as `"#3"` closed early and produced 62 compile errors. They now use `r##"..."##`.

## TASK 02 · Framework detection parity · 2027-01-02

Detection contract for all engines: only the keys of the root-level dependencies and devDependencies objects count. Values are ignored, so an empty or null version still counts. Aliases collapse to one label, order is fixed, and a missing, malformed or non-object package.json gives vanilla. A leading UTF-8 byte order mark is accepted.

Root causes:

- Go and Rust searched the whole package.json text, and lacked the @studio-freight/lenis and @react-three/fiber aliases.
- Go did not pass declared dependencies to the #4a, #4b and #5 checks.
- Go matched file extensions by substring, so `.json` counted as `.js` and package.json was scanned as source. Found by the keywords fixture.
- TypeScript tested version values for truthiness and rejected a byte order mark.

Changes: Go detection moved to cmd/fast-scan/stack.go using encoding/json. Rust uses a strict std-only reader in crates/fast-scan/src/package_json.rs. The crate still has no dependencies. Trade-off: it rejects nesting deeper than 128 levels, which gives vanilla. The Clippy collapsible_if warning and the missing final newline in main.rs are fixed.

Tests: `npm test` runs everything under tests/, and `npm run test:parity` runs only the cross-engine suite. Both build dist/ first. Cases live in tests/fixtures/framework-detection.json, which the scanners do not read as source. Engines with no installed toolchain are reported as skipped. A failed build of an installed toolchain fails the suite.

| Check | Before | After |
| --- | --- | --- |
| npm test | 194 tests, 43 failed | 194 passed, 0 skipped |
| Node.js parity (39) | 2 failed | 39 passed |
| Bun parity (39) | 2 failed | 39 passed |
| Go parity (39) | 20 failed | 39 passed |
| Rust parity (39) | 17 failed | 39 passed |
| TypeScript unit (38) | 2 failed | 38 passed |
| cargo test | 0 tests | 7 passed |
| go test | no tests | passed, 3 test functions |
| typecheck, build, scan, cargo check, clippy, fmt --check, go vet | clippy warning, fmt exit 1 | exit 0, no warnings |

All four runs report this repository as vanilla with no failures or warnings and exit 0. The parity suite also ran from Windows PowerShell 5.1 with Bun, Go and Cargo removed from PATH: 39 passed and three engines skipped.

## TASK 03 · Invalid targets and scan integrity · 2027-01-02

Static scan exit codes: 0 completed without failures, 1 completed with at least one failure, 2 no trustworthy verdict. Runtime audit exit codes are unchanged.

Root causes:

- TypeScript returned no files for a missing path, and crashed with exit 1 on files, broken links, link cycles and permission errors. It followed links out of the target.
- Go and Rust discarded every directory and file read error. Go also skipped a target that was itself a link or had an ignored name such as dist. Rust followed links and skipped files that are not valid UTF-8.
- No engine checked that anything had been scanned.

Scan contract, implemented in src/static/scan-target.ts, cmd/fast-scan/target.go and crates/fast-scan/src/target.rs:

- Eligible files are regular files ending in .ts, .tsx, .js, .jsx, .mjs, .astro, .svelte, .vue, .css or .scss, in any case, plus a root package.json that parses to an object.
- The target may be a link. Links and junctions below it are never followed, including links to other places inside the target.
- Any unreadable directory or eligible file gives SCAN_INCOMPLETE, even when other files already have failures.
- A blank target is TARGET_NOT_FOUND, not the current directory.
- A malformed package.json still means vanilla when sources exist. Without sources it is NO_SCANNABLE_FILES.

Error reports keep target, mode, prod, timestamp and durationMs, and add status "error" and error { code, message, details? }. The finding arrays are empty and detectedFrameworks is absent. Codes: TARGET_NOT_FOUND, TARGET_NOT_DIRECTORY, TARGET_UNREADABLE, TARGET_EMPTY, NO_SCANNABLE_FILES, SCAN_INCOMPLETE, FILESYSTEM_ERROR. With --json the report goes to stdout and stderr stays empty. Without it the message goes to stderr and stdout stays empty.

Completed reports have one optional new field, notices, with codes NO_SOURCE_FILES, INVALID_PACKAGE_JSON and SYMLINKS_SKIPPED. Notices are not findings and do not affect the exit code.

Migration: projects that relied on links below the target being followed by TypeScript or Rust now get a SYMLINKS_SKIPPED notice instead of findings from those files.

| Check | Before | After |
| --- | --- | --- |
| npm test | 351 tests, 104 failed, 4 skipped | 347 passed, 4 skipped |
| Existing framework parity (4 × 39) | 156 passed | 156 passed |
| Node.js scan integrity (39) | 25 failed | 38 passed, 1 skipped |
| Bun scan integrity (39) | 25 failed | 38 passed, 1 skipped |
| Go scan integrity (39) | 27 failed | 38 passed, 1 skipped |
| Rust scan integrity (39) | 26 failed | 38 passed, 1 skipped |
| npm run test:parity | not run | 308 passed, 4 skipped |
| cargo test | 7 passed | 8 passed |
| go test | 3 functions passed | 3 functions passed |
| typecheck, build, scan, cargo check, clippy, fmt --check, go vet | not rerun | exit 0, no warnings |

Skipped: the file symlink case in each engine, because this Windows machine has no Developer Mode or elevation. Directory links were tested with junctions, and permission errors with real icacls denials that are verified before each assertion. The TASK 02 Go tests changed only in how they call detectStack. All four runs report this repository as vanilla with exit 0. Exit codes were also read from $LASTEXITCODE in PowerShell 7, and for Node.js in Windows PowerShell 5.1. Nothing was run on Linux or macOS.

## TASK 03B-1 · Console and GSAP matching · 2027-01-02

Four independently verified defects, reproduced in the engines before the fix:

| Defect | Engines | Cause |
| --- | --- | --- |
| Console call in observer.ts is missed | all | The path exemption matched "server" inside "observer" |
| Console call in a comment fails #1 | all | The raw file text was matched |
| `console.log (1)` is missed | Go, Rust | Exact text match without whitespace |
| gsap-extra import counts as GSAP | TypeScript, on Node.js and Bun | The pattern had no closing quote |

The shared rules are in src/static/source-text.ts, cmd/fast-scan/source.go and crates/fast-scan/src/source.rs. Keep the three in step.

- "server" preceded by "ob" or "pre" no longer exempts a path. Names such as webserver.ts stay exempt.
- Comments are removed lexically before the #1 check. Strings, template literals and regular expressions are kept. HTML comments are removed in .astro, .svelte and .vue files. Ambiguous text is kept.
- Go and Rust now also ignore longer names such as `myconsole.log(`.

Migration: projects can get new #1 failures from observer files, and with the native engines from calls with whitespace.

Cases are in tests/fixtures/source-matching.json and run in every engine and in the unit suite. The gsap/ScrollTrigger control is a TypeScript unit test only, because the native engines do not match subpaths.

| Check | Before | After |
| --- | --- | --- |
| All tests | 466 tests, 56 failed, 4 skipped | 467 tests, 463 passed, 4 skipped |
| cargo test, go test, go vet, clippy, fmt --check, typecheck, build | not run | exit 0 |
| Self scan, Node.js, Go and Rust | not run | vanilla, no findings, exit 0 |

The total rose from 466 to 467 because the gsap/ScrollTrigger unit test was added after the before run. No test was removed or split.

The after run used one process per engine and suite instead of `npm test`. The four skips are the file symlink cases from TASK 03. Nothing was run on Linux or macOS.

## TASK 03B-2 · Import and cleanup parity · 2027-01-02

Fixed: console text in strings failed #1, lenis-extra counted as Lenis, and commented or quoted cleanup, dispose and ticker calls counted as real. Import rules differed between engines.

The comment stripper became readCode in the same three source files. It keeps executable code, drops comments, template text and regular expressions, and replaces each string with an index. Import specifiers are looked up by that index, so string contents cannot match anything else. All source signals now come from one function per engine.

- Usage packages: gsap, @gsap/react, lenis, @studio-freight/lenis, three, @react-three/fiber and their subpaths, with an exact package boundary. This list is separate from the package.json list, so detectedFrameworks is unchanged and @gsap/react does not appear there.
- Runtime usage: static, side-effect and dynamic imports, re-exports, require and import equals require. Type-only forms, `typeof import()` and `import().Name` are ignored. A mixed import counts when at least one name is a value. An import whose names are all marked type is treated as type-only.
- Markers are unchanged apart from whitespace, line breaks and whole words. kill() is still not cleanup. #5 stays a warning and now needs a call to gsap.ticker.add, not just a mention.
- In .vue, .svelte and .astro files, quoted attributes starting with @, :, v- or on are read as code.

Migration: projects can get new #4a, #4b or #5 findings when cleanup or sync exists only in comments or text, or when a subpath, @gsap/react, dynamic or require import was not seen before. Go and Rust no longer count package names outside imports.

These checks find static markers. They do not prove that cleanup runs. Any .dispose() or .revert() call in any file satisfies #4a or #4b for the whole project, even on an unrelated object.

Lexical limits:

- Text between JSX or HTML tags is read as code, so an import or call shown there can count, and a balanced pair of quotes or backticks there can hide code.
- JSX and Svelte expressions inside a quoted attribute, such as `class="{f()}"`, are read as text.
- A regular expression after `)` or `}` is read as division. A comment directly after a colon is kept as code.
- Not resolved: specifiers in template literals, even without expressions, concatenated or escaped specifiers, `import { type "name" as x }`, aliases of useGSAP, and computed access such as `console["log"]`.

Tests: 96 new cases in source-matching.json. Every case there now states exitCode as well as frameworks, failures and warnings.

| Check | Before | After |
| --- | --- | --- |
| Node.js and Bun fixtures (158 each) | 37 failed each | 158 passed each |
| Go and Rust fixtures (158 each) | 42 failed each | 158 passed each |
| TypeScript unit fixtures (158) | 37 failed | 158 passed |
| All tests | 467 tests, 463 passed, 4 skipped at 859ee99 | 947 tests, 943 passed, 4 skipped |
| typecheck, build, scan, cargo check, test, clippy, fmt --check, go test, go vet | | exit 0 |
| Self scan, four runs | | vanilla, no findings, exit 0 |

`npm test` and `npm run test:parity` were run as their parts: one build, then every test file split by engine in parallel. A one-off comparison of 400 random inputs gave equal finding IDs in TypeScript, Go and Rust. That script is not in the repository. Nothing was run on Linux or macOS.

## TASK 03B-3 · Server path matching · 2027-01-02

Fixed: source checks were skipped for serverlessLogo.ts, because the exemption matched "server" anywhere in the path. The exemption covers every code check (#1, #4a, #4b, #5), not just console calls.

Rule in all engines, in any case. Words end at separators, digits and camelCase humps:

| Path | Treatment |
| --- | --- |
| A word server, servers or serverside: server/, page.server.ts, HTTPServer.ts, serverUtils.ts | exempt |
| A compound ending in server: webserver.ts, devserver.js | exempt |
| A whole directory or file name serverless: serverless/a.ts, serverless.config.ts | exempt |
| Any other use of serverless: serverlessLogo.ts, serverless-logo.ts | scanned |
| observer, preserver and words that only contain the letters: preserveRatio.ts | scanned |

The `cli.` exemption now ignores case in TypeScript too. Its substring match is unchanged.

Migration: TypeScript now skips names such as ServerStatus.tsx and Cli.ts, as Go and Rust already did. Files such as serverless-functions/a.ts, or lowercase compounds such as serveractions.ts, are now scanned and can give new findings.

Limits: the path alone cannot show where code runs. A browser component named ServerStatus.tsx is skipped, and lowercase jobserver.ts is scanned because it ends like observer.

Tests: 10 new cases in source-matching.json, plus more paths in the Go and Rust unit tests. Before the fix 4 cases failed in Go and Rust and 6 in TypeScript.

| Check | Before | After |
| --- | --- | --- |
| All tests | 947 tests, 943 passed, 4 skipped at 779edad | 997 tests, 993 passed, 4 skipped |
| typecheck, build, scan, cargo check, test, clippy, fmt --check, go test, go vet | exit 0 | exit 0 |
| Self scan, four runs | vanilla, exit 0 | vanilla, no findings, exit 0 |

The suites ran split by engine, as in TASK 03B-2. The four skips are the file symlink cases from TASK 03. Nothing was run on Linux or macOS.

## TASK 03B-4 · Sourcemap matching parity · 2027-01-02

Fixed: Go and Rust missed `sourcemap:true` and other spacing. All engines reported commented-out or quoted settings. TypeScript also reported css.devSourcemap, which only affects development, and differently cased names such as sourceMap.

Rule for #3 in all engines: in a root astro, next, vite or svelte config file, the exact option sourcemap or productionBrowserSourceMaps is set to the literal true in code. Comments, strings, template text and longer names do not count. It uses readCode, so the lexical limits of TASK 03B-2 apply.

Migration: Go and Rust can report configs they missed before. TypeScript no longer reports devSourcemap or sourceMap.

Limits, unchanged: the values "inline" and "hidden", variables, conditions and quoted option names are not detected, nor are configs in subdirectories or with .cjs, .mts or .cts extensions. "inline" does publish source maps.

Tests: 16 new cases in source-matching.json. Before the fix 7 failed in Go and Rust and 6 in TypeScript.

| Check | Before | After |
| --- | --- | --- |
| All tests | 997 tests, 993 passed, 4 skipped at 91d508f | 1077 tests, 1073 passed, 4 skipped |
| typecheck, build, scan, cargo check, test, clippy, fmt --check, go test, go vet | exit 0 | exit 0 |
| Self scan, four runs | vanilla, exit 0 | vanilla, no findings, exit 0 |

The suites ran split by engine, as in TASK 03B-2. The four skips are the file symlink cases from TASK 03. Nothing was run on Linux or macOS.

## Next task · v2.1.0

Proposed: directory ignore parity (target/ and fast-scan paths), listed under Known gaps. Not started.

## Known gaps

- SKILL.md mentions telemetry.cls but v2 reports CLS only via #18. Missing paths looked clean until TASK 03. WebGL checks may pass without simulating loss. Ranks are documented guidelines. No automated jury score or CI workflow.
- Rust reports target with the Windows `\\?\` prefix and timestamp as `unix:<seconds>`. Other engines report a plain path and ISO 8601. Rust error reports already use a plain path.
- Native engines do not emit the #4a, #4b and #5 pass findings that TypeScript does. Some Go messages differ in wording.
- crates/fast-scan/Cargo.lock is tracked since cdf59d5. The npm lockfile policy is undecided (roadmap workstream 19).

- From reading the code, not tested: only the native engines skip target/ directories and paths containing fast-scan.
- cmd/fast-scan/main.go is not gofmt-formatted. This predates TASK 02 and was left alone to keep the diff small.
- A project with only package.json still lists the #1, #3 and #9/#12 pass findings, kept for compatibility. The NO_SOURCE_FILES notice is the only sign that no source was checked.
- CLI arguments are not validated. Unknown flags are ignored, the native engines cannot scan a directory given as plain "scan", and with several paths TypeScript uses the first while the native engines use the last.
- `go run` exits 1 whenever the scanner exits 2. Build the binary when the exit code matters.
- SKILL.md and the READMEs do not describe exit code 2, error reports or notices yet.
- The quoted test glob needs Node.js 21 or later. No engines field states this.

## Session log format

Record date, task, files, tests and outcomes, unverified items and next action. Do not paste full logs or secrets.
