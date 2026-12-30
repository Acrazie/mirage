# Mirage — Wave 1: Tool Reliability, Config Wiring, Unified Confinement, and Marketplace Hygiene

**Base:** `efa7497950aaf4e0355432fd5ccdf9daac1d2629` (Mirage `3.0.0`, 29 functional files, 36 package files).

**Language:** Plain English per Mirage specification conventions and `.mirage/config.toml` (`[specs].language = "en"`). Interactive conversation and approval summary remain in French.

## Problem

1. **Functional defects in [mirage/scripts/retro-signals.mts](../../../../mirage/scripts/retro-signals.mts):**
   - `hasGitHubRemote()` calls `lstatSync(<root>/.git/config)` and requires `isFile()`. In any Git worktree where `.git` is a file containing `gitdir: ...`, `ci-failures` silently reports `"no github remote"`. In addition, `collectSignals()` calls `existsSync(join(canonicalRoot, ".git"))`, which follows symlinks, and `loadExistingState()` silently returns `null` when state confinement fails.
   - `readMinimalRetroConfig()` duplicates a naive line-by-line TOML parser instead of reusing [mirage/scripts/mirage-config.mts](../../../../mirage/scripts/mirage-config.mts). It ignores multi-line arrays (valid in `mirage-config.mts`), ignores `auto_detect_sources = false`, and never filters `exclude_paths`.
   - Incremental cursors (`lastCiRunId` and `lastTranscriptWatermark`) are persisted to `.mirage/state.json` but never applied on subsequent runs.
   - `session-transcripts` sorts `.jsonl` files ascending and takes `.slice(0, 20)` (the 20 oldest files rather than the 20 newest eligible files).
   - `--update-state` overwrites `signals` completely instead of merging new clusters with prior state.
   - `clusterSignals()` keys exclusively by exact normalized `summary.toLowerCase()`, so distinct commits under the same Conventional Commit scope (such as `fix(auth): token expired` and `fix(auth): refresh loop`) or distinct transcript entries in the same category almost never reach `count >= 2`.
2. **Partial `.mirage/config.toml` disconnection:**
   - `inspectRepo()` in [mirage/scripts/mirage-config.mts](../../../../mirage/scripts/mirage-config.mts) hardcodes `docs/specs` and `.github/pull_request_template.md` instead of honoring `[specs].dir` and `[forge].pr_template`, and calls `lstatSync(root)` without `resolve(root)` or `try/catch`.
   - [mirage/skills/mode/SKILL.md](../../../../mirage/skills/mode/SKILL.md) and [mirage/procedures/design.md](../../../../mirage/procedures/design.md) hardcode `docs/specs/YYYY/MM/YYYY-MM-DD-subject.md` without consulting `.mirage/config.toml` (only `shape` reads `[specs]`).
   - [mirage/procedures/delivery.md](../../../../mirage/procedures/delivery.md) does not consult `[git].default_branch`, `[git].draft_by_default`, `[forge].pr_template`, or `[forge].merge_method`.
3. **Duplicated, uneven filesystem confinement across the four scripts:**
   - Each script under `mirage/scripts/` reimplements its own path-confinement helper.
   - Only [mirage/scripts/watch-pr.mts](../../../../mirage/scripts/watch-pr.mts) opens files via `openSync(..., O_RDONLY | O_NOFOLLOW | O_NONBLOCK)` followed by `fstatSync(fd)` to prevent TOCTOU swaps and indefinite hangs on POSIX FIFOs. `mirage-config.mts`, `retro-signals.mts`, and `spec-integrity.mts` call `lstatSync` followed by `readFileSync(path)`.
4. **Hardcoded version drift in root marketplace metadata:**
   - [.claude-plugin/marketplace.json](../../../../.claude-plugin/marketplace.json) still declares `"description": "Mirage 2.0.0 for Claude Code."` while the plugin is at `3.0.0`. Neither [scripts/validate-plugins.ts](../../../../scripts/validate-plugins.ts) nor [scripts/check-docs-v2.test.ts](../../../../scripts/check-docs-v2.test.ts) checks root marketplace manifests for hardcoded version strings.
5. **Misplaced CommonJS ancestor check in [scripts/check-tool-runtime.ts](../../../../scripts/check-tool-runtime.ts):**
   - `verifyCommonJsAncestor()` writes `{ "type": "commonjs" }` in `<dir>/cjs-ancestor/package.json` and sets `cwd` to `<dir>/cjs-ancestor/sub`, while passing `scriptPath` under `<dir>/installed/scripts/<tool>`. Because Node.js resolves module type by walking up from `scriptPath` rather than `cwd`, the CommonJS ancestor never applies to the `.mts` script, and the helper hardcodes `"validate"`.

## Prior decisions

