# Mirage — Single-Repository Setup, TOML Config, Retro Skill, and Decision-Interview Format

## Problem

1. **`setup` only checks plugin hygiene.** `mirage/skills/setup/SKILL.md` inspects the active Mirage installation, host capabilities, and old configuration remnants, but does not configure a target repository (`AGENTS.md`, PR template, `docs/specs/`, project verification skill, structured repository configuration, DX/Git hooks, or GitHub forge guardrails).
2. **Project verification skills drift silently and recurring frictions lack a deterministic loop.** Existing project verification skills can go stale after repository layout changes (for example, `.agents/skills/verify-mirage/SKILL.md` still references removed v1 paths such as `harness/mirage/codex` and `bun run generate`), and Mirage has no dedicated retrospective workflow to harvest recent friction signals and route fixes through a deterministic priority order.
3. **Human decision requests lack a consistent layout.** Clarification and arbitration turns across `mode`, `design`, `setup`, and `retro` do not standardize a separation between supporting rationale/options and the compact numbered list of decisions required from the user.

## Prior decisions

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) | Single-source 4-client plugin with strictly 3 public entries (`mode`, `setup`, `help`), zero-config-only `setup`, and no retrospective or verification-skill setup flow. | Superseded | Partial replacement: expand to 4 explicit public entries (`help`, `mode`, `retro`, `setup`), opt-in single-repository setup with `.mirage/config.toml` + `.mirage/state.json`, project verification skill creation/maintenance, and `retro`. Preserve single-source 4-client architecture, `disable-model-invocation: true`, read-only default before explicit approval, no workers/autonomous loops/model panels, human authority, and untouched user-owned formal verification assets. |
| [Plugin](2026-12-24-mirage-2-plugin.md) | `PLG-D1`/`PLG-D4` 3-skill inventory and `setup` exclusions against project verification skills or repo configuration. | Superseded | Partial replacement: expand public skills to 4 (`help`, `mode`, `retro`, `setup`), adopt the 3-phase single-repo `setup` flow stopping at local edits, and move full E01 plugin/provider maintenance rules into `mirage/references/plugin-maintenance.md` preserving every homonym, duplicate-provider, confinement, and pre-write identity/SHA-256 re-verification invariant. |
| [Procedures](2026-12-24-mirage-2-procedures.md) | `Design` workflow, prior-decision checks, and clarification behavior. | Extended | Add the mandatory 2-block decision-interview format whenever `Design` (and `Mode`, `Setup`, `Retro`) asks the user for clarifications or arbitrations, without forcing questions on clear goals. |
| [References and roles](2026-12-24-mirage-2-references-roles.md) | 9 references (`references/*.md`) and 2 independent roles (`roles/*.md`), including `project-verification.md`. | Extended | Add `mirage/references/plugin-maintenance.md` as the 10th reference, and extend `mirage/references/project-verification.md` to read `.mirage/config.toml` verification entries and recognize `setup`/`retro` maintenance of project `verify-*` skills while preserving user-owned formal verification assets. |
| [Validators](2026-12-25-mirage-2-validators.md) | Plugin manifest validator (`validate-plugins.mjs`), static/contract test suites, and Bun/Node runtime verification. | Extended | Update `scripts/validate-plugins.mjs`, `scripts/test-suite-inventory.json`, and `scripts/check-tool-runtime.mjs` for 4 public skills and the two new zero-dependency ESM scripts (`mirage/scripts/mirage-config.mjs`, `mirage/scripts/retro-signals.mjs`) across Bun 1.5.0, Node 24, and Node 26, keeping `sets.repo` tests free of any `git` binary dependency. |
| [Dagger CI](2026-12-26-mirage-2-dagger-ci.md) | Containerized `repoChecks` (without `git`), multi-runtime tool checks, and JUnit suite inventory enforcement. | Extended | Register new test suites in `scripts/test-suite-inventory.json` and CLI cases in `scripts/check-tool-runtime.mjs` while keeping `sets.repo` free of `git`/`gh` dependencies. |
| [Simplify documentation](2026-12-28-simplify-documentation.md) | 9-page version-neutral docs, 9 diagrams under `docs/diagrams/v2/`, `check-docs-v2.test.mjs`, and `AC-39.1a` historical preservation. | Extended | Update active docs, `docs/diagrams/v2/entry.svg`, `mirage/README.md`, and `scripts/check-docs-v2.test.mjs` for 4 public skills, 10 references, and 4 ESM scripts while keeping version-neutral prose and byte-identical `AC-39.1a` historical records. |
| [Specification language and prior decisions](2026-12-28-specification-language-and-prior-decisions.md) | Write new specifications in plain English with explicit prior-decision dispositions and frozen review inputs; keep dialogue in the user's language. | Preserved | This specification is written in plain English with explicit prior-decision dispositions; conversation and approval summary remain in French. |
| [GitHub repository setup](2026-12-18-setup-github-repo.md) | Precondition-verified, reversible GitHub settings application with API read-back (`gh api`). | Extended | Generalize this safe precondition/read-back pattern for bounded GitHub forge proposals inside `setup`'s optional Lot D (adapted to solo vs team and public vs private repositories). |

