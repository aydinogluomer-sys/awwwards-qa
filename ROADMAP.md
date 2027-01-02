# awwwards-qa · v3 roadmap

Proposed scope, not shipped functionality. Work in release order. The numbered workstreams below preserve the original planning order. Start tests with each feature.

## v2.1.0 · Reliability and regression coverage

1. Harden the existing engines. Start with the framework detection mismatch in PROGRESS.md. Reject missing, non-directory, unreadable and empty targets without a clean verdict. Define handling for unsupported files, ignored paths and symlinks. Validate URL and CLI arguments. Expose measured CLS alongside finding #18. Distinguish unavailable WebGL tests from real loss and recovery. Revisit route sampling, failed requests, sizes without Content-Length, source locations and false positives.
2. Define additive report semantics for PASS, WARN, FAIL, SKIP, N/A, MANUAL and ERROR. Retain existing arrays and exit behavior for valid v2 runs. Document incomplete results and fatal errors separately. Keep machine output parseable and diagnostics on stderr.
3. Use workstream 12 now. Acceptance requires positive and negative fixtures, a reproducible command, strict build and documented limitations. Do not change the published version automatically.

## Release map

| Target | Workstreams and deliverables |
| --- | --- |
| v2.1 | 01 and initial 12 · reliability, report contract, tests |
| v2.2 | 02–03 · attributed references and six-pillar SKILL.md |
| v2.3 | 04 and expanded 03 · evidence, visual review, accessibility and content |
| v2.4 | 05–06 · scoring, ranks and achievements |
| v2.5 | 09 · reports, badges and comparisons |
| v2.6 | 07–08, 10–11 · CLI, profiles, repair and native parity |
| v2.7 | 12–15, 18–19 · CI, distribution preparation and compatibility |
| v3.0 | 16–17, 20 · synchronized documentation, demo and release review |

## Workstreams

01. **Reliability.** Apply the v2.1 scope above. Verify both success and failure behavior.
02. **Third-party sources.** Review SandroHub013/awwwards-skill references 01–19 for applicable criteria. Pin the source revision and map adopted material to THIRD_PARTY_NOTICES.md. Retain the original MIT notice and permission text for substantial reuse. Verify separate assets and local skill licenses before copying. Avoid implying official endorsement.
03. **Six pillars.** Keep #1–4 console, network and lifecycle hygiene. Measure #5–8 motion, scroll and asset budgets. Expand #9–11 into composition, typography, grid, brand, signature interaction and state consistency. For #12–13 add axe-core, keyboard, touch, user journeys and real-device review. For #14–16 review storytelling, media rights, metadata, indexing and submission freeze. For #17–22 verify WebGL fallback, recovery, layout stability and resource cleanup. Separate lab metrics, field data and human judgments.
04. **Creative evidence.** Capture desktop, tablet and mobile pages, menus and interactions on authorized targets. Include measured styles, route, viewport and evidence references. Let a capable agent review the images without requiring a model key for basic use. Leave missing evidence pending.
05. **Estimated scoring.** Verify current official criteria before adopting proposed Design 40%, Usability 30%, Creativity 20%, Content 10%. Store rationale, confidence and evidence. Mark incomplete reviews provisional. Never promise an award.
06. **Ranks.** Combine reports for the same revision. D for failures, B for warnings without failures, A for fully reviewed clean pillars, S for A with ≥55 FPS at 4× slowdown, peak rAF ≤2 and CLS ≤0.05. Missing required evidence blocks promotion. Test thresholds and show next actions, earned achievements and badge eligibility.
07. **CLI.** Preserve scan and URL syntax. Stage doctor, init, audit, full, capture, score, rank, report, badge, compare and submission checklist commands. Validate flags, output selection, CI and no-color behavior. No automatic submission.
08. **Configuration.** Validate profiles, budgets, browser, viewport, engine and output settings with schemas. Distinguish local budgets from jury criteria. Allow inapplicable checks.
09. **Reports.** Build terminal, JSON, HTML, Markdown and SVG outputs from the same report. Include evidence, prioritized fixes, badge eligibility and baseline comparison. Escape untrusted content and redact sensitive data. Evaluate PDF export separately.
10. **Repair.** Scope edits to authorized targets, retain baseline evidence, limit retries, rebuild and compare. Preserve brand identity and request decisions on design or deployment changes.
11. **Native parity.** Align detection, paths, ignores, ordering, IDs, status, UTC timestamps and JSON schema across engines. Compare normalized fixtures and benchmark before automatic selection.
12. **Tests.** Begin with Node built-in tests and temporary fixtures. Cover clean, broken, missing and edge cases, CLI exits, browser behavior, scoring boundaries, accessibility, artifacts and native parity. Measure coverage before setting gates.
13. **CI.** Add GitHub Actions for supported Node versions, Windows, macOS, Linux, browser integration, native engines and documentation validation. Keep CDP Chromium-specific.
14. **Distribution.** Verify npm package contents, install and uninstall flows, agent compatibility and optional native binaries. Check checksums and release provenance before authorized publication.
15. **Skill architecture.** Keep SKILL.md concise. Load references on demand by task. Separate agent instructions, schema, runtime, scoring and output responsibilities. Include references in packaged files.
16. **Documentation.** Synchronize all seven languages, anchors, command examples, screenshots, licenses and SVG assets. Distinguish shipped features from proposals.
17. **Demo.** Build an accessible static preview with labeled sample data, reduced motion and responsive layouts.
18. **Compatibility.** Test representative controlled projects across vanilla, Astro, React/Next, Vue/Nuxt, SvelteKit, Vite, Tailwind, GSAP, Lenis and Three.js. Record false positives and missed defects.
19. **Maintenance.** Decide lockfile policy before npm ci. Add contribution, security, privacy and release guidance as required. Document supported versions and limitations.
20. **Release review.** Validate fresh installation, CI results, package contents, cross-platform evidence, all required reviews, attribution and docs. Publish only with explicit authorization.