| Specification | Relevant decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) | Single-source four-client plugin, zero external runtime dependencies, read-only defaults, explicit human authority, and independent review/verification. | Preserved | Wave 1 keeps the single-source four-client tree, zero external dependencies, read-only defaults, and human authority gates intact. |
| [Plugin](2026-12-24-mirage-2-plugin.md) | Five explicit public skills, package-relative links, 29 functional files, and zero non-`node:*` imports in `mirage/scripts/*.mts`. | Superseded | Partial replacement: allow confined sibling `./<name>.mts` imports inside `mirage/scripts/` (zero external packages) and add internal helper `mirage/scripts/_confined.mts` (30 functional files, 37 total files under `mirage/`). Preserve strictly 5 public skills, 4 executable CLI tools, package-relative links, and zero external URLs/dependencies. |
| [Procedures](2026-12-24-mirage-2-procedures.md) | `Design` and `Delivery` procedures, including Draft-by-default PRs and explicit Ready/merge authorization. | Extended | Consult `.mirage/config.toml` in `design.md` (`[specs].*`) and `delivery.md` (`[git].*`, `[forge].*`). `[git].draft_by_default = false` remains strictly fail-safe behind all Ready prerequisites and explicit human Ready authorization. |
| [Spec Integrity](2026-12-25-mirage-2-spec-integrity.md) | Zero-dependency `spec-integrity.mts` enforcing path confinement, SHA-256 verification, and `verify-consent`. | Extended | Migrate `spec-integrity.mts` to shared `mirage/scripts/_confined.mts` so reads use `O_RDONLY | O_NOFOLLOW | O_NONBLOCK` + `fstatSync(fd)` while keeping CLI schemas, exit codes, and digests unchanged. |
| [Watch PR](2026-12-25-mirage-2-watch-pr.md) | Read-only `watch-pr.mts` with `O_RDONLY | O_NOFOLLOW | O_NONBLOCK` + `fstatSync(fd)` input confinement. | Extended | Reuse `mirage/scripts/_confined.mts` without altering any read-only `gh` guard, drift check, or transition gate. |
| [Repo Setup and Retro](2026-12-28-repo-setup-and-retro.md) | `.mirage/config.toml` v1 schema, `.mirage/state.json` cursor state, `mirage-config.mts`, and `retro-signals.mts`. | Extended | Fix worktree `.git` detection, reuse strict TOML validation from `mirage-config.mts`, honor `auto_detect_sources` and `exclude_paths`, enforce incremental cursors with newest-20 transcripts, merge state incrementally, switch to scope/category clustering, and wire `.mirage/config.toml` into `inspectRepo()`, `mode`, `design`, and `delivery`. |
| [Shape Skill](2026-12-28-shape-skill.md) | Fifth public skill (`shape`) reading `[specs]` from `.mirage/config.toml` and confirming non-English `[specs].language`. | Preserved | `mode` and `design` align with the `[specs]` reading and non-English confirmation pattern already used by `shape`. |
| [Simplify Documentation](2026-12-28-simplify-documentation.md) | Version-neutral active prose and removal of `"Mirage 2.0.0"` labels, preserving `AC-39.1a` historical records. | Extended | Replace `"Mirage 2.0.0 for Claude Code."` in `.claude-plugin/marketplace.json` with `"Mirage for Claude Code."` and guard all three root marketplace manifests against hardcoded version strings. |
| [Specification Language and Prior Decisions](2026-12-28-specification-language-and-prior-decisions.md) | Plain English specifications with prior-decision dispositions and frozen review inputs; conversation in the user's language. | Preserved | Followed verbatim for this specification and review batch. |
| [Native TypeScript and CI Unification](2026-12-29-native-typescript-and-ci-unification.md) | Native `.mts` tools under `tsconfig.mirage.json`, 29 functional files, 4 tools in `sets.tools`, 2 Bun lockfiles, 6 exact pinned `devDependencies`, `git`-free `sets.repo`. | Superseded | Partial replacement: increase functional count from 29 to 30 (`mirage/scripts/_confined.mts`, matched by the existing `mirage/scripts/*.mts` glob in `tsconfig.mirage.json`) and fix `verifyCommonJsAncestor()` placement in `scripts/check-tool-runtime.ts`. Preserve `sets.tools` at the 4 executable CLI tools, 2 Bun lockfiles, 6 exact pinned `devDependencies`, and `git`-free `sets.repo`. |
| [Automated Micro-Releases](2026-12-29-automated-micro-releases.md) | Only `.github/workflows/release.yml` bumps manifest versions and updates `CHANGELOG.md`. | Preserved | Implementation PR does not edit manifest versions or `CHANGELOG.md`. Merging changes under `mirage/` into `main` triggers an automated release once CI succeeds. |

Search scope: all 41 committed specifications under `docs/specs/2026/12/` were enumerated at base `efa7497950aaf4e0355432fd5ccdf9daac1d2629`; the 30 remaining specs (2026-12-17 through 2026-12-21 historical records, plus `references-roles`, `distribution`, `validators`, `dagger-ci`, `cutover-release`, `docs-migration`, `package-logo`, `pr-workflow-improvements`, `client-plugin-update`, and `mirage-repo-setup`) introduce no conflicting contracts for Wave 1.

## Scope and non-goals

This specification defines **Wave 1** of a three-wave improvement roadmap:

- **Wave 1 (this spec):** Tool reliability (`retro-signals.mts`), `.mirage/config.toml` wiring (`mirage-config.mts`, `mode`, `design`, `delivery`), shared confinement module (`mirage/scripts/_confined.mts`), CommonJS ancestor fixture fix (`scripts/check-tool-runtime.ts`), and root marketplace version hygiene.
- **Wave 2 (separate future spec):** Mechanical helpers in `spec-integrity.mts` (`freeze-batch`/`verify-batch`, confined `scan-specs`, portable FS identity helper) and daily UX improvements (micro-spec template and context deduplication). `verify-consent` stays scoped to structured harnesses and audits.
- **Wave 3 (separate future spec):** Live multi-client verification matrix and `Reviewer` isolation documentation (across locally installed `agy`, `codex`, `claude`, noting `cursor` as `Unverified`), portable Inverse Pyramid target-repo guardrails via `setup`, minimal honest degraded `gitlab` support, and optional marketplace intake metadata.

### Non-goals for Wave 1

- No plugin manifest version bumps and no `CHANGELOG.md` edits.
- No new npm dependencies, no new lockfiles, and no `tsconfig.mirage.json` changes.
- No `docs/domain.md` creation (no new canonical domain terms introduced).
- No native per-client plugin hooks inside `mirage/`.
- No Wave 2 or Wave 3 changes.

## Contracts and exact changes

### Contract 1 — Shared internal confinement module (`mirage/scripts/_confined.mts`) and import policy

Create `mirage/scripts/_confined.mts` as a non-CLI internal module (no shebang, zero side effects on import, `node:*` imports only, strict erasable TypeScript matching [tsconfig.mirage.json](../../../../tsconfig.mirage.json)):

