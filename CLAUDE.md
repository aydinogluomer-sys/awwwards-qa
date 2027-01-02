# Developing awwwards-qa

Start with PROGRESS.md and the active milestone in ROADMAP.md. Read only relevant source and tests. Keep updates brief. Discuss work with the maintainer in Turkish and write repository docs in English unless asked otherwise.

This checkout may also be the user's installed skill. SKILL.md instructs agents auditing other sites. While developing the tool, do not apply its automatic repair loop to this repository. A build refreshes dist/ used by the installed skill.

- Check git status before editing. Preserve user changes. Avoid unrelated refactors and dependency churn.
- Keep strict TypeScript, NodeNext imports, optional Go and Rust scanners, existing CLI syntax, finding IDs and report consumers working. Document migration needs before breaking changes.
- Preserve the six audit pillars, 22 topics, seven READMEs and shared SVG identity. Update affected docs together when published behavior changes.
- Use local fixtures for tests. Keep real site data, secrets and machine paths out of commits. Never turn unavailable measurements into passes or invented scores.
- Add regression coverage for changed behavior. Check package.json before invoking scripts. No npm test script exists at the v2.0 baseline.
- From the repository root run npm run typecheck, npm run build, npm run scan and the relevant tests. For Go run go -C cmd/fast-scan run . scan ../.. --json. For Rust use cargo run --manifest-path crates/fast-scan/Cargo.toml -- scan . --json when available.
- Compare targets, findings and exit codes. On Windows PowerShell 5.1 inspect $LASTEXITCODE after native commands. Use separate lines instead of &&.
- Record changed behavior, checks run, failures and next action in PROGRESS.md. Stop at the requested milestone. Ask before publishing or pushing.