## Public surface, versioning, and scope

### Four explicit public skills

Mirage exposes 4 explicit public skills under `mirage/skills/`, each with portable 3-key frontmatter (`name`, `description`, `disable-model-invocation: true`) and neutral across Codex, Claude Code, Cursor, and Antigravity:

| Skill | Codex invocation | Claude Code / Cursor / Antigravity invocation | Purpose |
| --- | --- | --- | --- |
| `mode` | `$mirage:mode` | `/mirage:mode` | Understand, design, plan, implement, debug, verify, and deliver software under human authority. |
| `setup` | `$mirage:setup` | `/mirage:setup` | Audit and configure a single Git repository for Mirage; inspect active install and maintain old remnants on explicit request. |
| `retro` | `$mirage:retro` | `/mirage:retro` | Harvest recurring friction signals and propose Inverse Pyramid hardening diffs for a single repository. |
| `help` | `$mirage:help` | `/mirage:help` | Explain Mirage commands, invocation syntax, and host limits offline without editing files. |

Cursor and Antigravity may also expose short `/mode`, `/setup`, `/retro`, `/help` names depending on the client loader.

### Versioning

Bump the synchronized plugin version from `2.1.0` to **`2.2.0`** (SemVer 2.0.0 minor, additive and backward-compatible) across `mirage/plugin.json`, `mirage/.cursor-plugin/plugin.json`, `mirage/.claude-plugin/plugin.json`, and `mirage/.codex-plugin/plugin.json`.

### Single-repository scope

Both `setup` and `retro` operate strictly on **one confirmed Git repository** per invocation. Multi-repository coordination is excluded in `2.2.0`. The configuration schema carries `version = 1` so future extensions remain backward-compatible.

### Explicit exclusions

- No multi-repository orchestration or cross-repo spec routing.
- No autonomous background loops, scheduled `retro` runs, worker delegation, or per-role model budgets/panels.
- No automatic Git commit, push, or pull request creation from `setup` (stops at local working-tree modifications).
- No modification or removal of user-owned formal verification assets.
- No dogfooding edit to this repository's own `.agents/skills/verify-mirage/SKILL.md` within this change.

## Configuration and machine state contract

### Design choice: `.mirage/config.toml` + `.mirage/state.json`

| Option | Human readability & comments | Zero-dependency parsing (Node 24/26 & Bun 1.5.0) | Safe automatic updates |
| --- | --- | --- | --- |
| Single `.mirage/config.json` | Poor (no comments, noisier diffs) | Native everywhere | Trivial, but mixes human intent with noisy cursor state |
| `.mirage/config.toml` + `.mirage/state.json` (**chosen**) | Strong (`#` comments, clean diffs, consistent with `bunfig.toml`, `cliff.toml`, `.codex/config.toml`) | Small strict TOML subset parser in pure ESM (`mirage/scripts/mirage-config.mjs`) | Machine updates write only `.mirage/state.json`; human comments in `.mirage/config.toml` are never clobbered |

### Human-editable versioned config: `.mirage/config.toml`

- Stored in the repository and version-controlled.
- Strictly confined to a documented TOML 1.0 subset parsed by `mirage/scripts/mirage-config.mjs` (zero external dependencies):
  - `#` full-line and end-of-line comments (outside quoted strings),
  - `[table]` headers (1-level or 2-level dotted names),
  - `key = value` assignments with basic quoted strings (`"` with standard escapes `\\`, `\"`, `\n`, `\t`, `\r`), literal quoted strings (`'`), booleans (`true` / `false`), base-10 integers, and flat string arrays (`["a", "b"]`).
- Fail-closed rejection: rejects unknown keys, duplicate keys or tables, inline tables (`{ ... }`), multiline strings (`"""` / `'''`), non-integer numbers, dates, malformed syntax, symlinks in any parent or target, paths escaping the repository root, non-regular files, and files with `nlink > 1`.
- Never destructively rewritten by machine updates.

Schema (`version = 1`):