- Exports:
  - `validateRelativePathSyntax(relPath: unknown): string | null` — rejects non-strings, empty strings, NUL bytes, backslashes, leading/trailing slashes, empty segments, `.`, and `..`.
  - `isInsideRoot(canonicalRoot: string, candidateRealPath: string): boolean` — strict equality or `canonicalRoot + sep` prefix check.
  - `checkConfinedPath(root: string, relPath: string, mode?: "read" | "create")` — normalizes `root` via `resolve(root)` before `lstatSync` (so a trailing slash on a symlinked root never bypasses `lstatSync`), verifies it is a non-symlink directory, canonicalizes via `realpathSync`, walks every parent segment with `lstatSync` + `realpathSync` (rejecting symlinks, non-directories, and root escapes; honoring `mode === "create"` for missing parents/target), and verifies existing targets are regular files with `nlink === 1` inside `canonicalRoot` (returning `stat: Stats` when `exists === true`).
  - `checkConfinedDir(root: string, relPath: string)` — normalizes `root` via `resolve(root)` before `lstatSync`, canonicalizes `canonicalRoot`, validates `relPath` with `validateRelativePathSyntax`, and walks **every** segment (including the final directory) with `lstatSync` + `realpathSync`, returning `{ ok: true, exists: true, resolvedPath, canonicalRoot }` for non-symlink directories inside `canonicalRoot`, `{ ok: true, exists: false }` on `ENOENT`, and `{ ok: false, reason }` on symlinks, non-directories, or escapes.
  - `readConfinedFileBuffer(root: string, relPath: string)` and `readConfinedFileUtf8(root: string, relPath: string)` — call `checkConfinedPath(root, relPath, "read")`, open via `openSync(resolvedPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))`, verify via `fstatSync(fd)` that `isFile()`, `nlink === 1`, `dev === stat.dev`, and `ino === stat.ino`, read from `fd`, and always close `fd` in `finally`. Prevents both TOCTOU swaps and indefinite hangs on POSIX FIFOs.
  - `readRegularFileUtf8(filePath: string, maxBytes?: number)` — single unified helper for non-confined regular files (`--input` files outside the repo root, `.git`, `.git/config`, `<gitdir>/commondir`, and explicit `--transcript-dir` `.jsonl` entries). Calls `lstatSync(filePath)`, opens via `openSync(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))`, verifies via `fstatSync(fd)` that `isFile()`, `nlink === 1`, `dev === stat.dev`, and `ino === stat.ino`, enforces `opened.size <= maxBytes` when `maxBytes` is supplied (and reads at most `maxBytes + 1` bytes so files growing mid-read still fail cleanly), decodes UTF-8, and always closes `fd` in `finally`.
- Callers migrated to `./_confined.mts`:
  - [mirage/scripts/mirage-config.mts](../../../../mirage/scripts/mirage-config.mts) — keep existing public exports (`checkConfinedPath`, `parseStrictToml`, `validateConfigObject`, `isStateGitignored`, `validateConfig`, `inspectRepo`, `readState`, `updateState`, `runCli`), JSON payloads, and exit codes (`0`, `1`, `2`). Use `readRegularFileUtf8` for `--input` files in `state-update`.
  - [mirage/scripts/retro-signals.mts](../../../../mirage/scripts/retro-signals.mts) — replace local `checkConfinedPath`, `validateRelativePathSyntax`, `isInsideRoot`, and raw `readFileSync` calls on config, state, `.git`, `commondir`, `.git/config`, and transcript files.
  - [mirage/scripts/spec-integrity.mts](../../../../mirage/scripts/spec-integrity.mts) — replace local `validateRelativePathSyntax`, `isInsideRoot`, path checks inside `checkPath`, and raw `readFileSync` calls in `hashSpec`, `verifySpec`, and `readConfinedJson` while preserving exact `checkPath` JSON shape and exit codes.
  - [mirage/scripts/watch-pr.mts](../../../../mirage/scripts/watch-pr.mts) — replace `readTransitionInput` internals with `./_confined.mts` while preserving `input_confinement_failed` / `malformed_input_json` error strings and all `assertReadOnlyGh` and transition invariants.
- Package inventory, validator, and CommonJS ancestor updates:
  - [scripts/check-plugin-v2.test.ts](../../../../scripts/check-plugin-v2.test.ts):
    - Add `"scripts/_confined.mts"` to `FUNCTIONAL_FILES` / `EXPECTED_FILES` (30 functional files, 37 total files in `mirage/`).
    - Keep `CANONICAL_RESOURCE_PATHS` and `Mode`'s registry table strictly at the 24 linked rows (including the 4 executable CLI tools; `_confined.mts` is an internal helper, not a user-facing tool).
    - Update the `.mts` import validator to extract specifiers from `from "..."`, dynamic `import("...")`, bare side-effect `import "..."`, and `require("...")`. Allow strictly `node:*` built-in specifiers OR confined sibling `./<name>.mts` specifiers matching `/^\.\/(?:_[a-z0-9]|[a-z0-9])[a-z0-9._-]*\.mts$/i` that resolve to an existing regular `.mts` file inside `mirage/scripts/` (rejecting `./_.mts`, `../`, absolute paths, external packages, non-`.mts` extensions, missing targets, self-imports, and import cycles detected by DFS over `mirage/scripts/*.mts`). Add negative fixtures for `../escape.mts`, external package import, bare side-effect external import, `require(...)`, missing `./missing.mts`, self-import, and circular imports, plus positive assertions confirming `./_confined.mts` and `./mirage-config.mts` are accepted.
  - [scripts/check-cutover-v2.test.ts](../../../../scripts/check-cutover-v2.test.ts): expect strictly `37` files in `mirage/`.
  - [scripts/test-suite-inventory.ts](../../../../scripts/test-suite-inventory.ts) and [scripts/test-suite-inventory.json](../../../../scripts/test-suite-inventory.json): unchanged. Line 18 of `scripts/test-suite-inventory.ts` already restricts the `tools` corpus with `/^(spec-integrity|watch-pr|mirage-config|retro-signals)\.mts$/u`, so `_confined.mts` is excluded from `sets.tools` while `scripts/check-plugin-v2.test.ts` rejects any unlisted file under `mirage/scripts/`.
  - [scripts/check-tool-runtime.ts](../../../../scripts/check-tool-runtime.ts): fix `verifyCommonJsAncestor()` so it copies the `mirage` tree **inside** `<dir>/cjs-ancestor/` alongside `<dir>/cjs-ancestor/package.json` (`{ "type": "commonjs" }`), ensuring Node 24/26 resolves the CommonJS ancestor by walking up from `scriptPath`. Parameterize the read-only subcommand per tool and execute it for all 4 CLI tools (`mirage-config.mts`: `validate --root <project>`; `retro-signals.mts`: `collect --root <project> --dry-run`; `spec-integrity.mts`: `check-path --root <project> --spec spec.md --mode read`; `watch-pr.mts`: `inspect --repo <repo> --pr 101` with fake read-only `gh`).
  - [docs/05-how-mirage-works.md](../../../../docs/05-how-mirage-works.md), [docs/07-contributing.md](../../../../docs/07-contributing.md), [AGENTS.md](../../../../AGENTS.md), and [scripts/check-docs-v2.test.ts](../../../../scripts/check-docs-v2.test.ts): update `29 functional files` to `30 functional files` and note `1 shared internal confinement module` (`_confined.mts`) alongside the 4 executable Native TypeScript tools. Leave [docs/README.md](../../../../docs/README.md) and [docs/06-reference.md](../../../../docs/06-reference.md) unchanged (they describe the public entries and 4 tools, without stating `29 functional files`).

