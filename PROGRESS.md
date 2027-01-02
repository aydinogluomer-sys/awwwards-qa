# Handoff · v2.0.0 → v2.1.0

Baseline commit 0fbfe0a on main. Development happens on develop/v3. v2.1 TASK 01 (Rust build fix and engine baseline) is done in the working tree and not committed. TASK 02 has not started.

## Verified Windows environment · 2027-01-02

- Node.js 26.3.0, npm 11.16.0, TypeScript 5.9.3, Playwright 1.66.1, Go 1.27.5, Bun 1.5.0, Rustup 1.29.3, Rust and Cargo 1.101.0. Clippy and rustfmt run.
- Windows PowerShell 5.1 is installed. TASK 01 checks ran in PowerShell 7.7.1.
- Cargo and Bun are on the registry PATH. Sessions started before their installation must reload PATH or restart.
- NODE_TLS_REJECT_UNAUTHORIZED=0 was still set in the agent session, so Node TLS verification is disabled there. Restore it before downloads.
- Chromium 161.0.8219.4 comes from the earlier maintainer transcript. It was not rechecked, and no full live audit has been run.

## TASK 01 · Rust build fix

Root cause: nine `r#"..."#` literals in crates/fast-scan/src/main.rs contain finding IDs such as `"#3"`. The `"#` sequence closed each literal early and produced 62 errors. The delimiters are now `r##"..."##`. Literal contents, finding IDs, JSON format and the zero-dependency manifest are unchanged.

| Check | Result |
| --- | --- |
| npm run typecheck, npm run build | exit 0 |
| cargo check | 62 errors before, exit 0 after |
| cargo clippy | exit 0, one existing collapsible_if warning at line 151 |
| cargo fmt --check | exit 1, missing final newline only, left unchanged |
| cargo test | exit 0, but the crate has 0 tests |
| Node, Bun, Go, Rust scan of this repository | exit 0, valid JSON, same top-level keys and finding IDs |

Temporary fixtures outside the repository were compared across engines. Together they exercised all nine changed literals, and every Rust output parsed as JSON. No permanent regression test was added.

| Target | Node and Bun | Go | Rust |
| --- | --- | --- | --- |
| This repository | vanilla, exit 0 | astro, svelte, gsap, lenis, exit 0 | same as Go, exit 0 |
| Keywords only | vanilla, exit 0 | four false frameworks, exit 0 | four false frameworks, false #4a and #5, exit 1 |
| Real dependencies, no cleanup | #4a, #5, exit 1 | misses #4a and #5, exit 0 | #4a, #5, exit 1 |
| Broken project | #1, #3, #4a, #4b, #5, #9/#12, exit 1 | misses #4a, #4b, #5, exit 1 | same IDs as Node, exit 1 |
| Clean project | vanilla, exit 0 | vanilla, exit 0 | vanilla, exit 0 |

## Next task · v2.1.0 TASK 02 framework detection

1. TypeScript reads dependencies and devDependencies keys. Go detectStack and Rust detect_frameworks search all package.json text, including keywords. Both are confirmed wrong. In Rust this also causes a false failure and exit 1.
2. Add a repeatable test command with keyword-only and real-dependency fixtures. Observe the failing case, then correct Go and Rust. Keep Rust dependency-free and avoid machine paths.
3. Preserve report fields and existing labels. Cover the @studio-freight/lenis and @react-three/fiber aliases, which TypeScript detects from package.json and the native detectors do not.
4. Decide whether Go should seed GSAP, Three.js and Lenis usage from detected dependencies as TypeScript and Rust do. Without it, Go misses #4a, #4b and #5 unless source imports match.
5. Record results here. Continue with invalid-target behavior and the remaining v2.1 work only when in scope.

## Known gaps

- SKILL.md mentions telemetry.cls but v2 reports CLS only via #18. Missing paths can look clean. WebGL checks may pass without simulating loss. Ranks are documented guidelines. No automated jury score, test script or CI workflow at baseline.
- Rust reports target with the Windows `\\?\` prefix and timestamp as `unix:<seconds>`. Other engines report a plain path and ISO 8601.
- Native engines do not emit the #4a, #4b and #5 pass findings that TypeScript does. Some Go messages differ in wording.
- crates/fast-scan/Cargo.lock is untracked. Lockfile policy is undecided (roadmap workstream 19).

## Session log format

Record date, task, files, tests and outcomes, unverified items and next action. Do not paste full logs or secrets.