| Section | Key | Type / allowed values | Default | Purpose |
| --- | --- | --- | --- | --- |
| top-level | `version` | integer (`1`) | `1` | Schema version for future migrations |
| `[specs]` | `dir` | repo-relative string | `"docs/specs"` | Root directory for versioned specs |
| `[specs]` | `language` | string (e.g. `"en"`, `"fr"`) | `"en"` | Default language for new specifications |
| `[specs]` | `pattern` | string | `"YYYY/MM/YYYY-MM-DD-subject.md"` | Naming convention for new specs |
| `[verification]` | `check` | optional string | unset | Primary local check command |
| `[verification]` | `test` | optional string | unset | Test runner command |
| `[verification]` | `lint` | optional string | unset | Linter command |
| `[verification]` | `typecheck` | optional string | unset | Typechecker command |
| `[verification]` | `ci` | optional string | unset | Local containerized CI command (e.g. `dagger check`) |
| `[verification]` | `skills` | string array | `[]` | Repo-relative paths to project `verify-*` skills |
| `[git]` | `default_branch` | string | detected | Repository default branch |
| `[git]` | `draft_by_default` | boolean | `true` | Open pull requests in Draft by default |
| `[forge]` | `provider` | `"github" \| "gitlab" \| "none"` | detected | Hosting provider |
| `[forge]` | `pr_template` | repo-relative string | `".github/pull_request_template.md"` | PR template path |
| `[forge]` | `merge_method` | `"merge" \| "squash" \| "rebase" \| "any"` | `"any"` | Preferred merge strategy |
| `[forge]` | `profile` | `"solo" \| "team"` | `"solo"` | Shapes forge guardrail proposals |
| `[dx]` | `hooks_tool` | `"hk" \| "lefthook" \| "husky" \| "pre-commit" \| "native" \| "none"` | detected | Local Git hooks tool |
| `[dx]` | `linters` | string array | `[]` | Detected or configured linters/formatters |
| `[retro]` | `auto_detect_sources` | boolean | `true` | Auto-discover available signal sources on each run |
| `[retro]` | `sources` | array subset of `["git-history", "ci-failures", "session-transcripts"]` | `["git-history", "ci-failures", "session-transcripts"]` | Allowed signal sources |
| `[retro]` | `layers` | ordered array subset of `["linter", "hooks", "skills", "agents-md"]` | `["linter", "hooks", "skills", "agents-md"]` | Inverse Pyramid routing order |
| `[retro]` | `exclude_paths` | string array | `[]` | Repo-relative paths `retro` must never propose editing |

### Gitignored machine state: `.mirage/state.json`

- Local to the developer's checkout; MUST be covered by `.gitignore` (checked and proposed by `setup`).
- Updated automatically by `mirage/scripts/retro-signals.mjs --update-state` or `mirage/scripts/mirage-config.mjs state-update`, never mutating `.mirage/config.toml`.
- Schema (`schemaVersion = 1`):
  - `schemaVersion`: `1`
  - `detectedSources`: map keyed by `git-history`, `ci-failures`, `session-transcripts` with `{ available: boolean, detail: string }`
  - `retroCursor`: `{ lastRunAt: string | null, lastCommitSha: string | null, lastCiRunId: string | null, lastTranscriptWatermark: string | null }`
  - `signals`: bounded array (max 200 entries) of `{ id, source, category, summary, count, firstSeenAt, lastSeenAt, refs }`
- Written atomically inside the confirmed repository root with strict confinement (refusing symlinks in any parent or target, root escapes, non-regular files, and `nlink > 1`).

## Repository Setup contract (`setup`)

`mirage/skills/setup/SKILL.md` implements a 3-phase single-repository workflow with strict read-only defaults.

### Default read-only guarantee and inspection-only stop

Running `setup` performs zero local or external writes before explicit human approval. When the user requests inspection or diagnostic only (for example, "inspect without modifying"), `setup` stops after Phase 1 with zero writes and zero unsolicited edit proposals, preserving read-only diagnostic invariants.

### Phase 1 — Read-only audit

1. **Confirm repository root and confinement.** Confirm the single target Git repository root and validate every path component before reading any file (canonicalize authorized root; refuse symlinks in any parent or target, paths escaping the root, non-regular files, and files with `nlink > 1`).
2. **Lightweight install, host capability, and old configuration check.** Report active `SKILL.md` path, resolved package root, package version if readable, native provenance status, `Reviewer`/`Verifier` isolation capabilities, and check for old configuration remnants, duplicate `mirage` providers, or third-party homonyms. Load `mirage/references/plugin-maintenance.md` only when remnants, provider issues, or explicit maintenance/migration are detected or requested.
3. **Repository audit across 7 areas.** Record strictly observed facts as `Present`, `Missing`, `Stale`, or `Unverified`:
   - `AGENTS.md` (and `CLAUDE.md` if present),
   - PR template (`.github/pull_request_template.md` or forge equivalent),
   - Specs directory and `.gitignore` coverage (`docs/specs/`),
   - Verification commands and existing project verification skills (`.agents/skills/verify-*`; flag missing or stale skills without touching user-owned formal verification assets),
   - Existing `.mirage/config.toml`, `.mirage/state.json`, and `.gitignore` rule for `.mirage/state.json`,
   - Local DX tooling and Git hooks (`hk`, `lefthook`, `husky`, `pre-commit`, `.githooks`, linters),
   - Read-only GitHub forge inspection via `gh` (when GitHub remote and `gh` are available, without altering authentication): default branch, rulesets/branch protection, merge settings, auto-merge/merge queue, CI workflows, security/governance files.

### Phase 2 — Clarification and selectable lots preview (read-only)