### Contract 2 — [mirage/scripts/retro-signals.mts](../../../../mirage/scripts/retro-signals.mts) reliability and semantics

1. **Reuse strict TOML config parser (fail-closed on invalid config):**
   - Replace `readMinimalRetroConfig()` by importing `parseStrictToml` and `validateConfigObject` from `./mirage-config.mts` and reading the config file via `readConfinedFileUtf8` from `./_confined.mts`.
   - If `.mirage/config.toml` is absent (`exists === false`), use defaults (`auto_detect_sources: true`, all 3 sources, all 4 layers, `exclude_paths: []`).
   - If `.mirage/config.toml` exists and fails confinement, TOML parsing, or schema validation, return `{ ok: false, command: "collect", error: ... }` with exit `1` instead of silently falling back to defaults.
   - Multi-line arrays in `[retro]` (already supported by `parseStrictToml` in `mirage-config.mts`) now work identically across both tools.
2. **Honor `auto_detect_sources`:**
   - Track whether `[retro].sources` was explicitly present in the raw parsed TOML table (before `validateConfigObject` injects defaults).
   - When `auto_detect_sources === false` and `[retro].sources` was NOT explicitly specified, enable zero automatic sources (`git-history` and `ci-failures` report `{ available: false, detail: "auto-detect disabled" }`). An explicit `--transcript-dir` CLI flag is still honored when passed directly.
   - When `[retro].sources` IS explicitly specified, run strictly those listed sources regardless of `auto_detect_sources`.
3. **Git worktree support (`hasGitHubRemote`) and `.git` symlink guard:**
   - Export `hasGitHubRemote(canonicalRoot: string): boolean`.
   - Constant `MAX_GIT_META_BYTES = 1024 * 1024` (1 MiB) passed to `readRegularFileUtf8` when reading `.git`, `commondir`, and `config` files.
   - In `collectSignals()`, replace `existsSync(join(canonicalRoot, ".git"))` with `lstatSync` (rejecting symlinks so neither `git log` nor `hasGitHubRemote()` traverses a symlinked `.git`).
   - In `hasGitHubRemote()`, inspect `<canonicalRoot>/.git` via `lstatSync`:
     - If symlink: return `false`.
     - If directory: read `<canonicalRoot>/.git/config` via `readRegularFileUtf8(..., MAX_GIT_META_BYTES)`.
     - If regular file with `nlink === 1`: read via `readRegularFileUtf8(..., MAX_GIT_META_BYTES)`, match `/^gitdir:[ \t]*(.+)$/m`, trim the value and reject CR or NUL bytes, resolve relative paths against `canonicalRoot`, verify the target `gitdir` is a non-symlink directory via `lstatSync`, check `<gitdir>/commondir` (if present as a non-symlink regular file with `nlink === 1`, read via `readRegularFileUtf8(..., MAX_GIT_META_BYTES)`, trim and reject CR or NUL, resolve relative to `gitdir`, and verify the resolved `commonDir` is a non-symlink directory via `lstatSync`). Read `<commonDir>/config` via `readRegularFileUtf8(..., MAX_GIT_META_BYTES)`; fall back to `<gitdir>/config` **strictly on `ENOENT`** (never on `ELOOP`, `nlink > 1`, FIFO, or size errors) when `commonDir !== gitdir`.
   - Return `/github\.com/i.test(configText)`. Never spawn `git` inside `hasGitHubRemote()` so unit tests in `git`-free `sets.repo` remain self-contained.
4. **`exclude_paths` enforcement and structured `git log` parsing:**
   - Normalize each configured prefix without trailing slashes. A repo-relative POSIX path `p` matches exclusion `e` when `p === e || p.startsWith(e + "/")`.
   - Run `git -c core.quotepath=false log ... --name-only --format=%x1e%H%x09%cI%x09%s`.
   - Export a shared pure helper `parseGitLogRecords(raw: unknown)` used by both `collectSignals()` and `parseGitLogOutput(raw: unknown, excludePaths?: string[]): RawSignal[]`:
     - Structured format (contains `\x1e`): split on `\x1e`, ignore empty leading chunks, parse each record's first non-empty line as `sha\tdate\tsubject` and subsequent non-empty lines as changed repo-relative paths. Extract `newestCommitSha` in `collectSignals()` from the first record's `sha` validated against `/^[0-9a-f]{40}$/i` (never storing `\x1e` in `retroCursor.lastCommitSha`), and report `scanned <recordCount> commits` (counting records, never lines).
     - Legacy format (no `\x1e`): parse line-by-line `sha\tdate\tsubject` exactly as before (no file list, so no path exclusion applied).
   - Exclude a commit only when it lists at least 1 changed path AND every changed path matches `exclude_paths`.
   - For `session-transcripts`: when `transcriptDir` resolves inside `canonicalRoot`, compute each `.jsonl` file's repo-relative POSIX path and skip entries matching `exclude_paths` **before** applying the `.slice(-20)` cap so excluded files neither consume the 20-file window nor advance `transcriptWatermark`.
5. **Incremental cursors and newest-20 transcripts:**
   - `ci-failures`: parse `priorCursor.lastCiRunId` strictly via `/^[1-9]\d*$/` and `Number.isSafeInteger(Number(raw))` (ignoring malformed strings like `"10abc"`, `"0"`, or negatives). When valid, filter out runs whose `databaseId` fails the same strict numeric parse or is `<= priorCursorId`. Advance `newestCiRunId` to the maximum valid numeric `databaseId` observed as a string (or keep `priorCursor.lastCiRunId` when no newer run appears).
   - `session-transcripts`: sort `.jsonl` filenames lexicographically; when `priorCursor.lastTranscriptWatermark` is a non-empty string, keep only entries with `name > priorCursor.lastTranscriptWatermark`; apply `exclude_paths` (step 4); then take the **newest 20** eligible files using `.slice(-20)` instead of `.slice(0, 20)`. Advance `transcriptWatermark` to the highest scanned (non-excluded) filename (or keep the prior watermark when zero new files matched).
