# Mirage — Wave 3: Multi-Client Verification, Target-Repo Guardrails, Degraded GitLab Support, and Marketplace Intake

**Base:** `23d058002affb9655cf256c0a9184affea1adb25` (stacked on Wave 2 [PR #69](https://github.com/Acrazie/mirage/pull/69), branch `feat/wave-2-spec-helpers-and-daily-ux`, which stacks on Wave 1 [PR #68](https://github.com/Acrazie/mirage/pull/68)). Implementation will run on a new branch stacked on `feat/wave-2-spec-helpers-and-daily-ux` and rebase onto `main` after PR #68 and PR #69 merge.

**Language:** Plain English per Mirage specification conventions and `.mirage/config.toml` (`[specs].language = "en"`). Interactive conversation and approval summary remain in French.

## Problem

1. **Unrecorded live multi-client CLI packaging checks and `Reviewer` isolation reality:** Locally installed CLIs (`agy 1.6.6`, `codex-cli 0.179.0`, `claude 2.1.358`) are not verified by a single reproducible script, `cursor` is absent locally, and neither [tests/scenarios.md](../../../../tests/scenarios.md) nor [docs/06-reference.md](../../../../docs/06-reference.md) / [docs/08-verification.md](../../../../docs/08-verification.md) records a candid 4-client truth table covering the three `Reviewer` isolation channels (direct writes, external connectors, hooks/shell).
2. **Generic target-repo guardrail guidance in `Setup`:** Lot C in [mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md) mentions lightweight hooks without naming concrete, opt-in, portable Inverse Pyramid guardrails, and `mirage-config.mts inspect` does not report guardrail readiness (`commit-msg`, `pre-push`, `pre-commit`, hooks-tool configs, and `.mirage/state.json` gitignore status).
3. **Dishonest degraded `gitlab` and `none` forge handling:** `mirage-config.mts` validates `[forge].provider = "gitlab" | "none"`, yet `inspect` omits `effectiveForgeProvider` and `.gitlab/merge_request_templates` detection, `retro-signals.mts` hardcodes GitHub and reports `"no github remote"` even when `[forge].provider` is explicitly `"gitlab"` or `"none"`, and [mirage/procedures/delivery.md](../../../../mirage/procedures/delivery.md) / [mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md) do not spell out the honest degraded workflow.
4. **Incomplete marketplace intake metadata:** [mirage/.cursor-plugin/plugin.json](../../../../mirage/.cursor-plugin/plugin.json) lacks `publisher`, `category`, `keywords`, and `tags`; [mirage/plugin.json](../../../../mirage/plugin.json) and [mirage/.claude-plugin/plugin.json](../../../../mirage/.claude-plugin/plugin.json) lack `keywords`; [.cursor-plugin/marketplace.json](../../../../.cursor-plugin/marketplace.json) lacks `metadata.description`; and [mirage/README.md](../../../../mirage/README.md) lacks the one-step Claude Code install command flagged as advice by `claude plugin validate .`.

## Prior decisions

| Specification | Relevant decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) | Single-source four-client plugin, zero external dependencies, read-only defaults, explicit human authority, and independent review/verification. | Preserved | Wave 3 keeps all global architecture, authority, and independence invariants intact. |
| [Plugin](2026-12-24-mirage-2-plugin.md) | Five explicit public skills, four executable CLI tools, portable 3-key frontmatter, package-relative links, and zero runtime hooks inside the plugin. | Preserved | Zero new skills, zero new CLI tools, zero runtime hooks in `mirage/`, and inventory stays strictly **30 functional / 37 total files**. |
| [Procedures](2026-12-24-mirage-2-procedures.md) | `Delivery` workflow, Draft by default, automation checks, and explicit human merge authority. | Extended | `delivery.md` explicitly documents honest degraded `gitlab` and `none` flows while preserving all GitHub safety and `W1-06` invariants. |
| [References and Roles](2026-12-24-mirage-2-references-roles.md) | `reviewer.md` three-channel read-only isolation rule and invalidation on uncertain isolation. | Preserved | Wave 3 documents per-client enforcement reality honestly in `tests/scenarios.md`, `docs/06-reference.md`, and `docs/08-verification.md` without weakening `reviewer.md`. |
| [Distribution](2026-12-25-mirage-2-distribution.md) | Four native manifests, three root marketplaces, logo parity, dynamic Codex cache discovery, and schema validation in `scripts/validate-plugins.ts`. | Extended | Adds optional schema-valid intake metadata (`publisher`, `category`, `keywords`, `tags`, `.cursor-plugin/marketplace.json` `metadata.description`), Claude install line in `mirage/README.md`, and validator assertions without bumping `version`. `verify-clients-live.ts` discovers Codex's actual cache root dynamically without deriving it solely from `version`. |
| [Watch PR](2026-12-25-mirage-2-watch-pr.md) | Read-only `watch-pr.mts` scoped strictly to GitHub.com via `gh`. | Preserved | No untested `glab` wrapper is added (`glab` is absent locally); `gitlab` and `none` degrade honestly with manual MR/pipeline checks. |
| [Repo Setup and Retro](2026-12-28-repo-setup-and-retro.md) | `mirage-config.mts`, `retro-signals.mts`, single-repo `setup` Lot A–D, and Inverse Pyramid routing. | Extended | `inspect` adds `effectiveForgeProvider`, `.gitlab/merge_request_templates`, and `dxGuardrails` (inspecting raw TOML before `DEFAULT_CONFIG` merge); `retro-signals.mts` honors explicit/inferred `gitlab` and `none`; `setup` Lot C enumerates 4 concrete opt-in guardrails. |
| [Native TypeScript and CI Unification](2026-12-29-native-typescript-and-ci-unification.md) | Four CLI tools in `sets.tools`, 2 Bun lockfiles, 6 exact pinned `devDependencies`, `git`-free `sets.repo`, and zero changes to `package.json`. | Preserved | `scripts/verify-clients-live.ts` is standalone non-CI (not in `sets.repo`, zero `package.json` edit); all unit tests remain `git`-free. |
| [Automated Micro-Releases](2026-12-29-automated-micro-releases.md) | Only `.github/workflows/release.yml` bumps manifest versions and updates `CHANGELOG.md`. | Preserved | Implementation PR does not edit any manifest `version` or `CHANGELOG.md`. |
| [Wave 1 Tool Reliability and Config Wiring](2026-12-30-tool-reliability-and-config-wiring.md) | Shared `_confined.mts`, worktree `.git` pointer parsing (CRLF line endings accepted; embedded `\r`/`\0` in trimmed values rejected), and `.mirage/config.toml` wiring. | Extended | Extracts confined remote host detection into `detectGitRemoteHost` in `mirage-config.mts` (preserving exact Wave 1 `.trim()` + embedded `\r`/`\0` rules) and extends config wiring to `[forge].provider`. |
| [Wave 2 Spec Helpers and Daily UX](2026-12-30-spec-helpers-and-daily-ux.md) | `freeze-batch`, `verify-batch`, `scan-specs`, `stat-identity`, micro-spec profile, and 5-file byte budget `< 38,902` (currently `29,257` bytes). | Preserved | All Wave 2 helpers remain intact and the combined 5-file size (`mode`, `shape`, `setup`, `retro`, `design`) stays strictly `< 38,902` bytes. |

Search scope: all 43 specifications under `docs/specs/2026/12/` were scanned via `spec-integrity.mts scan-specs` at base `23d058002affb9655cf256c0a9184affea1adb25` (`complete: true`, `unsafeEntries: []`); the 32 remaining specs (historical 2026-12-17 through 2026-12-21 records plus `engineering`, `validators`, `dagger-ci`, `cutover-release`, `docs-migration`, `package-logo`, `pr-workflow-improvements`, `simplify-documentation`, `specification-language-and-prior-decisions`, `client-plugin-update`, `mirage-repo-setup`, and `shape-skill`) introduce no conflicting contracts for Wave 3.

## Scope and non-goals

This specification defines **Wave 3** (final wave of the three-wave roadmap), stacked on Wave 2 ([PR #69](https://github.com/Acrazie/mirage/pull/69), `23d058002affb9655cf256c0a9184affea1adb25`):

- **In scope:** Confined Git remote host detection + honest degraded `gitlab`/`none` support, 4 opt-in portable Inverse Pyramid target-repo guardrails via `setup` + `dxGuardrails` inspection, standalone non-CI live CLI packaging proof (`scripts/verify-clients-live.ts`) + honest 4-client `Reviewer` isolation truth table, and schema-valid marketplace intake metadata + validator checks + install/intake docs.
- **Non-goals:**
  - Zero new files under `mirage/` (inventory stays strictly **30 functional / 37 total files**, **5 skills**, **4 CLI tools**).
  - Zero plugin manifest `version` bumps and zero `CHANGELOG.md` edits.
  - Zero edits to `package.json`, `bun.lock`, `.dagger/bun.lock`, `tsconfig.json`, `tsconfig.mirage.json`, `mirage/roles/reviewer.md`, `mirage/roles/verifier.md`, or `mirage/scripts/watch-pr.mts`.
  - Zero runtime hooks bundled inside `mirage/`.
  - Zero untested `glab` CLI wrapper (`glab` is absent locally).
  - Zero paid/authenticated live LLM skill turns (`Cursor` and live LLM skill turns remain explicitly `Unverified`).

## Contracts and exact changes

### Contract 1 — Confined Git remote host detection and degraded `gitlab`/`none` support

1. **`detectGitRemoteHost(canonicalRoot: string): "github" | "gitlab" | "other" | null` in [mirage/scripts/mirage-config.mts](../../../../mirage/scripts/mirage-config.mts):**
   - Inspect `.git` strictly with `lstatSync` and `readRegularFileUtf8(..., MAX_GIT_META_BYTES)` (max `1 MiB`, zero `git` binary calls so `sets.repo` stays `git`-free).
   - Handle both normal `.git/config` directories and worktree `.git` pointer files (`gitdir:` + optional `commondir`). Preserve Wave 1's exact `.git` safety rules (`retro-signals.mts`): reject symlinks, `nlink !== 1`, and embedded `\r` or `\0` inside the **trimmed** `gitdir:` / `commondir` path values, while accepting normal CRLF (`\r\n`) line endings (preserving `scripts/check-retro-signals.test.ts:133-134`).
   - Parse `[remote "<name>"]` sections in Git config:
     - Strip `#` and `;` inline comments outside quotes.
     - Read both `url =` and `pushurl =` values (trimmed, unquoted if wrapped in `"..."`).
     - Extract lowercased hostname (stripping trailing `.` and optional port) from `https://`, `http://`, `ssh://`, `git://` URLs (including bracketed IPv6 hosts) and SCP-like `[user@]host:path` syntax.
     - Classify hostname: `github.com` → `"github"`; `gitlab.com` or hostname starting with `gitlab.` (e.g. self-hosted `gitlab.company.example`) → `"gitlab"`; any other host → `"other"`. Note: the `gitlab.` prefix only disables `gh run list` / defaults MR templates honestly and never grants trust or triggers outbound calls.
     - Precedence: prefer hosts extracted from `[remote "origin"]` first (`"github"` > `"gitlab"` > `"other"`); if `origin` has no recognized URLs, apply the same precedence across all remaining remotes; if no remote URL exists or `.git` is missing/unreadable/unsafe, return `null`.
   - Export `detectGitRemoteHost` (`mirage-config.mts` continues importing only `node:*` and `./_confined.mts`).
2. **`hasGitHubRemote` and `collectSignals` in [mirage/scripts/retro-signals.mts](../../../../mirage/scripts/retro-signals.mts):**
   - Keep `hasGitHubRemote(canonicalRoot)` exported and implemented as `detectGitRemoteHost(canonicalRoot) === "github"`, removing duplicate `.git`/worktree config parsing (preserves acyclic DAG `retro-signals.mts -> mirage-config.mts -> _confined.mts`).
   - Extend `RetroConfig` with `explicitForgeProvider: "github" | "gitlab" | "none" | null` (read from `[forge].provider` when explicitly present in raw parsed TOML, else `null`).
   - In `collectSignals` for `ci-failures`:
     - If `explicitForgeProvider === "none"` → `{ available: false, detail: "forge provider is none" }`.
     - Else if `explicitForgeProvider === "gitlab"` or (`explicitForgeProvider === null && hasGit && detectGitRemoteHost(canonicalRoot) === "gitlab"`) → `{ available: false, detail: "gitlab ci-failures unsupported (local sources active)" }`.
     - Else keep existing `hasGitHubRemote` + `gh run list` behavior (returning `"no github remote"` when no GitHub remote exists, preserving exact `check-tool-runtime.ts` parity).
   - `git-history` and `session-transcripts` continue working identically on `gitlab` and `none` repositories.
3. **`inspectRepo` and `detectDxTools` in [mirage/scripts/mirage-config.mts](../../../../mirage/scripts/mirage-config.mts):**
   - Add `".husky/pre-push"` to the `.husky` markers in `detectDxTools`.
   - Parse `[configPath]` **once** when present using `parseStrictToml()` before merging `DEFAULT_CONFIG`, reading raw `rawForge = isPlainObject(parsed.forge) ? parsed.forge : {}` so explicit `[forge].provider` and `[forge].pr_template` are distinguished from defaults (matching `retro-signals.mts`'s `explicitSources` pattern).
   - Compute `explicitForgeProvider`: raw `rawForge.provider` if valid config explicitly specifies `"github" | "gitlab" | "none"`, else `null`.
   - Compute `remoteHost = detectGitRemoteHost(canonicalRoot)` and `effectiveForgeProvider = explicitForgeProvider ?? (remoteHost === "github" || remoteHost === "gitlab" ? remoteHost : "none")`.
   - Compute `effectivePrTemplate`: explicit `rawForge.pr_template` if set in valid config, else `".gitlab/merge_request_templates/Default.md"` when `effectiveForgeProvider === "gitlab"`, else `".github/pull_request_template.md"`.
   - When `effectiveForgeProvider === "gitlab"`, check `.gitlab/merge_request_templates` via `checkConfinedDir` (pushing unsafe symlink/escape reasons to `confinementErrors` and setting `files[".gitlab/merge_request_templates"]`).
   - Compute `dxGuardrails` via confined `checkConfinedPath` checks (never executing hooks; appending any non-`ENOENT` confinement error such as symlinks or `nlink > 1` to `confinementErrors`):
     - `commitMsg`: `true` iff `.githooks/commit-msg` or `.husky/commit-msg` exists.
     - `prePush`: `true` iff `.githooks/pre-push` or `.husky/pre-push` exists.
     - `preCommit`: `true` iff `.githooks/pre-commit` or `.husky/pre-commit` exists.
     - `hooksToolConfigPresent`: `true` iff `normalizedConfig.dx.hooks_tool !== "none"` and `detectDxTools(canonicalRoot)` detects a non-native hooks-tool config (`hk`, `lefthook`, or `pre-commit`).
     - `stateGitignored`: boolean matching `stateGitignored.gitignored`.
   - Return `effectiveForgeProvider` and `dxGuardrails` alongside all existing fields (`check-tool-runtime.ts` `configCases` does not call `inspect`, keeping cross-engine tool parity unchanged).
4. **[mirage/procedures/delivery.md](../../../../mirage/procedures/delivery.md):**
   - Add concise degraded `gitlab` / `none` wording with strictly zero code fences and zero backticked `/` paths (preserving every `W1-06` assertion: `.mirage/config.toml`, `draft_by_default`, `default_branch`, `pr_template`, `merge_method`, `never bypasses Ready prerequisites`, `open the PR in Draft`):
     - When `forge.provider` is `gitlab` or `none`, skip `watch-pr.mts` and GitHub CLI mutations honestly (no untested `glab` calls), honor configured `pr_template` (for example a GitLab merge request template), require manual MR or pipeline verification evidence recorded by the human or CI link, and keep Draft, Ready, and merge strictly human-gated.
5. **[mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md):**
   - In Phase 1 area 7, state that when `effectiveForgeProvider` is `gitlab` or `none`, read-only GitHub `gh` audit and Lot D are skipped honestly (manual forge settings noted as `Unverified`).

### Contract 2 — Portable Inverse Pyramid target-repo guardrails via `setup`

1. In [mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md) Lot C (zero runtime hooks in `mirage/`, all `setupChecks` markers preserved, and 5-file byte total strictly `< 38,902` bytes), enumerate 4 concrete, opt-in, portable target-repo guardrails offered only when absent and never overriding an existing hooks tool:
   - **Commit-message validation:** `commit-msg` hook or linter checking repository commit conventions.
   - **Verification gate:** `pre-push` or `pre-commit` check running `[verification].check`.
   - **Protected-branch push guard:** `pre-push` check blocking direct pushes to `[git].default_branch`.
   - **State-file staging guard:** `pre-commit` check rejecting accidental staging of `.mirage/state.json`.
   - Reference `mirage-config.mts inspect` `dxGuardrails` as the read-only detector.
2. Document the 4 opt-in guardrails concisely in [docs/06-reference.md](../../../../docs/06-reference.md) (preserving the exact Antigravity table row checked by `scripts/check-docs-v2.test.ts:236`).

### Contract 3 — Live multi-client CLI verification and `Reviewer` isolation truth table

1. **Standalone non-CI script `scripts/verify-clients-live.ts`:**
   - Zero external dependencies (`node:*` only), strictly typechecked by `tsconfig.json`, NOT registered in `scripts/test-suite-inventory.json` (`sets.repo`), and zero edits to `package.json`. Invoked directly via `bun scripts/verify-clients-live.ts [--json]` or `node scripts/verify-clients-live.ts [--json]`.
   - Export pure helper `compareDirectoryFiles(sourceDir: string, cacheDir: string): { ok: boolean; filesChecked: number; mismatches: string[] }` comparing sorted relative file inventories and raw SHA-256 digests for **all 37 files** under `mirage/` (ignoring symlinks as mismatches). Covered by a negative mismatch unit test in `scripts/check-plugin-v2.test.ts`.
   - Runs real local CLI checks in disposable temp profiles (cleaned up in `finally`, never touching the user's real `$HOME`, `~/.codex`, or `~/.claude`):
     - **Antigravity (`agy`):** if present on `PATH`, runs `agy plugin validate mirage --strict --json` with a disposable `HOME` env (requiring exit `0`, zero error/warning findings, `components.skills === 5`). Marks `packaging: "Verified"` only if validation passes; `liveLlmTurns: "Unverified"`.
     - **Claude Code (`claude`):** if present on `PATH`, runs `claude plugin validate mirage` and `claude plugin validate .` with disposable `HOME` and `CLAUDE_CONFIG_DIR` env (requiring exit `0`, zero errors, and zero `"has no line that installs"` advice). Marks `packaging: "Verified"` only if both pass; `liveLlmTurns: "Unverified"`.
     - **Codex (`codex`):** if present on `PATH`, executes the isolated `CODEX_HOME` lifecycle (`codex plugin marketplace add <repoRoot>` → `codex plugin list --marketplace mirage` → `codex plugin add mirage@mirage` → discover the actual single directory under `$CODEX_HOME/plugins/cache/mirage/mirage/`, record its exact path and confirm it matches manifest `version`, then run `compareDirectoryFiles(join(repoRoot, "mirage"), discoveredCacheDir)` across **all 37 files** → `codex plugin remove mirage@mirage` → `codex plugin marketplace remove mirage`). Marks `packaging: "Verified"` only if every stage and 37-file comparison passes; `liveLlmTurns: "Unverified"`.
     - **Cursor (`cursor`):** whether absent or present as a GUI-only editor launcher on `PATH`, never launch a GUI process; report `packaging: "Unverified"` with concrete reason (`"cursor CLI not installed locally"` or `"cursor GUI binary found; no headless plugin validator verified"`), and `liveLlmTurns: "Unverified"`.
   - Exits `0` when zero installed clients fail (`Unverified` is not `Failed`), `1` if any installed client check fails. Supports `--json` emitting structured `{ revision?, clients: { antigravity, claudeCode, codex, cursor } }`.
2. **Documentation & isolation truth table:**
   - Update [tests/scenarios.md](../../../../tests/scenarios.md), [docs/06-reference.md](../../../../docs/06-reference.md), and [docs/08-verification.md](../../../../docs/08-verification.md) with:
     - **4-client `Reviewer` 3-channel isolation truth table** covering Direct writes, External connectors, and Hooks/shell:
       - `Codex`: OS/CLI sandbox (`--sandbox read-only`) documented for CLI execution; external connectors/hooks depend on profile configuration; live LLM `Reviewer` session remains `Unverified` until tested under `verify-plugin-v2-readonly.ts`.
       - `Claude Code`: Tool allowlist / permission mode (host-configured, not kernel-enforced against arbitrary shell unless sandboxed); live LLM `Reviewer` session `Unverified`.
       - `Antigravity`: `research` subagent declares `run_command` and lazy MCP tools and does **not** enforce 3-channel isolation at the host/kernel level; it provides host-policy compliance disclosure plus parent post-hoc `freeze-batch` / `verify-batch` hash-drift checks only (which cannot detect transient create+delete writes or external MCP/network mutations).
       - `Cursor`: `Unverified` (no headless plugin validator verified locally).
     - Exact Wave 3 CLI packaging verification outcomes recorded during implementation (never fabricating `Verified` for `Cursor` or live LLM turns).

### Contract 4 — Marketplace intake metadata and validators

Empirically pre-verified against local validators in a disposable `/private/tmp` copy of `mirage/`: adding `"keywords"` to `mirage/plugin.json` and `mirage/.claude-plugin/plugin.json` (plus Cursor metadata fields to `mirage/.cursor-plugin/plugin.json`) passes both `agy plugin validate --strict --json` (`agy 1.6.6`, exit `0`, zero warnings/errors, `skills: 5`) and `claude plugin validate` (`claude 2.1.358`, exit `0`, zero errors).

1. **Manifests and catalogs (strictly zero `version` edits and zero `CHANGELOG.md` edits):**
   - [mirage/.cursor-plugin/plugin.json](../../../../mirage/.cursor-plugin/plugin.json): add `"publisher": "Acrazie"`, `"category": "Developer Tools"`, `"keywords": ["workflow", "specification", "code-review", "verification", "git"]`, and `"tags": ["workflow", "spec-driven", "review", "verification"]`.
   - [.cursor-plugin/marketplace.json](../../../../.cursor-plugin/marketplace.json): add `"metadata": { "description": "Mirage for Cursor." }`.
   - [mirage/plugin.json](../../../../mirage/plugin.json) and [mirage/.claude-plugin/plugin.json](../../../../mirage/.claude-plugin/plugin.json): add `"keywords": ["workflow", "specification", "code-review", "verification", "git"]`.
   - Keep `mirage/.codex-plugin/plugin.json` and `.agents/plugins/marketplace.json` unchanged.
2. **[mirage/README.md](../../../../mirage/README.md):**
   - Add one concise install section including `/plugin install mirage --marketplace Acrazie/mirage` (strictly zero `https?://` URLs, single `# Mirage` H1, zero forbidden words, non-empty section, trailing LF) so `claude plugin validate .` produces zero missing-install-line advice.
3. **[scripts/validate-plugins.ts](../../../../scripts/validate-plugins.ts):**
   - Assert non-empty lowercase `keywords` array (`/^[a-z0-9-]+$/`) on `mirage/plugin.json`, `mirage/.cursor-plugin/plugin.json`, and `mirage/.claude-plugin/plugin.json`.
   - Assert non-empty `publisher` and `category` strings and non-empty lowercase `tags` array on `mirage/.cursor-plugin/plugin.json`.
   - Assert non-empty `metadata.description` string on both `.claude-plugin/marketplace.json` and `.cursor-plugin/marketplace.json`.
   - Run `assertNoHardcodedMirageVersion` on all 3 root marketplaces **and** all 4 plugin manifests (skipping only the strict SemVer `version` key).
4. **[docs/07-contributing.md](../../../../docs/07-contributing.md):**
   - Add concise **Marketplace Intake** checklist referencing `bun run validate:plugins`, `agy plugin validate mirage --strict`, `claude plugin validate .`, isolated `codex` marketplace lifecycle, and `bun scripts/verify-clients-live.ts`.

### Contract 5 — Regression tests (strictly `git`-free for containerized `repoChecks`)

- **[scripts/check-mirage-config.test.ts](../../../../scripts/check-mirage-config.test.ts):**
  - Test `detectGitRemoteHost` for normal `.git/config` (GitHub HTTPS/SSH, GitLab HTTPS/SSH/self-hosted `gitlab.corp.example`, `url` vs `pushurl`, comments, `origin` precedence, other host, missing remotes), worktree `.git` pointer + `commondir` (including CRLF `\r\n` accepted and embedded `\r`/`\0` rejected), and symlink/`nlink > 1` rejection.
  - Test `inspectRepo` for explicit `forge.provider = "gitlab" | "none"`, inferred GitLab remote, `.gitlab/merge_request_templates` detection and symlink rejection, raw-TOML explicit `pr_template` vs default `.gitlab/merge_request_templates/Default.md`, and `dxGuardrails` booleans (`commitMsg`, `prePush`, `preCommit`, `hooksToolConfigPresent`, `stateGitignored`, plus `.husky/pre-push` and `[dx].hooks_tool = "none"`).
- **[scripts/check-retro-signals.test.ts](../../../../scripts/check-retro-signals.test.ts):**
  - Test `collectSignals` for explicit `[forge].provider = "gitlab"` (`gitlab ci-failures unsupported (local sources active)`), explicit `[forge].provider = "none"` (`forge provider is none`), inferred GitLab remote, and preserved GitHub behavior (`no github remote` when unset with no GitHub remote). Preserve existing CRLF worktree assertion (`lines 133-134`).
- **[scripts/check-plugin-v2.test.ts](../../../../scripts/check-plugin-v2.test.ts):**
  - Assert Wave 3 markers: `delivery.md` degraded `gitlab`/`none` guidance (zero backticked `/` paths), `setup/SKILL.md` 4 concrete Lot C guardrails, 5-file byte total still `< 38,902` bytes, `compareDirectoryFiles` mismatch negative check (from `scripts/verify-clients-live.ts`), and `validatePlugins` negative fixtures (missing `keywords`, missing `.cursor-plugin/marketplace.json` `metadata.description`, hardcoded version in `.cursor-plugin/marketplace.json` and plugin manifest description, missing `publisher`/`category`/`tags` in `.cursor-plugin/plugin.json`).

## Alternatives considered

| Decision | Chosen option | Rejected alternative | Reason rejected |
| --- | --- | --- | --- |
| Live multi-client verification | Local CLI packaging/discovery/cache checks (`agy`, `codex`, `claude`) + honest 4-client isolation table | Running paid LLM skill turns inside tests | Consumes token quota, depends on user auth, and is non-reproducible across machines. |
| `gitlab` support depth | Honest degraded mode in `mirage-config.mts`, `retro-signals.mts`, `delivery.md`, `setup/SKILL.md` (no `glab` wrapper) | Implementing a `glab` wrapper inside `watch-pr.mts` | `glab` is absent locally; shipping an untested forge wrapper violates verification discipline. |
| Marketplace intake metadata | Schema-valid optional fields in manifests + `.cursor-plugin/marketplace.json` + Claude README line + validator guards | Docs-only checklist without manifest fields | Leaves known official intake gaps unresolved despite existing JSON schema support and empirically green local validators. |
| Script invocation for `verify-clients-live.ts` | Standalone `bun scripts/verify-clients-live.ts` (zero `package.json` edit) | Adding an npm script in `package.json` | Preserves zero-churn `package.json` and `bun.lock` invariants across Waves 1–3. |
| Shared remote host detection | Export `detectGitRemoteHost` from `mirage-config.mts`, reuse in `retro-signals.mts` | Duplicate `.git/config` parsing in both scripts | Eliminates divergence while preserving the acyclic DAG `retro-signals.mts -> mirage-config.mts -> _confined.mts`. |

## Acceptance criteria

| ID | Verification and concrete scenario | Distinguishing counterexample |
| --- | --- | --- |
| `W3-01` | Run `scripts/check-mirage-config.test.ts` testing `detectGitRemoteHost` and `inspectRepo`: (a) detects `github`, `gitlab` (incl. self-hosted `gitlab.*`), `other`, and `null` across normal `.git/config` (incl. `pushurl`, comments, `origin` precedence) and worktree `.git` + `commondir` without invoking `git`; (b) accepts CRLF `\r\n` worktree `.git` files while rejecting symlinked, hard-linked (`nlink > 1`), and embedded `\r`/`\0` pointer values; (c) distinguishes raw explicit `[forge]` keys from defaults, computes `effectiveForgeProvider`, defaults `effectivePrTemplate` to `.gitlab/merge_request_templates/Default.md` when `gitlab` has no explicit override, checks `.gitlab/merge_request_templates` with confinement, and reports accurate `dxGuardrails` (`commitMsg`, `prePush`, `preCommit`, `hooksToolConfigPresent`, `stateGitignored`). | Invokes `git`, breaks CRLF worktree `.git` compatibility, misclassifies `gitlab.corp.example` as `"other"`, sets `commitMsg`/`prePush` true solely because a formatter config exists, follows a symlinked `.gitlab/merge_request_templates`, ignores worktree `commondir`, or confuses default `pr_template` with explicit override. |
| `W3-02` | Run `scripts/check-retro-signals.test.ts` testing `collectSignals`: (a) explicit `[forge].provider = "gitlab"` and inferred GitLab remote report `ci-failures.available: false` with `"gitlab ci-failures unsupported (local sources active)"`; (b) explicit `[forge].provider = "none"` reports `"forge provider is none"`; (c) unset provider with no remote still reports `"no github remote"`; (d) `git-history`, `session-transcripts`, and CRLF worktree test (`lines 133-134`) keep passing. | Reports `"no github remote"` on an explicit `gitlab` or `none` config, invokes `gh` against a GitLab repo, breaks existing CRLF worktree test, or breaks `check-tool-runtime.ts` parity. |
| `W3-03` | Run `scripts/check-plugin-v2.test.ts` and measure byte counts: `delivery.md` explicitly documents degraded `gitlab`/`none` behavior (zero backticked `/` paths, `W1-06` intact); `setup/SKILL.md` Lot C enumerates all 4 opt-in guardrails and references `dxGuardrails`; combined 5-file total (`mode`, `shape`, `setup`, `retro`, `design`) remains strictly **`< 38,902` bytes**; `mirage/` remains strictly **30 functional / 37 total files**. | Drops any `W1-06`/`setupChecks` marker, introduces backticked `/` paths in `delivery.md`, adds runtime hooks to `mirage/`, or pushes 5-file total `>= 38,902` bytes. |
| `W3-04` | Run `bun scripts/verify-clients-live.ts --json` locally and unit-test `compareDirectoryFiles`: `agy`, `claude`, and `codex` execute real isolated packaging/validation/cache checks (Codex dynamically discovers cache dir and compares all 37 files) and return `packaging: "Verified"`; `cursor` reports `packaging: "Unverified"` without launching a GUI; all 4 clients report `liveLlmTurns: "Unverified"`. Real user `$HOME`, `~/.codex`, and `~/.claude` remain untouched and temp profiles are cleaned up. `compareDirectoryFiles` rejects a 1-byte mismatch. | Fabricates `Verified` for `cursor` or untested LLM turns, launches Cursor GUI, mutates user config dirs, leaks temp homes, compares fewer than 37 Codex cache files, or misses a byte mismatch. |
| `W3-05` | Check `tests/scenarios.md`, `docs/06-reference.md`, `docs/07-contributing.md`, and `docs/08-verification.md`: include the 4-client `Reviewer` 3-channel isolation truth table (explicitly stating Antigravity does not enforce 3-channel isolation at host/kernel level and post-hoc hashes cannot detect transient writes or MCP/network mutations), the 4 opt-in guardrails, degraded `gitlab`/`none` docs, Marketplace Intake checklist, and exact Wave 3 CLI verification outcomes (preserving `docs/06-reference.md`'s Antigravity table row). | Claims host/kernel-enforced 3-channel isolation on Antigravity, claims `Cursor` verified, or breaks any doc link/heading anchor/`check-docs-v2.test.ts` row. |
| `W3-06` | Run `bun run validate:plugins`, `agy plugin validate mirage --strict --json`, `claude plugin validate .`, and `scripts/check-plugin-v2.test.ts`: all pass with 0 errors and 0 warnings (no missing-install-line advice); negative fixtures reject missing `keywords`, missing `.cursor-plugin/marketplace.json` `metadata.description`, missing Cursor `publisher`/`category`/`tags`, and hardcoded Mirage versions in catalogs or plugin manifests. | `agy --strict` emits a warning/error, `claude plugin validate .` still warns about missing install line, `mirage/README.md` introduces `https?://` or extra H1, or negative fixtures pass. |
| `W3-07` | Inspect `git diff --name-only 23d058002affb9655cf256c0a9184affea1adb25..HEAD` and manifest `version` fields: zero edits to any manifest **`version`** field (allowed Contract 4 intake metadata keys only), `CHANGELOG.md`, `package.json`, `bun.lock`, `.dagger/bun.lock`, `tsconfig.json`, `tsconfig.mirage.json`, `mirage/roles/reviewer.md`, `mirage/roles/verifier.md`, `mirage/scripts/watch-pr.mts`, or historical specs. | Any forbidden `version` bump, changelog edit, lockfile change, role change, or historical spec edit appears in diff. |
| `W3-08` | Run `bun run check:types`, `bun run check:docs` (`0 problems`), `bun run check` (`git`-free `sets.repo`), and `dagger check` across all 4 lanes (plus uncached `dagger call ci-evidence`): zero failures, zero skipped suites, `parityIssues: []` across `bun`, `node24`, and `node26`. | Any type error, broken doc link/anchor, test failure, parity drift, or Dagger lane failure. |

## Risks and rollback

- **Risk — Automated minor release on merge to `main`:** Merging `feat:` changes touching `mirage/` into `main` triggers an automated minor release via `.github/workflows/release.yml` (preserved per `2026-12-29-automated-micro-releases.md`; no manual `version` bump or `CHANGELOG.md` edit in Wave 3 PR).
- **Risk — Local CLI packaging checks depend on installed client versions:** **Mitigation:** Keep `scripts/verify-clients-live.ts` outside CI (`sets.repo`) and record exact CLI versions (`agy 1.6.6`, `codex-cli 0.179.0`, `claude 2.1.358`) alongside `Unverified` for `Cursor` and live LLM turns.
- **Risk — Stacked PR rebase chain (PR #68 → PR #69 → Wave 3):** **Mitigation:** Keep Wave 3 isolated on its own branch stacked on `feat/wave-2-spec-helpers-and-daily-ux`; rebase sequentially onto `main` after #68 and #69 merge.
- **Rollback:** Revert the single Wave 3 PR cleanly without touching Waves 1–2, manifest versions, or `CHANGELOG.md`.

## Review status

- Verdict: `Ready for approval (0 blockers)`
- Body SHA-256: `4a9750993a7d40bcbeb24dbf30393273101707e9bf7767f76811c6620bd83b96`
- Manifest SHA-256: `868884a7b30ba49881dee329e89db86b2f9009126ef8026a026c6f6fbea5d1f4`
- Base revision: `23d058002affb9655cf256c0a9184affea1adb25`
- Coverage: `46/46` manifest entries (`45` `READ_FULL`, `1` `ABSENT_VERIFIED`: `scripts/verify-clients-live.ts`, `0` omitted).
- Zero drift verified before and after `W3-R2` via `spec-integrity.mts verify-batch`.

### Review rounds

1. **`W3-R1` (`ae7d48e3-5221-48ee-93b4-eea5d493ad95`):** `Not ready for approval (2 blockers)` (`W3-R1-B1` CRLF `.git` pointer rule vs Wave 1, `W3-R1-B2` `keywords` fallback contradiction, plus non-blocking `W3-R1-M1`–`M4` and `L1`–`L4`). All resolved in `W3-R2`.
2. **`W3-R2` (`4612dca5-a0b8-49df-9744-96bbc928abde`, fresh session):** `Ready for approval (0 blockers)`, confirming resolution of every `W3-R1` finding across all 46 entries with zero new blocking findings.

### Non-blocking implementation reminders (`W3-R2`)

- **`W3-R2-L1`:** In `scripts/verify-clients-live.ts`, verify Codex cache version parity via cached manifest contents and log the discovered cache directory name rather than requiring the directory name itself to equal SemVer `version`.
- **`W3-R2-L2`:** Guard `scripts/verify-clients-live.ts`'s CLI entry point so importing `compareDirectoryFiles` in `scripts/check-plugin-v2.test.ts` has zero side effects; reject symlinks/non-regular files and assert `filesChecked === 37` for the Codex cache check.
- **`W3-R2-L3`:** Apply `/^[a-z0-9-]+$/` consistently to both `keywords` and `tags` in `scripts/validate-plugins.ts`.
- **`W3-R2-L4`:** Surface non-`ENOENT` confinement errors from `detectDxTools` in `confinementErrors` alongside the 6 hook files; clean up unused helpers in `mirage/scripts/retro-signals.mts` after delegating `hasGitHubRemote` to `detectGitRemoteHost`.
- **`W3-R2-L5`:** In `detectGitRemoteHost`, match `[remote "<name>"]` and `url`/`pushurl` case-insensitively, ignore `[url "..."]` `insteadOf`, and preserve Wave 1's `ENOENT`-only fallback from `<commonDir>/config` to `<gitdir>/config`.

### Review limits and isolation

- Documentary review exclusively over the 46 frozen entries (`45` `0o444` files + `1` verified absent) at `23d058002affb9655cf256c0a9184affea1adb25`; no tests, builds, `bun`, `node`, `dagger`, `agy`, `claude`, `codex`, or live clients were executed during design review.
- Host isolation note: Antigravity's `research` subagent declares `run_command`, `search_web`, and lazy MCP tools (not kernel-blocked by the host); effective read-only compliance was maintained via policy with zero writes, zero live-repo reads, zero network/MCP calls, and read-only inspection scoped strictly to `/private/tmp/mirage-review-W3-R2/`.

```text
docs/specs/2026/12/2026-12-30-multi-client-gitlab-and-intake.md body 4a9750993a7d40bcbeb24dbf30393273101707e9bf7767f76811c6620bd83b96
docs/specs/2026/12/2026-12-23-mirage-2.md 23d058002affb9655cf256c0a9184affea1adb25 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md 23d058002affb9655cf256c0a9184affea1adb25 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md 23d058002affb9655cf256c0a9184affea1adb25 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md 23d058002affb9655cf256c0a9184affea1adb25 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-25-mirage-2-distribution.md 23d058002affb9655cf256c0a9184affea1adb25 1384ee26affdab0e4d18927c92a914e9f04ae0e557c89f0441ac499bda85f03f
docs/specs/2026/12/2026-12-25-mirage-2-watch-pr.md 23d058002affb9655cf256c0a9184affea1adb25 38ab79f5675472d1feda27b02f7d46d1f7380ed8a9fa0526ad0884d30eb9f5c6
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md 23d058002affb9655cf256c0a9184affea1adb25 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
docs/specs/2026/12/2026-12-29-native-typescript-and-ci-unification.md 23d058002affb9655cf256c0a9184affea1adb25 2c5c51972edc7b5125e28ee1fe2f98643d48af4d364e976288c83c3420dd83ec
docs/specs/2026/12/2026-12-29-automated-micro-releases.md 23d058002affb9655cf256c0a9184affea1adb25 5648d9c173378a65c8236619efbd7abc5218565dbdac431cf2f913986cc8ac61
docs/specs/2026/12/2026-12-30-tool-reliability-and-config-wiring.md 23d058002affb9655cf256c0a9184affea1adb25 6fe3cd59c19e855c96f302d23b85db82fccd5807de8de743a4b811601e9ca393
docs/specs/2026/12/2026-12-30-spec-helpers-and-daily-ux.md 23d058002affb9655cf256c0a9184affea1adb25 51f3d5f14eb3afddc4960cc48f6d40c2b203c0eb17ec3b5dccc5e52fbdf5264f
mirage/scripts/_confined.mts 23d058002affb9655cf256c0a9184affea1adb25 01f620f960f43e062f648a1c442ee667f06aa45633f4e47cd882a59365df28d8
mirage/scripts/mirage-config.mts 23d058002affb9655cf256c0a9184affea1adb25 3699371919ad149522624e14bcac15dfbe54f9dfd0b5826192a8f1fec31896c3
mirage/scripts/retro-signals.mts 23d058002affb9655cf256c0a9184affea1adb25 7c1072201fe98d2de59fc5c419e5b8c6639b08ab0bc1f2ae039518cbfa010108
mirage/scripts/watch-pr.mts 23d058002affb9655cf256c0a9184affea1adb25 48fd45a4e0d1ce103021b099001f6bd8b53b9b06c4a87f8f8606a71c03fed3a0
mirage/procedures/delivery.md 23d058002affb9655cf256c0a9184affea1adb25 259b515d4da4cac22bf6fc0ed496a9d2b39ed9121dcd0bf08a6de40165c37e2c
mirage/procedures/design.md 23d058002affb9655cf256c0a9184affea1adb25 b24272b68cc48177d665009cf8719aaf9a8d0a425c4b27f8f81e90d6e465e14a
mirage/skills/mode/SKILL.md 23d058002affb9655cf256c0a9184affea1adb25 b26981938479a8ac013e8319cef9bb41feec1f88f2cefa3394e18b9b8f70dcfb
mirage/skills/shape/SKILL.md 23d058002affb9655cf256c0a9184affea1adb25 701ba79b124e49695927a20ef58b5db9db118e5e01621706cba31a3c9a0defbd
mirage/skills/setup/SKILL.md 23d058002affb9655cf256c0a9184affea1adb25 47641b61a68d2fb5be8400e445428a90e3fcaee0a152a24b621d3d86faa4bac5
mirage/skills/retro/SKILL.md 23d058002affb9655cf256c0a9184affea1adb25 b9603ae4a5f5db10a8c6ea3a06c3ad2af21d29e403ec2a953359cbbed79144c0
mirage/roles/reviewer.md 23d058002affb9655cf256c0a9184affea1adb25 10e696c4a8e597ab7e810f4dc751775cf7c6d6ffc9b2c9188e2b3d1992df7151
mirage/plugin.json 23d058002affb9655cf256c0a9184affea1adb25 84e75c89e5a50da771e89c060fb48f784bca9b01f29398224f4b6fcd3b4e3064
mirage/.cursor-plugin/plugin.json 23d058002affb9655cf256c0a9184affea1adb25 9d13994b62108e36f3a8f34a88d150bc775e53cf73b60dd45117274d645acfa0
mirage/.claude-plugin/plugin.json 23d058002affb9655cf256c0a9184affea1adb25 65056d5a75fede384636335495b18405d41130243f72a150f10e5053b95a1abf
mirage/.codex-plugin/plugin.json 23d058002affb9655cf256c0a9184affea1adb25 b7c8182e38c591fe04be3672acb0e1b0692a0c8eade4c32b54c0373d1fd72eb5
mirage/README.md 23d058002affb9655cf256c0a9184affea1adb25 4ae052cebf0eb51f3b88c7b446d7a99ff716ada93c043c3af829a1d45d521638
.cursor-plugin/marketplace.json 23d058002affb9655cf256c0a9184affea1adb25 2d2ffa2f3fdbdecd8696b7a75216a9c85800d5d14c89548a28b53f4c307105a5
.claude-plugin/marketplace.json 23d058002affb9655cf256c0a9184affea1adb25 3b5611588513ae18c0c14fca76b506bc797bc57f8205e070b043c2169ffdb505
.agents/plugins/marketplace.json 23d058002affb9655cf256c0a9184affea1adb25 a851e36006d0936a244d5779d4446336e33ca20375275d9d18eb9a085e4181cd
schemas/plugin.schema.json 23d058002affb9655cf256c0a9184affea1adb25 31db124b1c7e43c22abb13ebf7e7c74556482e480fd492b80638d815c85b96b1
schemas/marketplace.schema.json 23d058002affb9655cf256c0a9184affea1adb25 50c85058bf329588401fd2fc93180a574fa64abbb6c2606400febfb6f4d094e8
scripts/validate-plugins.ts 23d058002affb9655cf256c0a9184affea1adb25 84d27043bf02306a8056e5b399a07c9e191eb6388207bcb4f29b4f882d1ac3b1
scripts/check-mirage-config.test.ts 23d058002affb9655cf256c0a9184affea1adb25 10d852add0da5a8cd06fb0d67df45b53ddd9f2bc713f8c29836472344c69b6db
scripts/check-retro-signals.test.ts 23d058002affb9655cf256c0a9184affea1adb25 17a46a1fae3712e2491545927ba0766a4317d359b0c238695e45129ca355cfa9
scripts/check-plugin-v2.test.ts 23d058002affb9655cf256c0a9184affea1adb25 a85f2cf0850cd91c0931c4e31c62a205930dd8b3ef04569b43ef64015065762a
scripts/check-docs-v2.test.ts 23d058002affb9655cf256c0a9184affea1adb25 1a8c727fb711885880b3f35a773b94df12a47bf9fdbee4ec3f1b6c672fd79f76
scripts/check-cutover-v2.test.ts 23d058002affb9655cf256c0a9184affea1adb25 ea696f683f3222d9eb778e977205d01b859ed5a677c7c312d30f60f76a9a23ce
scripts/check-tool-runtime.ts 23d058002affb9655cf256c0a9184affea1adb25 90dba536178784a551f6385398cc134ca59d66d36101e53285cf52a6f0c32ed5
scripts/test-suite-inventory.json 23d058002affb9655cf256c0a9184affea1adb25 a510ec0e501c4974dcc27fa4d7e1fe88ac54d09fa611ae0722b5a1897bc932d6
tests/scenarios.md 23d058002affb9655cf256c0a9184affea1adb25 216d164cc0890cd8493d1cb38a7b259191f4b0833cb7c7346e61d369e3ceda15
docs/06-reference.md 23d058002affb9655cf256c0a9184affea1adb25 930c24bf359130e287c6e0bda7e2c16df6d0df25f814db8b9457208335772c3d
docs/07-contributing.md 23d058002affb9655cf256c0a9184affea1adb25 06a0ef0a09341070c949ebad14b952ddefbbf402718325f0173b7f47ece55a5a
docs/08-verification.md 23d058002affb9655cf256c0a9184affea1adb25 35fd8e758f9f6c335e14bc8e74c2f0ac722b1e0102adef3804cc86be8eea07ff
scripts/verify-clients-live.ts 23d058002affb9655cf256c0a9184affea1adb25 absent
```
