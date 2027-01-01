# Changelog

All notable changes to this project will be documented in this file.

This project adheres to [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [3.5.1] - 2027-01-01

### 🚜 Refactor
- Install fallow dead-code gate and clean up unused code ([`8ef6e78`](https://github.com/Acrazie/mirage/commit/8ef6e78db8c8ee09a7f6805a735b5ce363df01f1))

## [3.5.0] - 2027-01-01

### 🚀 Features
- Apply the reflected Mirage identity across plugin and docs ([`770485f`](https://github.com/Acrazie/mirage/commit/770485f5288af2807c1f95f99e0b86a729a602e1))

## [3.4.0] - 2027-01-01

### 🚀 Features
- **mirage**: Focus design questions and inspect risky diffs ([`924eb85`](https://github.com/Acrazie/mirage/commit/924eb8574c52218adb88fd5072b0276125e6fed5))

### 📚 Documentation
- Make Mirage plugin updates easy to find ([`c9a07a9`](https://github.com/Acrazie/mirage/commit/c9a07a9751161ed198cfb32c1b991e121b387433))

## [3.3.0] - 2026-12-30

### 🚀 Features
- **mirage**: Add client checks, gitlab mode, and intake metadata ([`200b4c3`](https://github.com/Acrazie/mirage/commit/200b4c34f588717352fdae45b0068622adba3966))

## [3.2.0] - 2026-12-30

### 🚀 Features
- **mirage**: Add spec helpers, micro-spec profile, and trim context ([`af19455`](https://github.com/Acrazie/mirage/commit/af19455b9b4ed05110ac7a8d5a2d811ceb624c41))

### 🐛 Bug Fixes
- **tests**: Match latest release heading in release.test.ts ([`24249a9`](https://github.com/Acrazie/mirage/commit/24249a949d31c6236ab62d0becf00fe8226cb1b4))

## [3.1.0] - 2026-12-30

### 🚀 Features
- **mirage**: Unify confinement, fix retro signals, and wire config ([`a96be22`](https://github.com/Acrazie/mirage/commit/a96be22983ef5ca9d460890fa32e4b71b24c8f52))
- **release**: Automate micro-releases on main ([`31c68bd`](https://github.com/Acrazie/mirage/commit/31c68bd2d061288758f159cfeb6e28478a004cfc))

### 🐛 Bug Fixes
- **tests**: Use rename swap to guarantee distinct inode on Linux ([`cb02a81`](https://github.com/Acrazie/mirage/commit/cb02a81ef2211972d48753d03131fb1a1f741b40))

## [3.0.0] - 2026-12-29

### 🚀 Features
- **scripts**: [**breaking**] Migrate plugin and CI scripts to native TypeScript ([#64](https://github.com/Acrazie/mirage/pull/64))
- **cli**: Add client plugin update helper and docs ([#63](https://github.com/Acrazie/mirage/pull/63))

### 🔧 Maintenance
- **setup**: Configure Mirage repo and update `verify-mirage` ([#63](https://github.com/Acrazie/mirage/pull/63))
- **config**: Align `.mirage/config.toml` after main merge ([#65](https://github.com/Acrazie/mirage/pull/65))

## [2.3.0] - 2026-12-29

### 🚀 Features
- **shape**: Add public `shape` skill with two-stage hybrid interview, optional `docs/domain.md` domain glossary workflow, direct specification drafting, and single fresh-eyes `Reviewer` handoff ([#61](https://github.com/Acrazie/mirage/pull/61))

### 📚 Documentation
- **docs**: Align active documentation, index, and architecture diagrams with five public entries and 29 functional files ([#61](https://github.com/Acrazie/mirage/pull/61))

## [2.2.0] - 2026-12-29

### 🚀 Features
- **setup & retro**: Add single-repository `setup` workflow, strict `.mirage/config.toml` + `.mirage/state.json` tooling (`mirage-config.mjs`), public `retro` skill with Inverse Pyramid hardening (`retro-signals.mjs`), and two-block decision-interview format ([#59](https://github.com/Acrazie/mirage/pull/59))
- **mode**: Default new versioned specifications to plain English and enforce read-only prior-decision discovery and reporting ([#55](https://github.com/Acrazie/mirage/pull/55))
- **ci**: Harden PR labels, title checks, and pre-PR tooling ([#54](https://github.com/Acrazie/mirage/pull/54))

### 🐛 Bug Fixes
- **mode**: Withhold advice when prior decisions are inaccessible ([#55](https://github.com/Acrazie/mirage/pull/55))

### 📚 Documentation
- **docs**: Simplify documentation to 9 version-neutral pages and remove v1 references ([#56](https://github.com/Acrazie/mirage/pull/56))
- **docs**: Allow pushing feature branches and opening Draft PRs automatically while keeping Ready-for-review and merge human-gated ([#57](https://github.com/Acrazie/mirage/pull/57))

### 🗑️ Removed
- **setup**: Remove legacy configuration file detection from `setup` and plugin maintenance ([#58](https://github.com/Acrazie/mirage/pull/58))

## [2.1.0] - 2026-12-27

### 🚀 Features
- **mirage**: Ship package logo (`mirage/assets/logo.png`) for all four hosts (Antigravity, Cursor, Codex, and Claude Code) with SHA-256 verification ([#52](https://github.com/Acrazie/mirage/pull/52))

## [2.0.0] - 2026-12-27

### 🚀 Features
- **mirage**: [**breaking**] Replace v1 multi-tree generator and 59-skill catalog with single-source Mirage 2.0.0 plugin (`mode`, `setup`, `help`, 8 internal procedures, 9 on-demand references, 2 independent roles, 4 native manifests) ([#26](https://github.com/Acrazie/mirage/pull/26), [#28](https://github.com/Acrazie/mirage/pull/28), [#31](https://github.com/Acrazie/mirage/pull/31), [#40](https://github.com/Acrazie/mirage/pull/40), [#50](https://github.com/Acrazie/mirage/pull/50))
- **tools**: Add zero-dependency ESM `mirage/scripts/spec-integrity.mjs` and `mirage/scripts/watch-pr.mjs` verified across Bun, Node 24, and Node 26 ([#35](https://github.com/Acrazie/mirage/pull/35), [#38](https://github.com/Acrazie/mirage/pull/38), [#42](https://github.com/Acrazie/mirage/pull/42))
- **ci**: Run native AMD64 and ARM64 Dagger TypeScript CI under Bun 1.5.0 with mandatory suite inventory and proposal-only Renovate ([#44](https://github.com/Acrazie/mirage/pull/44), [#45](https://github.com/Acrazie/mirage/pull/45))

### 📚 Documentation
- **docs**: Publish 10-page Mirage 2.0.0 guide, 10 v2 SVG diagrams, exhaustive 59-skill v1-to-v2 map, and 23 migration scenarios (`MIG-01`–`MIG-23`) ([#47](https://github.com/Acrazie/mirage/pull/47), [#48](https://github.com/Acrazie/mirage/pull/48))

### 🗑️ Removed
- **mirage**: [**breaking**] Remove `harness/` host-adapter generator, legacy `statechart` (TLC/Lean), legacy `watch-pr`, `fast-check`, and GitHub auto-merge workflows ([#45](https://github.com/Acrazie/mirage/pull/45), [#50](https://github.com/Acrazie/mirage/pull/50))

### 🔧 Maintenance
- **deps**: Pin Bun 1.5.0 across two independent lockfiles (`bun.lock` and `.dagger/bun.lock`) with `--ignore-scripts` ([#24](https://github.com/Acrazie/mirage/pull/24), [#25](https://github.com/Acrazie/mirage/pull/25), [#50](https://github.com/Acrazie/mirage/pull/50))
- **statechart**: Require live TLC and Lean tests in Dagger ([`5c81a52`](https://github.com/Acrazie/mirage/commit/5c81a52cf1c4d8260fc26401dc15764d80da95fd))
- **github**: Add triage, automerge, labeler, and Renovate config ([`c3f4eda`](https://github.com/Acrazie/mirage/commit/c3f4eda2de7bfdfab7da08505927537f9164d4fc))

## [1.0.0] - 2026-12-19

### 🚀 Features
- **antigravity**: Support project model tiers in setup-mirage ([`e2ca54d`](https://github.com/Acrazie/mirage/commit/e2ca54db155f31d9305b6ee363315068aed984fb))
- **plugins**: Bundle the Mirage logo for all four hosts ([`6ec9340`](https://github.com/Acrazie/mirage/commit/6ec93403a768078bd8dcedb61d5d2264ecc99403))
- **plugins**: Install Mirage through native GitHub catalogs without a manual clone ([#2](https://github.com/Acrazie/mirage/pull/2))
- **mirage**: Publish independent multi-host plugin sources and verification ([`420edd8`](https://github.com/Acrazie/mirage/commit/420edd806083aff60ccb81989b97936f60bd928a))

### 🐛 Bug Fixes
- **ci**: Reject empty Node test files and skipped-only suites ([`ef82151`](https://github.com/Acrazie/mirage/commit/ef8215171ffb46bd78a79e232912bbc65591f1b7))

### 📚 Documentation
- **guide**: Map Mirage workflows, skills and client-specific decisions ([`46e562a`](https://github.com/Acrazie/mirage/commit/46e562a052deed52b0968b8372a63f56e789127f))
- **guide**: Illustrate when Mirage waits for approval ([`5ae2868`](https://github.com/Acrazie/mirage/commit/5ae2868e58d187df5172b5f92d05a0a7142a31c0))
- **agents**: Enrich AGENTS.md and add CLAUDE.md pointer ([`b7e6e7e`](https://github.com/Acrazie/mirage/commit/b7e6e7eb64db7ae6a14d461c1755c211485224be))
- **readme**: Replace the logo with the Mirage banner ([`861b13c`](https://github.com/Acrazie/mirage/commit/861b13c3e58211e3e00b7ded360fd1cb47e669f1))
- Use the supplied Mirage mark in the README ([`565fe2b`](https://github.com/Acrazie/mirage/commit/565fe2bf78b7ff719f3d83878a7e4b10243df992))
- Sweep the Mirage delta into a tight turn ([`c2e445a`](https://github.com/Acrazie/mirage/commit/c2e445a13d7487683b8c1d410595bba86f1e55c8))
- Redraw Mirage logo as a three-part delta jet ([`a4a689b`](https://github.com/Acrazie/mirage/commit/a4a689b76b4ddb6765fad0bcf197cb2540b9e0d1))
- **readme**: Focus root README on onboarding and environment routing ([`0aac810`](https://github.com/Acrazie/mirage/commit/0aac81037b872371843370e25a9d0a0395694875))
- **guides**: Add task-oriented Human Docs under docs/ ([`9555851`](https://github.com/Acrazie/mirage/commit/95558512b8dd373d15ef0da6ef42f323a81040cf))
- **logo**: Add Mirage delta-wing SVG mark ([`aafca58`](https://github.com/Acrazie/mirage/commit/aafca58485c90ba0662578e51c198678aaf0bdaf))

### 🗑️ Removed
- **dx**: Remove Cursor-only benny and make-bot-ui and add update guide ([`c6f0f58`](https://github.com/Acrazie/mirage/commit/c6f0f58e2cd4de446a573dadca9faceb7ac0b56d))

### 🔧 Maintenance
- **deps**: Align Bun type definitions with CI ([`ed9fa97`](https://github.com/Acrazie/mirage/commit/ed9fa97b8e64c5dc8961fe15a8ad6099b4a67917))
- **codex**: Verify Mirage plugin lifecycle in an isolated profile ([`2166224`](https://github.com/Acrazie/mirage/commit/2166224c1ee0b208af721d866f7626a762e83f4b))
- **watch-pr**: Exhaust bounded queue completion histories with a local skill ([`b719d4b`](https://github.com/Acrazie/mirage/commit/b719d4b9e63258cf4e63170bd30b0b5bb8af1780))
- **hooks**: Add commit-msg lint with fluidise-clint ([`a38de4a`](https://github.com/Acrazie/mirage/commit/a38de4a0ada250aa4a46f8c8596aac0a900d9b66))
- **changelog**: Set up CHANGELOG.md generation with git-cliff ([`8f52ce5`](https://github.com/Acrazie/mirage/commit/8f52ce508c946c498a81d79e0e0cbe94a77b470f))
- **dx**: Add repo DX foundations, checks, hooks, and link fixes ([`78621e5`](https://github.com/Acrazie/mirage/commit/78621e5c0681cfa1ad3fddd40bd72f4be56834ab))
- **dagger**: Replace workflow with Dagger TypeScript module and Bun setup ([`8310cb6`](https://github.com/Acrazie/mirage/commit/8310cb6561dbe6ac4097dbef317c71a63d0d827c))
- **github**: Add repository governance files and push CI trigger ([`649f177`](https://github.com/Acrazie/mirage/commit/649f17707f416950701af61a13aaf58ccb0cf57c))

### ❤️ New Contributors
- @Acrazie made their first contribution in [#19](https://github.com/Acrazie/mirage/pull/19)

[unreleased]: https://github.com/Acrazie/mirage/compare/v3.5.1...HEAD
[3.5.1]: https://github.com/Acrazie/mirage/compare/v3.5.0...v3.5.1
[3.5.0]: https://github.com/Acrazie/mirage/compare/v3.4.0...v3.5.0
[3.4.0]: https://github.com/Acrazie/mirage/compare/v3.3.0...v3.4.0
[3.3.0]: https://github.com/Acrazie/mirage/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/Acrazie/mirage/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/Acrazie/mirage/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/Acrazie/mirage/compare/v2.3.0...v3.0.0
[2.3.0]: https://github.com/Acrazie/mirage/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/Acrazie/mirage/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/Acrazie/mirage/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/Acrazie/mirage/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/Acrazie/mirage/releases/tag/v1.0.0

<!-- generated by git-cliff -->