6. **Semantic clustering (`clusterSignals`):**
   - `git-history`: if `sig.summary` matches `/^(?:fix|revert)\(([a-z0-9][a-z0-9._/-]*)\)!?:/i`, key by `${sig.source}::${sig.category}::scope:${scope.toLowerCase()}` so distinct commits in the same scope accumulate toward `count >= 2` (preserving the existing `fix(ci)` test case). For unscoped commit messages, keep `${sig.source}::${sig.category}::${normalizedSummary}`.
   - `ci-failures`: keep `${sig.source}::${sig.category}::${normalizedSummary}` (already keyed by workflow name and conclusion).
   - `session-transcripts`: key by `${sig.source}::${sig.category}` so distinct steering or verification-failure messages of the same category aggregate cleanly.
   - When multiple raw signals merge into the same cluster, update `summary` to the observation with the newest `lastSeenAt` (consistent with incremental state merge).
7. **Incremental state loading and merge:**
   - In `loadExistingState()`, call `checkConfinedPath(canonicalRoot, ".mirage/state.json", "create")`. If `!check.ok`, fail closed with `{ ok: false, command: "collect", error: check.reason }` and exit `1` — including during `--dry-run`. If `check.exists === true`, read via `readConfinedFileUtf8`.
   - Read prior `existingState.signals` (if an array of valid objects). Default missing `critical` to `false` and missing `layer` via `routeToInversePyramid(entry.category, retroConfig.layers)` for backward compatibility with older state files (such as the fixture in [scripts/check-mirage-config.test.ts](../../../../scripts/check-mirage-config.test.ts)).
   - Merge newly clustered signals with prior signals by `id`: sum `count`, logical OR `critical`, keep earliest `firstSeenAt`, latest `lastSeenAt`, newest `summary` (from the entry with the newer `lastSeenAt`), and deduplicated union of `refs` capped at 10 entries.
   - Sort merged signals by `count DESC`, `lastSeenAt DESC`, `id ASC`, and cap at `MAX_SIGNALS = 200`.
   - `collect` stdout (`signals`, `signalCount`, `actionableCount`) always reflects this effective merged signal list in both normal and `--dry-run` modes. `--dry-run` performs zero writes and leaves `.mirage/state.json` untouched.

### Contract 3 — Complete `.mirage/config.toml` wiring

1. **[mirage/scripts/mirage-config.mts](../../../../mirage/scripts/mirage-config.mts) (`inspectRepo`):**
   - Wrap the initial `lstatSync(resolve(root))` check in `try/catch`, returning `{ ok: false, command: "inspect", errors: [...] }` cleanly on unreadable or symlinked roots.
   - When `.mirage/config.toml` is valid, read `effectiveSpecsDir = config.specs.dir` (default `"docs/specs"`) and `effectivePrTemplate = config.forge.pr_template` (default `".github/pull_request_template.md"`).
   - Check directory existence of `effectiveSpecsDir` via `checkConfinedDir` from `./_confined.mts` and file existence of `effectivePrTemplate` via `checkConfinedPath`. If a configured path fails confinement (for example a symlinked parent or target), record `false` in `files` and report the confinement error in `configErrors` or a dedicated field without following the symlink.
   - Emit `effectiveSpecsDir` and `effectivePrTemplate` at the top level of the `inspect` JSON response, and include both keys in `files` alongside the existing keys.
2. **[mirage/skills/mode/SKILL.md](../../../../mirage/skills/mode/SKILL.md) and [mirage/procedures/design.md](../../../../mirage/procedures/design.md):**
   - Consult .mirage/config.toml (via `mirage-config.mts` or confined read) when present for `[specs].dir`, `[specs].pattern`, and `[specs].language`, falling back to `docs/specs/YYYY/MM/YYYY-MM-DD-subject.md` and `en` when absent.
   - Preserve the literal fallback path `docs/specs/YYYY/MM/YYYY-MM-DD-subject.md` in `mode/SKILL.md` so existing `AC-09.1` structural checks stay intact.
   - Align with `shape`: when `[specs].language` specifies a non-English value without an explicit per-spec user override, confirm the language with the user before drafting.
   - **Formatting constraint for `mirage/procedures/*.md`:** [scripts/check-plugin-v2.test.ts](../../../../scripts/check-plugin-v2.test.ts) forbids backticked strings containing `/` inside `mirage/procedures/*.md` (`unsafe path`). In `design.md` and `delivery.md`, write repository paths (such as .mirage/config.toml, docs/specs/..., and .github/pull_request_template.md) without backticks and link `../scripts/mirage-config.mts` via a Markdown link.
3. **[mirage/procedures/delivery.md](../../../../mirage/procedures/delivery.md):**
   - Consult .mirage/config.toml when present for `[git].default_branch`, `[git].draft_by_default`, `[forge].pr_template`, and `[forge].merge_method` (falling back to repository detection, Draft, .github/pull_request_template.md, and `"any"` when absent), following the same unbackticked-path rule as `design.md`.
   - **Strict fail-safe boundary:** `[git].draft_by_default = false` never bypasses Ready prerequisites (approved spec, implementation authority, independent local proof, checks due now, automation hazard check) or explicit human Ready authorization. If any prerequisite or Ready grant is missing, open the PR in **Draft** and explicitly report why.

### Contract 4 — Marketplace version hygiene

1. Update [.claude-plugin/marketplace.json](../../../../.claude-plugin/marketplace.json) `metadata.description` from `"Mirage 2.0.0 for Claude Code."` to `"Mirage for Claude Code."`.
2. Add recursive validation in [scripts/validate-plugins.ts](../../../../scripts/validate-plugins.ts) and [scripts/check-docs-v2.test.ts](../../../../scripts/check-docs-v2.test.ts) rejecting any hardcoded version string matching `/\bMirage\s+v?\d+\.\d+(?:\.\d+)?\b/i` across all three root marketplace manifests ([.claude-plugin/marketplace.json](../../../../.claude-plugin/marketplace.json), [.cursor-plugin/marketplace.json](../../../../.cursor-plugin/marketplace.json), [.agents/plugins/marketplace.json](../../../../.agents/plugins/marketplace.json)).

## Alternatives considered

