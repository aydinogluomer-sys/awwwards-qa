# Handoff · v2.0.0 → v2.1.0

Baseline commit 0fbfe0a on main. Development happens on develop/v3. v2.1 TASK 01 (Rust build fix and engine baseline) is commit 5985211. TASK 02 (framework detection parity) is done in the working tree and not committed. TASK 03 has not started.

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

## Next task · v2.1.0 TASK 03 invalid targets

Reject missing, non-directory, unreadable and empty targets without a clean verdict in all engines. Decide the error format and exit code first, then extend the parity suite. Not started.

## Known gaps

- SKILL.md mentions telemetry.cls but v2 reports CLS only via #18. Missing paths can look clean. WebGL checks may pass without simulating loss. Ranks are documented guidelines. No automated jury score or CI workflow.
- Rust reports target with the Windows `\\?\` prefix and timestamp as `unix:<seconds>`. Other engines report a plain path and ISO 8601.
- Native engines do not emit the #4a, #4b and #5 pass findings that TypeScript does. Some Go messages differ in wording.
- crates/fast-scan/Cargo.lock is untracked. Lockfile policy is undecided (roadmap workstream 19).

- Source import rules still differ. Only TypeScript matches gsap/ScrollTrigger style subpath imports, and only Go and Rust treat an undeclared @react-three/fiber import as Three.js usage. Both were confirmed with probes and affect projects that do not declare the package.
- From reading the code, not tested: TypeScript accepts flexible whitespace in console calls and sourcemap settings while the native engines need exact text, and only the native engines skip target/ directories and paths containing fast-scan.
- cmd/fast-scan/main.go is not gofmt-formatted. This predates TASK 02 and was left alone to keep the diff small.
- The quoted test glob needs Node.js 21 or later. No engines field states this.

## Session log format

Record date, task, files, tests and outcomes, unverified items and next action. Do not paste full logs or secrets.