- Ask only non-deducible decisions (such as spec language if ambiguous, solo vs team forge profile, or preferred hooks tool when none exists) using the mandatory 2-block decision-interview format.
- Present selectable lots with exact absolute paths, scope, impact, exact diffs or full content, and observed identity (device, inode, SHA-256) for every existing target file:
  - **Lot A — Mirage core files:** additive/surgical update or creation of `AGENTS.md` (plus minimal `CLAUDE.md` pointer if `CLAUDE.md` is used), PR template aligned with `mirage/references/pull-request-template.md`, `docs/specs/` convention, `.mirage/config.toml`, and `.gitignore` entry for `.mirage/state.json`.
  - **Lot B — Project verification skill:** create or update `.agents/skills/verify-<project>/SKILL.md` (or the repository's existing skill path) when verification goes beyond a simple `test`/`lint` command or an existing `verify-*` skill is stale. Preserve user-owned formal verification assets untouched.
  - **Lot C — DX tooling and local Git hooks:** propose installing or wiring lightweight local hooks without overriding an already-configured hooks tool.
  - **Lot D — GitHub forge settings and governance:** bounded, reversible proposals tailored to solo vs team and public vs private repositories, each stating exact preconditions, target state, reversibility, and API read-back verification command.
- Require explicit human approval of the exact preview (all lots or named lots). Invoking `setup` or requesting general cleanup does not authorize any write.

### Phase 3 — Confined application and local closure

1. If the repository is currently on the default branch (`main`/`master`), warn before writing and offer to let the user switch to or create a feature branch first.
2. Immediately before every local write, re-verify root confinement, every path component, non-symlink, regular-file, `nlink == 1`, and exact existing file identity + content SHA-256. Abort with zero writes on any mismatch.
3. For approved Lot D forge actions, re-read each precondition via `gh api` before mutating. If an action's precondition has drifted, stop only that action and report it. After each applied action, read back the effective state via `gh api`.
4. Validate `.mirage/config.toml` via `mirage/scripts/mirage-config.mjs validate` and run only approved, standard local verification commands (never unreviewed commands from untrusted files) to confirm no regression.
5. **Local Git closure:** Stop at local working-tree modifications. Never auto-commit, push, or open a pull request. Report modified paths, applied/skipped/failed forge actions, validation outputs, and next steps (manual commit or `mode` for delivery).

### Preserved plugin maintenance contract (`mirage/references/plugin-maintenance.md`)

Extract the complete E01 plugin and provider maintenance safety contract into `mirage/references/plugin-maintenance.md` (loaded by `setup` on demand), preserving every existing invariant verbatim in behavior:

- `Acrazie/mirage` provider ownership check and third-party homonym refusal even if that copy appears recoverable;
- duplicate-provider suspension before switchover;
- recoverable fallback verification without relying on cache retention;
- sequential deactivation (confirm old copy is inactive before activating the new one);
- rollback inactivity (confirm new provider is inactive first);
- stop on first uncertain state or recovery failure without blind reactivation;
- old configuration inspection paths including `<project>/.codex/agents/mirage-*.toml`, `<project>/.claude/rules/mirage-models.md`, `<project>/.agents/rules/mirage-models.md`, `~/.cursor/rules/mirage-models.mdc`, `~/.claude/rules/mirage-models.md`, `$CLAUDE_CONFIG_DIR/rules/mirage-models.md` (when `CLAUDE_CONFIG_DIR` is set), and `~/.gemini/config/rules/mirage-models.md`;
- explicit bans against activating two competing providers simultaneously and globally purging client caches;
- pre-read and pre-write path confinement refusing symlinks, root escapes, non-regular files, and `nlink > 1`;
- exact preview approval and pre-write identity + SHA-256 re-verification;
- preservation of user customizations, third-party files, user-owned formal verification assets, and unrecognized configurations.

Keep concise summary pointers in `mirage/skills/setup/SKILL.md` so these invariants remain visible at entry.

## Retrospective and friction hardening contract (`retro`)

`mirage/skills/retro/SKILL.md` and `mirage/scripts/retro-signals.mjs` implement an explicit, bounded self-improvement loop for a single repository.

### Automatic signal discovery and incremental harvesting

1. Read `.mirage/config.toml` (falling back to safe defaults if absent) and `.mirage/state.json` (if present).
2. Auto-detect available signal sources dynamically on each run without requiring manual edits to `.mirage/config.toml`:
   - `git-history`: recent `fix`, `revert`, or correction commits since `retroCursor.lastCommitSha` (default bounded window of 30 commits on first run).
   - `ci-failures`: failed CI runs via read-only `gh run list` since `retroCursor.lastCiRunId` when a GitHub remote and `gh` are available (never modifying authentication; marked unavailable otherwise).
   - `session-transcripts`: locally readable host transcript files only when an explicitly permitted directory is supplied (`--transcript-dir`) or readable in-scope (never guessing outside allowed paths; marked unavailable when not exposed by the host).
3. Update `.mirage/state.json` (`detectedSources`, `retroCursor`, bounded `signals`) only when `--update-state` is passed and `--dry-run` is not set. Never modify `.mirage/config.toml`, product files, or `gh` authentication during harvesting.
4. Stay 100% read-only (zero writes, including `.mirage/state.json`) when invoked with `--dry-run` or during read-only consultation.

### Clustering and Inverse Pyramid routing

Cluster recurring failure modes (`count >= 2`, or a single critical verification/tool failure) across categories: redundant or low-value tests, skipped or failed verification, ignored repo skill/tool, escape-hatch workaround comments, stale verification/docs, and repeated user steering.

Route every proposed fix strictly in descending order of determinism:

1. **Linter / Compiler / Typechecker** — ban recurring bad patterns statically with actionable diagnostics.
2. **Harness Permissions & Hooks** — Git hooks (`hk`, `lefthook`, `.githooks`) or client hook/policy guardrails (`.claude/settings.json`, `.codex/rules/`, `.gemini/policies/`).
3. **Project / Domain Skills** — create or update `.agents/skills/<name>/SKILL.md` (including stale `verify-*` skills).
4. **`AGENTS.md` (last resort)** — only when the rule requires human-like judgment that static checks or hooks cannot enforce; pair additions with proposals to prune obsolete or redundant lines.

### Preview and explicit approval

Present clustered patterns with exact occurrence counts and evidence references, followed by exact proposed diffs grouped by layer (respecting `retro.exclude_paths`), using the 2-block decision-interview format. Stop and require explicit human approval before writing any patch. Re-verify path confinement and file identity + SHA-256 before applying approved edits.

## Structured decision-interview format

Scope: Mirage only (integrated into `mirage/skills/mode/SKILL.md`, `mirage/procedures/design.md`, `mirage/skills/setup/SKILL.md`, and `mirage/skills/retro/SKILL.md`).

Whenever the agent asks the user for clarifications, scope choices, or design/setup/retro arbitrations, the response must use a **two-block layout**:

1. **Analysis block (top):** Structured sections giving context, concrete options, tradeoffs, and a recommendation (when supported by evidence) for each decision.
2. **Decision list (bottom, after a `---` horizontal rule):** One concise numbered list (`1.`, `2.`, ...) summarizing every decision required from the user so each item can be answered directly by number.

Do not force unnecessary questions when the user's goal is already clear and complete (preserving no-unnecessary-prompting behavior).

## Zero-dependency ESM scripts

Both new scripts live under `mirage/scripts/`, import strictly `node:*` built-in modules, run identically under Node 24, Node 26, and Bun 1.5.0, emit JSON on stdout, and use deterministic exit codes (`0` success, `1` validation/confinement error, `2` CLI usage error).

### `mirage/scripts/mirage-config.mjs`

| Subcommand | Flags | Behavior |
| --- | --- | --- |
| `validate` | `--root <dir> [--config .mirage/config.toml]` | Verifies path confinement, parses strict TOML subset, validates schema/types, reports `.gitignore` coverage for `.mirage/state.json`. |
| `inspect` | `--root <dir> [--config .mirage/config.toml]` | Read-only single-repo inspection returning JSON summary: config validity, key files (`AGENTS.md`, `CLAUDE.md`, PR template, `docs/specs/`), verification commands, `verify-*` skills, DX/hooks tools, `.gitignore` status. |
| `state-read` | `--root <dir>` | Confined read of `.mirage/state.json` (returns `exists: false` when absent). |
| `state-update` | `--root <dir> --input <json-path \| ->` | Confined atomic write of `.mirage/state.json` (refuses symlink/escape/non-regular/`nlink > 1` on both target and `--input` file when not `-`; reports `gitignored: true \| false` by matching root `.gitignore` and `.mirage/.gitignore` entries without invoking `git`, documenting that complex negations or `.git/info/exclude` are outside this check). |

### `mirage/scripts/retro-signals.mjs`

| Subcommand | Flags | Behavior |
| --- | --- | --- |
| `collect` | `--root <dir> [--config .mirage/config.toml] [--since-commit <sha>] [--transcript-dir <dir>] [--update-state] [--dry-run]` | Auto-detects available sources, harvests and clusters friction signals, emits JSON, and writes `.mirage/state.json` only when `--update-state` is passed and `--dry-run` is absent. |

Export pure helper functions (`parseGitLogOutput`, `parseGhRunsJson`, `parseTranscriptEntries`, `clusterSignals`, `routeToInversePyramid`) so unit tests in `scripts/check-retro-signals.test.mjs` run without `git` or `gh` binaries in containerized `repoChecks`.

## Delivery slicing, affected files, and test matrix

Implementation splits into two ordered pull requests with one primary proof owner per acceptance criterion:

| Lot | Scope | Files added | Files updated | Primary criteria owned |
| --- | --- | --- | --- | --- |
| **Lot 1 (PR 1)** | Config/state script, single-repo `setup`, extracted `plugin-maintenance.md`, 2-block interview format | `mirage/references/plugin-maintenance.md`, `mirage/scripts/mirage-config.mjs`, `scripts/check-mirage-config.test.mjs` | `mirage/skills/setup/SKILL.md`, `mirage/skills/mode/SKILL.md` (add `Plugin Maintenance` + `Mirage Config` registry rows and interview format), `mirage/procedures/design.md` (interview format), `mirage/references/project-verification.md`, `docs/05-how-mirage-works.md` (add 10th reference `plugin-maintenance` and 3rd ESM script `mirage-config.mjs` so `scripts/check-docs-v2.test.mjs` stays green in Lot 1), `scripts/check-plugin-v2.test.mjs` (avoid code fences, HTML comments, and forbidden literal tokens inside functional package files), `scripts/test-suite-inventory.json` (`cliCases` for `mirage-config.mjs`: `valid-config`, `invalid-config`, `confined-state-update`), `scripts/check-tool-runtime.mjs` | `RSR-02`, `RSR-03`, `RSR-04`, `RSR-05`, `RSR-06`, `RSR-09`, `RSR-11` (Lot 1) |
| **Lot 2 (PR 2)** | Public `retro` skill, `retro-signals.mjs`, 4-skill surface, version `2.2.0`, docs & diagram parity | `mirage/skills/retro/SKILL.md`, `mirage/scripts/retro-signals.mjs`, `scripts/check-retro-signals.test.mjs` | `mirage/skills/mode/SKILL.md` (add `Retro` sibling skill + `Retro Signals` tool row), `mirage/skills/help/SKILL.md` (4 skills & invocation table), `mirage/plugin.json` + 3 native manifests (`2.1.0` → `2.2.0`), `scripts/validate-plugins.mjs`, `scripts/check-plugin-v2.test.mjs`, `scripts/check-docs-v2.test.mjs`, `scripts/test-suite-inventory.json` (`cliCases` for `retro-signals.mjs`: `dry-run-collect`, `update-state-cursor`, `invalid-arguments`), `scripts/check-tool-runtime.mjs`, `README.md`, `mirage/README.md`, `AGENTS.md`, `docs/01-install.md`, `docs/03-workflows.md`, `docs/05-how-mirage-works.md` (add 4th skill `retro` and 4th ESM script `retro-signals.mjs`), `docs/06-reference.md`, `docs/diagrams/v2/entry.svg`, `tests/scenarios.md` | `RSR-01`, `RSR-07`, `RSR-08`, `RSR-10`, `RSR-11` (Lot 2), `RSR-12` |

After Lot 1 and Lot 2 merge, re-confirm the combined result across `bun run check`, `bun check --no-script`, and `dagger check`.

## Acceptance criteria

| ID | Primary PR | Verification and distinguishing scenario | Counterexample |
| --- | --- | --- | --- |
| `RSR-01` | Lot 2 | Run `node scripts/validate-plugins.mjs` and `node --test scripts/check-plugin-v2.test.mjs`: strictly 4 public skills (`help`, `mode`, `retro`, `setup`), portable 3-key frontmatter, `disable-model-invocation: true`, and all 4 native manifests synchronized at version `2.2.0`. | Missing `retro`, extra skill folder, missing `disable-model-invocation: true`, or manifest version mismatch. |
| `RSR-02` | Lot 1 | Run `scripts/check-mirage-config.test.mjs` across Bun 1.5.0, Node 24, and Node 26: valid commented `.mirage/config.toml` parses cleanly; unknown keys, duplicate keys/tables, inline tables, multiline strings, malformed syntax, symlinks, root escapes, non-regular files, and `nlink > 1` are rejected with exit `1`; comments remain untouched across `state-update`. | Parser accepts an unknown key or symlink, fails on valid comments/arrays, or modifies `.mirage/config.toml`. |
| `RSR-03` | Lot 1 | Run `mirage-config.mjs state-read` and `state-update` tests without `git` binary on `PATH`: atomic write succeeds on valid target, reports `gitignored: true/false` from `.gitignore`, and rejects symlink/escape/non-regular/`nlink > 1` targets. | `state-update` follows a symlink, invokes `git`, or silently leaves partial state on invalid JSON input. |
| `RSR-04` | Lot 1 | Verify `mirage/skills/setup/SKILL.md` read-only default and inspection-only stop covering all 7 repo areas + lightweight install/host/v1 check; run live/harness check confirming zero local and external writes before explicit approval. | `setup` creates or edits a file during read-only inspection or omits an audited repository area. |
| `RSR-05` | Lot 1 | Verify `setup` Phase 2 selectable lots (A: core files, B: `verify-*` create/update, C: DX/hooks, D: GitHub forge preconditions + read-back) with exact previews/diffs and identities, and Phase 3 confined application warning on default branch and stopping at local working-tree edits (no auto commit/push/PR, user-owned formal verification assets untouched). | `setup` commits/pushes/opens a PR automatically, overwrites user-owned formal assets, mutates forge without precondition check, or writes without exact preview approval. |
| `RSR-06` | Lot 1 | Verify every E01 invariant is preserved across `mirage/references/plugin-maintenance.md` and `mirage/skills/setup/SKILL.md` (`Acrazie/mirage` ownership, homonym refusal even if recoverable, duplicate-provider suspension, recoverable fallback, sequential deactivation, rollback inactivity, stop on first recovery failure, `CLAUDE_CONFIG_DIR`, `nlink > 1`, exact preview, pre-write identity + SHA-256 re-verification) and `node --test scripts/check-migration-v2.test.mjs` passes. | Any E01 safety clause is dropped or weakened during extraction to `plugin-maintenance.md`. |
| `RSR-07` | Lot 2 | Run `scripts/check-retro-signals.test.mjs` (no `git`/`gh` dependency in `repoChecks`) and runtime conformance across Bun 1.5.0, Node 24, and Node 26: pure parsers/clusterer handle `git-history`, `ci-failures`, and `session-transcripts`; `--dry-run` performs zero writes; `--update-state` updates `.mirage/state.json` cursor incrementally without touching `.mirage/config.toml` or `gh` auth. | `--dry-run` writes `.mirage/state.json`, harvester modifies `.mirage/config.toml`, or test suite fails when `git`/`gh` are absent. |
| `RSR-08` | Lot 2 | Inspect `mirage/skills/retro/SKILL.md` and structural test assertions: enforces Inverse Pyramid order (`linter` → `hooks` → `skills` → `agents-md` with obsolete-line pruning), respects `retro.exclude_paths`, presents grouped diffs in the 2-block interview format, and blocks writes before explicit approval. | `retro` proposes an `AGENTS.md` rule before checking linter/hook/skill layers, touches an excluded path, or writes without approval. |
| `RSR-09` | Lot 1 | Structural tests plus negative fixture confirm `mirage/skills/mode/SKILL.md`, `mirage/procedures/design.md`, `mirage/skills/setup/SKILL.md` (and `mirage/skills/retro/SKILL.md` in Lot 2) require the 2-block decision-interview format (analysis block + `---` + numbered list) when requesting decisions, without forcing questions on clear goals. | Missing 2-block format rule in any of the target files, or regression of no-unnecessary-prompting on clear requests. |
| `RSR-10` | Lot 2 | Run `bun run check:docs` and `node --test scripts/check-docs-v2.test.mjs`: docs and `docs/diagrams/v2/entry.svg` reflect exactly 4 skills (`help`, `mode`, `retro`, `setup`), 10 references, and 4 ESM scripts, `0 problems` on links/anchors, version-neutral prose preserved, and `AC-39.1a` historical SHA-256 checks pass byte-for-byte. | Docs still claim 3 skills / 9 references / 2 scripts, broken link or anchor, or historical byte drift. |
| `RSR-11` | Lot 1 & Lot 2 | Run `bun run check`, `bun check --no-script`, and `dagger check`: zero failures, zero skipped suites, complete JUnit inventory across Bun 1.5.0, Node 24, and Node 26 (ARM64/AMD64). | Any validator, typecheck, runtime conformance case, or containerized check fails or is omitted from `scripts/test-suite-inventory.json`. |
| `RSR-12` | Lot 2 | Execute live scenarios in disposable repositories for `setup` (read-only audit + approved single-repo setup) and `retro` (signal clustering + Inverse Pyramid preview), recording results per client (`Codex`, `Claude Code`, `Cursor`, `Antigravity`). Mark any untested host explicitly `Unverified`. | Live client result claimed without real disposable-repo observation, or untested host left unmarked. |

## Risks and rollback

- **Custom TOML parser edge cases:** Mitigate by keeping the supported TOML subset strictly bounded and fail-closed on unsupported syntax, backed by positive, malformed, and adversarial fixtures across Node 24, Node 26, and Bun 1.5.0.
- **Regressing existing `setup` safety tests:** Mitigate by keeping every E01 invariant intact in `mirage/references/plugin-maintenance.md`, referencing them explicitly from `mirage/skills/setup/SKILL.md`, and running `check-plugin-v2.test.mjs` and `check-migration-v2.test.mjs` without weakening any check.
- **Cross-client transcript path variance in `retro`:** Treat `session-transcripts` as opportunistic read-only local evidence only when explicitly accessible; `git-history` and `ci-failures` work deterministically across all 4 clients.
- **Containerized `repoChecks` without `git`:** Test pure parser/clusterer functions and mocked runners in `scripts/check-retro-signals.test.mjs` and read `.gitignore` directly in `mirage-config.mjs`.
- **Rollback:** Revert Lot 2 commit(s) and/or Lot 1 commit(s) independently to restore `2.1.0` (3 public skills, 9 references, 2 ESM scripts). Historical specifications and any already-created `.mirage/config.toml` remain harmless and intact.

## Review status

**Ready for approval (0 blockers).** Human approval and implementation authorization are pending.

Independent Reviewer (`research` subagent, fresh strictly read-only session), batch `RSR-R2`, base `dea81458ccdd304356f672cf3a680ec823d4ee03`. All 25 frozen `0o444` entries below were covered (`21/21` present files `READ_FULL`, `4/4` expected absences confirmed), with zero omissions, zero waivers, and zero hash drift verified before and after review.

Prior round `RSR-R1` (batch `RSR-R1`, `24/24` entries) raised one blocker (`RSR-R1-H01`: Lot 1 added `mirage/references/plugin-maintenance.md` without updating `docs/05-how-mirage-works.md`, which breaks `scripts/check-docs-v2.test.mjs`) and five non-blocking findings (`RSR-R1-M01`, `RSR-R1-L01`–`RSR-R1-L04`), all resolved before `RSR-R2`.

Non-blocking implementation reminders from `RSR-R2`:
- `RSR-NB1`: add `scripts/check-mirage-config.test.mjs` / `mirage/scripts/mirage-config.mjs` (Lot 1) and `scripts/check-retro-signals.test.mjs` / `mirage/scripts/retro-signals.mjs` (Lot 2) to `sets.repo` and `sets.tools` in `scripts/test-suite-inventory.json`.
- `RSR-NB2`: update `setupChecks` in `scripts/check-plugin-v2.test.mjs` to assert the full E01 contract on `mirage/references/plugin-maintenance.md` while keeping entry pointers in `mirage/skills/setup/SKILL.md`.
- `RSR-NB3`: avoid forbidden literal tokens (`todo`, `tbd`, `placeholder`, `stub`, `fixme`, `coming soon`, `https?://`, vendor model slugs, `mirage-v2`), CR endings, and code fences/HTML comments inside functional package files.
- `RSR-NB4`: keep the summary counts in `docs/05-how-mirage-works.md` synchronized with the tables (`26` functional files / `3` tools in Lot 1; `28` / `4` in Lot 2).

Review limits: documentary review only over frozen read-only snapshot files; no live client execution (`Codex`, `Claude Code`, `Cursor`, `Antigravity`), runtime tests, or external commands were executed.

~~~text
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md body e107a2f26a81f4bf569cc71f660b594589a7daaad6f00d331e3b125c744aef06
docs/specs/2026/12/2026-12-23-mirage-2.md dea81458ccdd304356f672cf3a680ec823d4ee03 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md dea81458ccdd304356f672cf3a680ec823d4ee03 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md dea81458ccdd304356f672cf3a680ec823d4ee03 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md dea81458ccdd304356f672cf3a680ec823d4ee03 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-25-mirage-2-validators.md dea81458ccdd304356f672cf3a680ec823d4ee03 7efcd0319c48c8df89d3b304993c73b3d079b86e93d8be5a509a36a4abfce481
docs/specs/2026/12/2026-12-26-mirage-2-dagger-ci.md dea81458ccdd304356f672cf3a680ec823d4ee03 abedcd50d812096f9083e2a082a21b97c73367f0edc86650ed8494c38e123329
docs/specs/2026/12/2026-12-28-simplify-documentation.md dea81458ccdd304356f672cf3a680ec823d4ee03 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md dea81458ccdd304356f672cf3a680ec823d4ee03 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
docs/specs/2026/12/2026-12-18-setup-github-repo.md dea81458ccdd304356f672cf3a680ec823d4ee03 b3805e0b6c24bc95057d1b9d63edf9abf4201e51019c841450fb1d51c44a61b8
mirage/skills/mode/SKILL.md dea81458ccdd304356f672cf3a680ec823d4ee03 96d18f8cab840adb573dd6e9af8a056346a0e91e80ed7293b6ec6d1ad0d6ad9b
mirage/skills/setup/SKILL.md dea81458ccdd304356f672cf3a680ec823d4ee03 7f9ea47b1bf6a49a0b7217ee14a0ff3bde32a430c0f4f0a4589e34dc05c1011a
mirage/skills/help/SKILL.md dea81458ccdd304356f672cf3a680ec823d4ee03 b040f9c0725c0fb0eaf79441ae31ba53e25d120aa5be7a7f79e1327e11fd4a42
mirage/procedures/design.md dea81458ccdd304356f672cf3a680ec823d4ee03 8f74263fb2eb5d90cab809420b009dbf5581101026986bcd8bca9cd77db5e65e
mirage/references/project-verification.md dea81458ccdd304356f672cf3a680ec823d4ee03 1be1ae4e0c923c0b7f09041eb5c6d281f3d3e8d48e55d732e0d715fde29be247
mirage/plugin.json dea81458ccdd304356f672cf3a680ec823d4ee03 909b2c571c34d3d05182ba4a5505863c222cddb241e2b63d401a9e2fc3679213
docs/05-how-mirage-works.md dea81458ccdd304356f672cf3a680ec823d4ee03 9f48003b16e96cea324dc613ce9c03739868ba31fa49b11611ebe45f1b396f65
scripts/validate-plugins.mjs dea81458ccdd304356f672cf3a680ec823d4ee03 ed6ce5584d383912cc4d99231869980fe952dd54d469dbab90fcd66911314404
scripts/check-plugin-v2.test.mjs dea81458ccdd304356f672cf3a680ec823d4ee03 481a4f3930c47981289f7b51ae2890b3e9d466bb4aafb9a49a0f9aae28a7ac88
scripts/check-docs-v2.test.mjs dea81458ccdd304356f672cf3a680ec823d4ee03 3da73b6e0a49ebd0d70cb41c52f10157427a04f8315e881e3f5e73c8e1e77b96
scripts/test-suite-inventory.json dea81458ccdd304356f672cf3a680ec823d4ee03 216315ad3c08bde99dd0551e872e42a146d54ce4fa61553538c4670e02584799
mirage/skills/retro/SKILL.md dea81458ccdd304356f672cf3a680ec823d4ee03 absent
mirage/references/plugin-maintenance.md dea81458ccdd304356f672cf3a680ec823d4ee03 absent
mirage/scripts/mirage-config.mjs dea81458ccdd304356f672cf3a680ec823d4ee03 absent
mirage/scripts/retro-signals.mjs dea81458ccdd304356f672cf3a680ec823d4ee03 absent
~~~

- Body SHA-256: `e107a2f26a81f4bf569cc71f660b594589a7daaad6f00d331e3b125c744aef06`
- Manifest SHA-256: `7747d0b75bd9a087457fcf42a353822afacc0b090a5edee3ec5fc0d4e298cb27`