| Decision | Chosen option | Rejected alternative | Reason rejected |
| --- | --- | --- | --- |
| Sharing confinement across scripts | Dedicated internal `mirage/scripts/_confined.mts` with one unified `readRegularFileUtf8` helper | Keep 4 duplicated copies, or export confinement from `mirage-config.mts` | Duplication caused the FIFO/TOCTOU drift across tools; exporting from `mirage-config.mts` would needlessly couple `watch-pr.mts` and `spec-integrity.mts` to TOML config parsing. |
| Clustering key in `retro-signals.mts` | Scope-based for scoped `fix`/`revert` commits and category-based for `session-transcripts` | Keep exact `summary.toLowerCase()` matching | Distinct commits in the same scope and distinct steering corrections rarely repeat verbatim, preventing actionable `count >= 2` clusters. |
| `[git].draft_by_default = false` in `delivery.md` | Strict fail-safe behind Ready prerequisites and explicit human Ready grant | Remove `draft_by_default` from schema `version = 1` | Removing a validated key breaks existing v1 `.mirage/config.toml` files; the fail-safe preserves schema compatibility without weakening human authority. |

## Acceptance criteria

| ID | Verification and concrete scenario | Distinguishing counterexample |
| --- | --- | --- |
| `W1-01` | Run unit tests across all 4 CLI tools calling `./_confined.mts`: valid confined reads succeed; symlinks, trailing-slash symlink roots, root escapes, `nlink > 1` hard links, non-regular files, and **POSIX FIFOs** (`mkfifo`) are rejected immediately without hanging (bounded timeout) at every entry point (`mirage-config.mts` `validate` and `state-update --input`; `retro-signals.mts` `.git/config`, `.mirage/state.json`, and `--transcript-dir`; `spec-integrity.mts` `check-path` / `verify-spec` / `verify-consent`; `watch-pr.mts` `assess-transition --input`). Verify `(dev, ino)` swap rejection deterministically via a unit test hook. | Any tool hangs on a FIFO, accepts a symlink, trailing-slash symlink root, or `nlink > 1` file, ignores a symlinked `.mirage/state.json` on `--dry-run`, or diverges from its existing exit code / JSON schema. |
| `W1-02` | Run `scripts/check-plugin-v2.test.ts` and `scripts/check-cutover-v2.test.ts`: `mirage/` has strictly 30 functional files / 37 total files, `Mode`'s registry table remains at 24 linked rows (4 executable CLI tools), valid sibling `./_confined.mts` and `./mirage-config.mts` imports pass, and negative fixtures fail when a `.mts` script imports `../escape.mts`, an external package, a bare side-effect external `import "pkg"`, `require("pkg")`, a missing `./missing.mts`, `./_.mts`, a self-import, or introduces a circular import. | Validator rejects `./_confined.mts`, allows `../`, side-effect external imports, `require(...)`, `./_.mts`, missing/self/cyclic sibling imports, or miscounts files. |
| `W1-03` | Run `scripts/check-retro-signals.test.ts` (without `git` or `gh` binaries): (a) `hasGitHubRemote()` detects `github.com` through a worktree `.git` file pointing to `gitdir:` with and without `commondir`, rejects symlinked `.git` / `gitdir` / `commondir` / `config`, rejects CR/NUL in `gitdir:`/`commondir`, falls back only on `ENOENT`, and enforces `MAX_GIT_META_BYTES`; (b) multi-line TOML `[retro]` arrays parse cleanly, invalid `.mirage/config.toml` fails closed with exit `1`, `auto_detect_sources = false` without explicit `sources` skips automatic probes (while explicit `sources = ["git-history"]` and `--transcript-dir` still run); (c) `parseGitLogRecords()` / `parseGitLogOutput()` with `\x1e` + `--name-only` extracts a clean 40-hex `newestCommitSha` (no `\x1e` prefix), reports exact record count (not line count), excludes commits whose files are 100% under `exclude_paths` while retaining mixed commits and legacy single-line format, and `session-transcripts` skips excluded repo-relative files before `.slice(-20)`. | Worktree `.git` file returns `false`, `newestCommitSha` contains `\x1e`, file paths are counted as commits, invalid config silently falls back to defaults, `auto_detect_sources = false` still runs auto sources, excluded transcripts consume the 20-file cap, mixed commits are dropped, or `sets.repo` invokes `git`. |
| `W1-04` | Run `scripts/check-retro-signals.test.ts` incremental cursor, clustering, and merge tests: (a) `ci-failures` filters out `databaseId <= lastCiRunId` strictly numerically (e.g., `9` vs `100` works and `"10abc"` is rejected); (b) `session-transcripts` filters `name > lastTranscriptWatermark` and caps at the **newest 20** non-excluded files (`.slice(-20)`); (c) distinct `fix(auth): token expired` and `fix(auth): refresh loop` cluster to `count: 2` under `scope:auth`, distinct `repeated-steering` transcript entries cluster to `count: 2`, `fix(ci)` remains `count: 2`, and cluster `summary` tracks the newest `lastSeenAt`; (d) `--update-state` merges with prior `state.json` signals (including legacy entries lacking `critical` and `layer`: sum `count`, OR `critical`, union `refs` <= 10, cap 200), `collect` stdout returns the effective merged view in both normal and `--dry-run` modes, and `--dry-run` performs zero writes. | Lexicographic CI run ID comparison drops run `100`, `"10abc"` parses as `10`, oldest 20 transcripts are chosen, distinct `fix(auth)` commits stay at `count: 1`, legacy state entries crash merge, `--update-state` drops prior signals, or `--dry-run` writes `state.json`. |
| `W1-05` | Run `scripts/check-mirage-config.test.ts`: with custom `[specs].dir = "rfcs"` and `[forge].pr_template = ".github/PR.md"`, `inspectRepo()` returns `effectiveSpecsDir: "rfcs"`, `effectivePrTemplate: ".github/PR.md"`, and accurate existence checks under `files`; symlinked custom target, symlinked parent directory (e.g. `docs/sym/specs`), and unreadable/symlinked `--root` fail closed without following symlinks. | `inspect` still checks only hardcoded `docs/specs` or `.github/pull_request_template.md`, crashes on missing `--root`, or accepts a symlinked custom dir/parent/template. |
| `W1-06` | Run `scripts/check-plugin-v2.test.ts` and `scripts/check-procedures-v2.test.ts` structural and negative assertions: `mode/SKILL.md` and `procedures/design.md` consult `.mirage/config.toml` `[specs]` with fallback `docs/specs/YYYY/MM/YYYY-MM-DD-subject.md` and non-English confirmation; `procedures/delivery.md` consults `[git].default_branch`, `[git].draft_by_default`, `[forge].pr_template`, and `[forge].merge_method` and forces Draft when Ready prerequisites or explicit human Ready authorization are absent; no backticked `/` paths appear in `mirage/procedures/*.md`. | Any target file omits `.mirage/config.toml` wiring, loses `AC-09.1`'s fallback path, fails `procedures/` `unsafe path` check, or lets `draft_by_default = false` bypass Ready prerequisites or human Ready consent. |
| `W1-07` | Run `scripts/validate-plugins.ts` and `scripts/check-docs-v2.test.ts`: `.claude-plugin/marketplace.json` contains `"Mirage for Claude Code."` with zero version number; negative fixtures mutating temporary copies inject `"Mirage 3.0.0"`, `"Mirage v3.0"`, or `"Mirage 2.0.0"` into each of the three root marketplace manifests and fail `validatePlugins()`. | Hardcoded version string remains or passes validation in any root marketplace manifest. |
| `W1-08` | Run `bun run check:types`, `bun run check:docs` (`0 problems`), `bun run check`, and `dagger check` across Bun `1.5.0`, Node `>= 24.3.0`, and Node `26` with fixed `verifyCommonJsAncestor()` placing the copied `mirage/` package inside `<dir>/cjs-ancestor/` (under `{"type": "commonjs"}`) and invoking all 4 CLI tools with tool-appropriate read-only subcommands: zero failures, zero skipped suites, zero `git` dependency in `sets.repo`. | Any tool fails under a genuine CommonJS ancestor on Node 24/26 or Bun `1.5.0`, docs report broken links/anchors, or any CI/Dagger lane fails. |

