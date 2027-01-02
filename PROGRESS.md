# Handoff · v2.0.0 → v2.1.0

Baseline commit 0fbfe0a on main. The Windows checkout is now on develop/v3. The last two commits updated documentation and SVG assets. The roadmap is planned work. No v2.1 implementation has started.

## Evidence from the maintainer's Windows PowerShell 5.1 transcript

- Fast-forward from 2ee228b to 0fbfe0a succeeded. Node, TypeScript typecheck and build ran without reported errors.
- TypeScript and Go static scans returned 0 on this repository. They disagreed on detectedFrameworks.
- Playwright launched Chromium 161.0.8219.4. The Windows transcript did not test a full live audit.
- Claude Code VS Code extension 2.1.358 is present. CLI unavailable on PATH. Extension login and operation unverified.
- WinGet reported successful verified installs of Rustup 1.29.3 and Bun 1.5.0. PowerShell could not resolve rustup, rustc, cargo or bun in that session. Rust and Bun scans and Clippy have not run. Confirm in a fresh session.
- VS Code installed rust-analyzer and Go extensions. Its CLI warned that Node TLS certificate verification was disabled. Restore verification before further downloads.
- Node reported vanilla. Go reported astro, svelte, gsap and lenis.

## Next task · v2.1.0 first regression

1. Read src/static/project-scanner.ts and cmd/fast-scan/main.go. TypeScript reads dependency keys. Go detectStack searches all package.json bytes, including keywords. Rust detect_frameworks uses a similar text search.
2. Reproduce with a temporary package containing only keywords astro, svelte, gsap and lenis. Expect vanilla. Add a positive fixture with real dependencies and devDependencies. Avoid paths tied to one machine.
3. Add a repeatable test command, observe the failing case, correct Go and Rust detection and compare all available engines on fixtures and this repository. Preserve existing aliases and report fields. Test Node and Bun with the same compiled CLI. Report missing tools explicitly.
4. Record results here. Continue with invalid-target behavior and the remaining v2.1 work only when in scope.

## Known gaps

SKILL.md mentions telemetry.cls but v2 reports CLS only via #18. Missing paths can look clean. WebGL checks may pass without simulating loss. Ranks are documented guidelines. No automated jury score, test script or CI workflow at baseline.

## Session log format

Record date, task, files, tests and outcomes, unverified items and next action. Do not paste full logs or secrets.