## Risks and rollback

- **Risk — Relative `./*.mts` imports under CommonJS ancestor packages:** Node 24/26 and Bun `1.5.0` execute `mirage/scripts/*.mts` without a `package.json` inside `mirage/`. Previously `verifyCommonJsAncestor()` did not actually place `scriptPath` beneath the CommonJS `package.json`. **Mitigation:** `.mts` enforces ESM module semantics in Node and Bun, and `W1-08` fixes `verifyCommonJsAncestor()` to verify all 4 tools truly beneath `{"type": "commonjs"}` across Node 24 and Node 26.
- **Risk — Existing `.mirage/state.json` schema compatibility during merge:** Older state files might lack `critical` or `layer` fields or carry legacy exact-summary IDs. **Mitigation:** Default missing `critical` to `false` and missing `layer` via `routeToInversePyramid(category, retroConfig.layers)`; preserve existing entries cleanly without throwing; keep `MAX_SIGNALS = 200`.
- **Risk — Stricter failure on malformed `.mirage/config.toml` or symlinked `.mirage/state.json` during `retro-signals.mts`:** Previously ignored syntax errors or unsafe state files will now fail closed with exit `1`. **Mitigation:** Matches `mirage-config.mts` fail-closed contract; absent config/state files continue to use safe defaults.
- **Rollback:** Revert the single Wave 1 implementation PR cleanly to restore the 29-functional / 36-file layout without affecting historical specs, manifest versions, or `CHANGELOG.md`.

## Review status

**Ready for approval (0 blockers).** Human specification approval and implementation authorization are pending.

- **`TRCW-R1`** — Fresh read-only `Independent Reviewer` (`research` subagent, session `6ead88f0-4813-4b08-8c58-f0adc99c389d`). 31/31 entries covered (`30` present `READ_FULL`, `1` confirmed absent). Raised 4 blockers (`TRCW-R1-H01` import regex rejecting `./_confined.mts`; `TRCW-R1-H02` `collectSignals()` `\x1e`/commit-count parsing bug; `TRCW-R1-H03` unmanifested `scripts/test-suite-inventory.ts`; `TRCW-R1-M01` `verifyCommonJsAncestor()` wrong directory and hardcoded `"validate"`) plus non-blocking precision findings (`M02`–`M05`, `L01`–`L03`, `N01`). All resolved in `TRCW-R2`.
- **`TRCW-R2`** — Fresh read-only `Independent Reviewer` (`research` subagent, session `fb628506-230a-405f-9013-dd15d0a2ac52`), base `efa7497950aaf4e0355432fd5ccdf9daac1d2629`. 39/39 entries covered (`38` present `READ_FULL`, `1` confirmed absent), zero omissions, zero hash drift verified before and after review. Verdict: **Ready for approval (0 blockers)**.
- **Non-blocking implementation reminders from `TRCW-R2`:**
  - `TRCW-R2-M01`: In `retro-signals.mts`, pre-check `.mirage/config.toml` with `checkConfinedPath(canonicalRoot, configPath, "create")` before calling `readConfinedFileUtf8` so an absent `.mirage/` directory falls back to defaults instead of returning `ok: false`.
  - `TRCW-R2-M02`: Normalize `root` and `transcriptDir` via `resolve(...)` before `lstatSync` in `collectSignals()`, and guard `hasGit` against symlinks and special files (`!isSymbolicLink() && (isDirectory() || (isFile() && nlink === 1))`).
  - `TRCW-R2-L01`: In `hasGitHubRemote()`, return `false` on any `lstatSync(<gitdir>/commondir)` error other than `ENOENT` or on symlink/non-regular/`nlink !== 1`.
  - `TRCW-R2-L02`: Keep one consistent error/return contract for `_confined.mts` readers (preserving `input_confinement_failed` vs `malformed_input_json` in `watch-pr.mts`), and choose one explicit field name in `inspectRepo()` for custom-path confinement errors.
  - `TRCW-R2-L03`: Include the `./_.mts` negative fixture in `scripts/check-plugin-v2.test.ts`; call `realpathSync(transcriptDir)` before `relative(canonicalRoot, ...)` for `exclude_paths`; list `_confined.mts` visibly in `docs/05-how-mirage-works.md`; decide whether `verifyCommonJsAncestor()` covers `bun` in addition to `node24`/`node26`; consider a larger `maxBuffer` for `git log --name-only`; inspect `mirage/README.md` during implementation in case it states `29 functional files`.
- **Review limits:** Documentary review only over the 39 frozen `0o444` snapshot entries; no product tests, `bun`, `node`, `dagger`, `git`, or live client sessions (`Codex`, `Claude Code`, `Cursor`, `Antigravity`) were executed. Files outside the 39-entry manifest (including `.mirage/config.toml`, `mirage/README.md`, `.dagger/src/index.ts`, and `tests/scenarios.md`) were not read in `TRCW-R2`.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `211a71122ad81316b909d778ec065a7ec6317e903af0aab8fc19180ed01c38b8`
- Manifest SHA-256: `f8cfc5fc8291405e92b3eea14e0e1af731cfdc1740fbe02f5e15feeda3e595cc`

```text
docs/specs/2026/12/2026-12-30-tool-reliability-and-config-wiring.md body 211a71122ad81316b909d778ec065a7ec6317e903af0aab8fc19180ed01c38b8
docs/specs/2026/12/2026-12-23-mirage-2.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a
docs/specs/2026/12/2026-12-25-mirage-2-watch-pr.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 38ab79f5675472d1feda27b02f7d46d1f7380ed8a9fa0526ad0884d30eb9f5c6
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
docs/specs/2026/12/2026-12-28-shape-skill.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 1ea394f9edba41f013ce89a2506f18bc90e17dfe108b3df137fd0299586ae689
docs/specs/2026/12/2026-12-28-simplify-documentation.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
docs/specs/2026/12/2026-12-29-native-typescript-and-ci-unification.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 2c5c51972edc7b5125e28ee1fe2f98643d48af4d364e976288c83c3420dd83ec
docs/specs/2026/12/2026-12-29-automated-micro-releases.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 5648d9c173378a65c8236619efbd7abc5218565dbdac431cf2f913986cc8ac61
mirage/scripts/mirage-config.mts efa7497950aaf4e0355432fd5ccdf9daac1d2629 ba15246090fc6882079b50b8d9cb427e5499a87378c8cf570dc78582e785446b
mirage/scripts/retro-signals.mts efa7497950aaf4e0355432fd5ccdf9daac1d2629 e089917789aa56da8db1c744690aa8a4f4b20a9ccdcb4aee9b86fcdf7cc2394e
mirage/scripts/spec-integrity.mts efa7497950aaf4e0355432fd5ccdf9daac1d2629 e8bde58b4a251a0c5ac3a26d8e0ff4bd20565e958c88e989ee8276950f2d00de
mirage/scripts/watch-pr.mts efa7497950aaf4e0355432fd5ccdf9daac1d2629 4073b2d15073c56b994533d115169cd1d405b5c4f078c679a6b70048ce4322ba
mirage/skills/mode/SKILL.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 ca05c3d03d5cfe57a5b8a541873d770a90f6c378d76652115eb1250e2398795b
mirage/procedures/design.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 30d79a525db276c8d223bf377de179a1b26b653e69362d2e74a4038147541bcb
mirage/procedures/delivery.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 00c82db3f0883b8f96831fb4b9472048fb5fefb39b9704538e153f8bf3cdb138
.claude-plugin/marketplace.json efa7497950aaf4e0355432fd5ccdf9daac1d2629 b9d49cfba257e823b7deafcebd505b09f8370c7678373ec187706a9ac94ba327
.cursor-plugin/marketplace.json efa7497950aaf4e0355432fd5ccdf9daac1d2629 2d2ffa2f3fdbdecd8696b7a75216a9c85800d5d14c89548a28b53f4c307105a5
.agents/plugins/marketplace.json efa7497950aaf4e0355432fd5ccdf9daac1d2629 a851e36006d0936a244d5779d4446336e33ca20375275d9d18eb9a085e4181cd
tsconfig.mirage.json efa7497950aaf4e0355432fd5ccdf9daac1d2629 5dcb80dcb06f180a998fa858b71aae8824bda135915a747e24bd04e86d90faa2
scripts/validate-plugins.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 5af2286705214941ccf161bb1a0930fe521c8b075f978674011587a1f0fce93b
scripts/check-plugin-v2.test.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 7b749d4f30bab219a37c711a48b742d692bf39637117276c792b3244679e5617
scripts/check-cutover-v2.test.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 3101778dd2fa48814cdca52e061ca9b910d969b1efe63e8dd7d3a3092ed27922
scripts/check-docs-v2.test.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 6a73764dff2356f1b14550eeb687a1f6671f1dad0456ab471be9580fba4c38ff
scripts/check-mirage-config.test.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 8aaaf7834f206af5131324903a62402693781d0570fb31ccaed842e34f1c63e0
scripts/check-retro-signals.test.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 dd8d841d4de700760a550636d6c175f79503c9a5b6aa247f50268619f947effe
scripts/check-procedures-v2.test.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 bf91e1a82f7dc3b8d3ff0475dfd5f9edfec3b44b9488289704db4e501976a4fd
scripts/check-tool-runtime.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 8b7e036029fb2262febe5b1e0938f0d3e1ca8bffbcb20c037b0f58a2c412adce
scripts/test-suite-inventory.ts efa7497950aaf4e0355432fd5ccdf9daac1d2629 a70817704279ca7d075db605b32f6d8f4b4a511a31c85de4d200bb75213c458f
scripts/test-suite-inventory.json efa7497950aaf4e0355432fd5ccdf9daac1d2629 092ccbd174b70f357fd129fbb97ea6227e18e540129f33441751326739d33bfe
docs/README.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 2a7434f5c5271a0d1cd16129a39d63138dc57a6d153547c644329b5e370e98b9
docs/05-how-mirage-works.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 ad5cee6b5ff04c03575def8eebb66e3f1c7c5e50458b8e223db75111c40b19c1
docs/06-reference.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 930c24bf359130e287c6e0bda7e2c16df6d0df25f814db8b9457208335772c3d
docs/07-contributing.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 46abfb44d5ccd19f9674f743276eec5a9c381cdc8b2b808eb182203d5cc50b37
AGENTS.md efa7497950aaf4e0355432fd5ccdf9daac1d2629 be5e35da77ed8eec3c8420e0c122bf995dc0f79d4d5ea6d823d06a9085363eb0
mirage/scripts/_confined.mts efa7497950aaf4e0355432fd5ccdf9daac1d2629 absent
```
