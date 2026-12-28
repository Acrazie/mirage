# Mirage — Public Shape Skill and Optional Domain Glossary

## Problem

1. **`mode` (`Design`) optimizes for day-to-day velocity.** For small and medium changes, `mode` moves directly from a clear goal to specification drafting without prolonged interactive challenge. On large, complex, or high-stakes designs, this can leave the human insufficiently involved before decisions solidify into a specification.
2. **Complex design shaping needs a dedicated workflow without duplicating `Reviewer`.** Combining structured decision-tree grilling (with the Main Agent checking codebase facts), anti-sycophancy stress-testing, domain-terminology precision, and fresh-eyes independent review gives the human full visibility and control while reusing Mirage's existing `Reviewer` role and `spec-integrity.mjs` gate instead of adding a parallel Goldfish role or a separate ADR store.

## Prior decisions

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) | Single-source 4-client plugin with strictly 3 public entries (`mode`, `setup`, `help`), `Reviewer`/`Verifier`-only independent roles (`AC-07`), and spec-before-product-code (`AC-08`). | Superseded | Partial replacement: expand public entries to 5 (`help`, `mode`, `retro`, `setup`, `shape`) on top of `2.2.0` (`help`, `mode`, `retro`, `setup`), and add a strictly confined optional write exception for `docs/domain.md` on explicit exact-diff approval. Preserve single-source 4-client layout, `disable-model-invocation: true`, no workers/autonomous loops/model panels, `AC-07`, `AC-08`, and human authority. |
| [Plugin](2026-12-24-mirage-2-plugin.md) | Portable 3-key frontmatter, fail-closed relative resource loading, zero external URLs, and retired-token bans across public skills. | Superseded | Partial replacement: add `mirage/skills/shape/SKILL.md` as a 5th public skill under the exact same frontmatter, relative-path, zero-URL, and retired-token invariants. |
| [Procedures](2026-12-24-mirage-2-procedures.md) | `Design` workflow (`Prior decisions`, spec format, review inputs, presentation, stop conditions) and `Development` handoff. | Extended | `shape` reuses `mirage/procedures/design.md` for specification authoring, review, and presentation, while `mode` (`Design`) remains the day-to-day path and `mode` (`Development`) implements approved specs produced by `shape`. |
| [References and roles](2026-12-24-mirage-2-references-roles.md) | Exactly 2 independent roles (`roles/reviewer.md`, `roles/verifier.md`) and no delegated workers (`AC-07`). | Extended | Keep strictly 2 independent roles. `shape` reuses `roles/reviewer.md` directly (no separate Goldfish role) and clarifies `reviewer.md` design-critique coverage (YAGNI/simplicity, contracts/compatibility, operational/migration risks, tech debt, blind spots, and criterion testability) without weakening any isolation or invalidation invariant. |
| [Specification integrity](2026-12-25-mirage-2-spec-integrity.md) | Path confinement, body/manifest SHA-256 hashing, and exact presentation binding before human approval. | Preserved | `shape` invokes `mirage/scripts/spec-integrity.mjs` verbatim (`check-path`, `hash`, `verify-spec`) without introducing a separate integrity mechanism. |
| [Validators](2026-12-25-mirage-2-validators.md) | Plugin manifest validator (`validate-plugins.mjs`) and static/contract tests (`scripts/check-plugin-v2.test.mjs`). | Extended | Update `scripts/validate-plugins.mjs` and `scripts/check-plugin-v2.test.mjs` for 5 public skills (`help`, `mode`, `retro`, `setup`, `shape`) plus structural and negative fixtures for `mirage/skills/shape/SKILL.md`. |
| [Dagger CI](2026-12-26-mirage-2-dagger-ci.md) | Containerized `repoChecks` (without `git`/`gh`) and JUnit suite inventory enforcement. | Extended | Keep all updated tests in `scripts/check-plugin-v2.test.mjs` and `scripts/check-docs-v2.test.mjs` free of `git` and `gh` dependencies. |
| [Simplify documentation](2026-12-28-simplify-documentation.md) | Version-neutral active docs, SVG diagrams under `docs/diagrams/v2/`, `check-docs-v2.test.mjs`, and byte-identical `AC-39.1a` historical records. | Extended | Update active docs, diagrams (`overview.svg`, `entry.svg`, `clients.svg`), and `scripts/check-docs-v2.test.mjs` for 5 public skills and 29 functional files while preserving version-neutral prose and `AC-39.1a`. |
| [Specification language and prior decisions](2026-12-28-specification-language-and-prior-decisions.md) | Read-only `Prior decisions` search across `docs/specs/` before substantive questioning; user's language for dialogue and approval summaries; plain English default for new specifications. | Preserved | `shape` runs `Prior decisions` before substantive questioning, converses and summarizes in the user's language, and defaults new specs to plain English unless explicitly overridden by the user (matching `2.2.0`, which also preserved this decision). |
| [Single-Repository Setup, TOML Config, Retro Skill, and Decision-Interview Format](2026-12-28-repo-setup-and-retro.md) | Four public entries (`help`, `mode`, `retro`, `setup`), 10th reference (`plugin-maintenance.md`), `.mirage/config.toml` (`version = 1`), `.mirage/state.json`, 2 ESM scripts (`mirage-config.mjs`, `retro-signals.mjs`), version `2.2.0`, and mandatory two-block decision-interview format (`RSR-09`). | Extended | Now merged on `main` at `480811b4f64e3aaea68d8a620d44b3c17c8a4ad1`. `shape` adds the 5th public entry (`2.3.0`), reads `[specs]` from `.mirage/config.toml` when present without modifying schema `version = 1`, and aligns Stage 2 rounds with the two-block layout (`RSR-09`). |

**Reopened baseline (`SHP-R1`, revision `dea81458ccdd304356f672cf3a680ec823d4ee03`, body SHA-256 `3032918f2c29f3cca21788bd39662ac5c636d8e4815d591c86e592d854d71e70`, section `Prior decisions`).** Reopening updates this specification from the unmerged pre-`2.2.0` base to merged `2.2.0` (`480811b4f64e3aaea68d8a620d44b3c17c8a4ad1`) and incorporates `SHP-R1` reminders (`M1`, `M2`, `L1`–`L3`). Original excerpt replaced:

> `docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md` is currently absent from this checkout and is tracked in a separate worktree for Mirage **`2.2.0`**. That change introduces the 4th public skill (`retro`), the 10th reference (`plugin-maintenance.md`), `.mirage/config.toml` (`version = 1`), `.mirage/state.json`, 2 zero-dependency ESM scripts (`mirage-config.mjs`, `retro-signals.mjs`), and the mandatory 2-block decision-interview format (`RSR-09`). `shape` targets **`2.3.0`** strictly **after** `2.2.0` merges to `main`. Before implementation begins, the `shape` implementation PR must rebase onto the merged `2.2.0` commit and refresh prior decisions and manifest hashes per `mirage/procedures/development.md`.

## Public surface, versioning, and scope

### Five explicit public skills (`2.3.0`)

Mirage exposes 5 explicit public skills under `mirage/skills/`, each with portable 3-key frontmatter (`name`, `description`, `disable-model-invocation: true`) and neutral behavior across Codex, Claude Code, Cursor, and Antigravity:

| Skill | Codex invocation | Claude Code / Cursor / Antigravity invocation | Purpose |
| --- | --- | --- | --- |
| `mode` | `$mirage:mode` | `/mirage:mode` | Day-to-day investigation, design, planning, implementation, debugging, verification, and delivery under human authority. |
| `shape` | `$mirage:shape` | `/mirage:shape` | Deep shaping for large or complex designs: hybrid interview, domain terminology, direct spec drafting, and single fresh-eyes `Reviewer` pass up to approval-ready presentation. |
| `setup` | `$mirage:setup` | `/mirage:setup` | Audit and configure a single Git repository for Mirage, inspect active installation and host capabilities, and perform confined provider maintenance on explicit request. |
| `retro` | `$mirage:retro` | `/mirage:retro` | Harvest recurring friction signals and propose Inverse Pyramid hardening diffs for a single repository. |
| `help` | `$mirage:help` | `/mirage:help` | Explain Mirage commands, invocation syntax, and host limits offline without editing files. |

Cursor and Antigravity may also expose short `/mode`, `/shape`, `/setup`, `/retro`, `/help` names depending on the client loader.

### Versioning and inventory

- Synchronized SemVer 2.0.0 bump from `2.2.0` to **`2.3.0`** (minor, additive) across `mirage/plugin.json`, `mirage/.cursor-plugin/plugin.json`, `mirage/.claude-plugin/plugin.json`, and `mirage/.codex-plugin/plugin.json`.
- Functional inventory in `2.3.0`: **29 functional files** (5 skills + 8 procedures + 10 references + 2 independent roles + 4 ESM scripts).

### Positioning and boundary

- `shape` owns the end-to-end pre-implementation workflow for complex designs: from raw idea to an independently reviewed, approval-ready specification.
- `mode` (`Design`) remains the day-to-day path for small and medium changes.
- `mode` (`Development`, `Verification`, `Delivery`) handles implementation after explicit human specification approval and implementation authorization.
- `shape` never writes product code, never commits/pushes/opens pull requests, never delegates implementation or codebase exploration to worker subagents, and never implies approval or implementation consent.

### Explicit exclusions

- No `docs/adr/` directory or ADR authoring (dated design decisions live in `docs/specs/`).
- No separate Goldfish role or multi-reviewer parallel panel (single fresh read-only `Reviewer` via `mirage/roles/reviewer.md`).
- No new key in `.mirage/config.toml` `version = 1` schema (`docs/domain.md` uses a fixed default path).
- No delegated code-exploration subagents during questioning (the Main Agent performs codebase and `docs/specs/` lookups per `AC-07`).
- No automatic Git mutations (`commit`, `push`, PR creation) or product code edits from `shape`.

## Shape workflow contract (`mirage/skills/shape/SKILL.md`)

### Phase 1 — Read-only grounding

1. **Retired-workflow boundary.** Refuse requests to spawn worker subagents, parallel reviewer panels, or autonomous loops using neutral boundary prose and direct users to `../mode/SKILL.md` for retired-command refusal details. Do not embed retired command token literals inside `mirage/skills/shape/SKILL.md`.
2. **Repository context (read-only).** Read applicable repository instructions (`AGENTS.md`). If `.mirage/config.toml` exists, read `[specs].dir`, `[specs].language`, and `[specs].pattern` via `../../scripts/mirage-config.mjs` (or confined read), falling back safely to `docs/specs`, `en`, and `YYYY/MM/YYYY-MM-DD-subject.md` when absent. Read `docs/domain.md` under path confinement if it exists.
3. **Prior decisions before substantive questions.** Execute the read-only search in `../../procedures/design.md#prior-decisions` across `docs/specs/` and inspect relevant source files before asking substantive questions or recommending directions.
4. **Read-only user override.** If the user explicitly asks to stay read-only or chat-only (or not to draft a specification yet), complete grounding and interview in chat with zero file writes.

### Phase 2 — Two-stage hybrid interview (strictly read-only in workspace)

- **Critical posture throughout.** Stress-test ideas first. Challenge weak assumptions, hidden trade-offs, and vague terminology. Present concrete counter-arguments before agreeing. Avoid sycophancy or validating adjectives.
- **Facts vs. decisions.** The Main Agent looks up every repository fact directly in code, specs, and docs. Only genuine decisions, priorities, and trade-offs go to the human. Never spawn explorer subagents during questioning.
- **Stage 1 — Open framing (only when the problem is still vague).** Run 1–2 turns of open-ended plain-text questions without pre-canned multiple-choice options to anchor the problem statement, actors, hard constraints, and non-goals. Skip Stage 1 when the problem foundation is already concrete.
- **Stage 2 — Decision-tree frontier rounds (2-block format aligned with `RSR-09`).** Map open decisions as a dependency tree. Compute the current **frontier** (decisions whose prerequisites are settled) and never ask downstream questions whose prerequisites remain open. Format every round in Mirage's 2-block layout:
  1. **Analysis block (top):** context, verified codebase facts, options, counter-arguments and trade-offs, concrete edge-case scenarios, terminology conflicts against code or `docs/domain.md`, and recommended answer.
  2. **Decision list (bottom, after `---`):** compact numbered list (`1.`, `2.`, ...) of all frontier questions, worded so a short reply (such as `1. yes` or `2. B`) settles each decision.
- **Continuous domain-terminology discipline.** Flag overloaded or ambiguous terms, qualify generic nouns when multiple meanings exist in one context, cross-check user claims against real code and `docs/domain.md`, and test concept boundaries with concrete scenarios. Track candidate canonical terms and cross-cutting invariants in memory without writing to disk during the interview.

### Phase 3 — Direct specification drafting (when the frontier is empty)

1. Once the agent determines the decision-tree frontier is empty (material branches settled, repository facts verified, no unresolved blind spots) — and unless the user requested read-only exploration — load `../../references/writing.md` and `../../procedures/design.md` (plus `../../references/architecture.md` when needed).
2. Validate path confinement before creating the draft via `../../scripts/spec-integrity.mjs check-path --mode create`.
3. Write the draft directly at `<specs.dir>/<YYYY>/<MM>/<YYYY-MM-DD>-<slug>.md` (plain English by default unless explicitly overridden by the user for that specification; when `[specs].language` in `.mirage/config.toml` specifies a non-English value, treat it as a binding project instruction conflict and confirm the language with the user before drafting, matching `mode/SKILL.md` and `PD-01`).
4. Include `Problem`, `Prior decisions` (exact dispositions and relative links), scope/contracts/alternatives, verifiable acceptance criteria with distinguishing counterexamples, risks and rollback, and an initial `## Review status` section.

### Phase 4 — Optional `docs/domain.md` preview and approval (before hashing and review)

1. Trigger only when new canonical domain terms or cross-cutting invariants emerged during the session. If nothing qualifies, or if the user declines, skip silently without blocking specification review.
2. Present the exact repo-relative path (`docs/domain.md`), exact diff or full content, and observed file identity (device, inode, SHA-256) when `docs/domain.md` already exists.
3. Require explicit human approval of that exact preview. Immediately before writing, enforce full path confinement (canonicalized repository root, component-by-component traversal, no symlinks in any parent or target, regular file, `nlink == 1`, plus exact identity and SHA-256 re-verification for existing files). Abort with zero writes on any mismatch.
4. **Strict ordering invariant.** Whenever `docs/domain.md` is created or updated with approval and referenced as a contractual source of the specification, the write must complete **before** `spec-integrity.mjs hash` and `Reviewer` invocation. This guarantees `Reviewer` inspects the consistent file and later `verify-spec` checks in `mode` see zero hash drift.

### Phase 5 — Single fresh-eyes independent review and handoff to `mode`

1. Compute body and manifest SHA-256 via `../../scripts/spec-integrity.mjs hash` and freeze immutable `0o444` snapshot copies under a unique batch ID.
2. Spawn one fresh, strictly read-only independent `Reviewer` (`../../roles/reviewer.md`) covering YAGNI/simplicity, contracts and compatibility, operational and migration risks, tech debt, blind spots, prior-decision coverage, and whether each acceptance criterion can fail on a real defect.
3. **Fail-closed host limit.** If the active client or session cannot enforce effective read-only isolation across direct writes, external connectors, and hooks for a fresh `Reviewer`, stop and report the review as invalid or unavailable. Never substitute same-context self-review.
4. **Blocker loop.** If `Reviewer` reports blocking findings, resolve them with the human in targeted 2-block rounds, update the draft (and `docs/domain.md` with fresh preview and approval if affected), re-hash, and re-run a fresh `Reviewer` on a new batch ID until `Ready for approval (0 blockers)`.
5. Verify zero hash drift before and after review, record `## Review status` with the exact manifest block, run `spec-integrity.mjs verify-spec`, and present the approval summary in the user's language (path, body SHA-256, manifest SHA-256, verdict, coverage, reservations, accepted risks, and scope) together with the exact `/mirage:mode` (or `$mirage:mode`) handoff prompt for implementation once approved and authorized.

## Optional transversal domain file contract (`docs/domain.md`)

- **Location and optionality.** Fixed repository-root relative path `docs/domain.md`. Strictly optional; Mirage requires zero configuration or domain files to run.
- **Allowed content.** Canonical domain vocabulary (concise definitions) and cross-cutting domain invariants shared across specifications.
- **Excluded content.** No implementation details, task lists, scratch notes, or specification prose. No `docs/adr/` directory and no `GLOSSARY-MAP.md`.
- **Read-only reuse in `mode`.** When `docs/domain.md` exists, `mode` (`Design` and `Investigation`) may read it under path confinement to remain aligned with established terminology.
- **Bounded exception to `AC-08`.** `shape` may create or update `docs/domain.md` only after explicit exact-diff approval, full path confinement, and pre-write identity/SHA-256 re-verification. No other workspace file besides the draft specification under `<specs.dir>` may be written by `shape`.

## Delivery, coordination, affected files, and test matrix

Implement in **one PR** targeting `main` **after** `2.2.0` (`docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md`) merges, bumping the plugin version from `2.2.0` to `2.3.0`.

| Action | Files | Summary |
| --- | --- | --- |
| Add | `mirage/skills/shape/SKILL.md` | Public `shape` skill with portable 3-key frontmatter and 5-phase contract above. |
| Update | `mirage/skills/mode/SKILL.md`, `mirage/procedures/design.md` | Add `[Shape](../shape/SKILL.md)` to Sibling skills in `mode`; document optional read-only reading of `docs/domain.md` and seamless handoff from `shape`-authored specs. |
| Update | `mirage/skills/help/SKILL.md` | List 5 public skills (`mode`, `shape`, `setup`, `retro`, `help`) and updated client invocation table. |
| Update | `mirage/roles/reviewer.md` | Ensure design-critique checklist explicitly names YAGNI/simplicity, operational/migration risks, tech debt, and blind spots alongside existing contracts, alternatives, rollback, and criterion-testability checks without weakening any isolation or invalidation invariant. |
| Update | `mirage/plugin.json`, `mirage/.cursor-plugin/plugin.json`, `mirage/.claude-plugin/plugin.json`, `mirage/.codex-plugin/plugin.json` | Synchronized version bump `2.2.0` → `2.3.0`. |
| Update | `mirage/README.md`, `README.md`, `AGENTS.md`, `docs/01-install.md`, `docs/03-workflows.md`, `docs/05-how-mirage-works.md`, `docs/06-reference.md`, `docs/07-contributing.md`, `docs/diagrams/v2/overview.svg`, `docs/diagrams/v2/entry.svg`, `docs/diagrams/v2/clients.svg` (checking all 9 `docs/*.md` pages including `docs/README.md` and `docs/02-first-task.md`) | Reflect 5 public entries, 29 functional files, client syntax, and `shape` workflow while keeping version-neutral prose and `AC-39.1a` intact. |
| Update | `scripts/validate-plugins.mjs`, `scripts/check-cutover-v2.test.mjs` | Assert `["help", "mode", "retro", "setup", "shape"]`, `"5 public entries"`, and `36` files under `mirage/`. |
| Update | `scripts/check-plugin-v2.test.mjs`, `scripts/check-docs-v2.test.mjs` | 5-skill inventory, updated `validateRegistry()` `Sibling skills` row, structural and negative fixtures for `shape/SKILL.md` and `roles/reviewer.md`, 29 functional files check, and `AC-39.1a` preservation (zero `git`/`gh` dependency in `sets.repo`). |
| Update | `tests/scenarios.md` | Add live disposable-repo scenarios for `shape` covering hybrid interview, `docs/domain.md` preview/confinement/pre-hash ordering, direct draft authoring, fresh `Reviewer`, and handoff to `mode`. |

## Acceptance criteria

| ID | Verification and distinguishing scenario | Counterexample |
| --- | --- | --- |
| `SHP-01` | Run `node scripts/validate-plugins.mjs`, `node --test scripts/check-cutover-v2.test.mjs`, and `node --test scripts/check-plugin-v2.test.mjs`: strictly 5 public skills (`help`, `mode`, `retro`, `setup`, `shape`), `36` files under `mirage/`, portable 3-key frontmatter (`name`, `description`, `disable-model-invocation: true`), zero external URLs, zero retired-token or forbidden literals, updated `validateRegistry()` `Sibling skills` row, and all 4 native manifests synchronized at `2.3.0`. | Missing `shape`, wrong `mirage/` file count, extra skill directory, missing `disable-model-invocation: true`, retired token literal in `shape/SKILL.md`, stale `validateRegistry()` row, or manifest version mismatch. |
| `SHP-02` | Run structural and negative fixtures on `mirage/skills/shape/SKILL.md` in `scripts/check-plugin-v2.test.mjs`: verifies read-only grounding (`AGENTS.md`, `.mirage/config.toml` `[specs]` with safe defaults, confined `docs/domain.md` read, `Prior decisions` before substantive questions) and explicit read-only override honoring. | Removing any grounding step, `Prior decisions` ordering, or explicit read-only override passes validation. |
| `SHP-03` | Run structural and negative fixtures on `mirage/skills/shape/SKILL.md`: verifies 2-stage hybrid interview (Stage 1 open framing without multiple choice when vague; Stage 2 decision-tree frontier rounds in 2-block `RSR-09` format with recommendations), critical anti-sycophancy posture, Main-Agent-only fact lookup (no delegated explorers), and domain-terminology discipline with no `docs/adr/`. | Dropping Stage 1, 2-block format, anti-sycophancy rule, Main-Agent fact rule, or no-ADR boundary passes validation. |
| `SHP-04` | Run structural and negative fixtures on `mirage/skills/shape/SKILL.md`: verifies automatic draft authoring at `<specs.dir>/<YYYY>/<MM>/<YYYY-MM-DD>-<slug>.md` when the frontier is empty (`check-path --mode create`, `writing.md`, `design.md`, default plain English rules confirming non-English `[specs].language` before drafting) and strict ban on product code edits, Git mutations, or implied approval/implementation consent. | `shape` edits product code, skips `check-path --mode create`, silently overrides English without user confirmation, or treats a draft as approved/authorized. |
| `SHP-05` | Run structural and negative fixtures on `mirage/skills/shape/SKILL.md`: verifies `docs/domain.md` is strictly optional, never edited during interview, restricted to canonical vocabulary and cross-cutting invariants (no implementation prose/ADRs), gated by exact diff/identity preview + explicit approval + full path confinement + pre-write identity/SHA-256 re-verification, and applied **before** `spec-integrity.mjs hash` and `Reviewer` when referenced in the manifest. | `shape` writes `docs/domain.md` silently during interview, skips confinement/identity checks, or updates `docs/domain.md` after hashing/review. |
| `SHP-06` | Run structural and negative fixtures on `mirage/skills/shape/SKILL.md` and `mirage/roles/reviewer.md`: verifies single fresh-eyes `Reviewer` reuse (no separate Goldfish role), fail-closed stop when read-only isolation is unavailable, blocker loop until `Ready for approval (0 blockers)`, exact presentation with body/manifest SHA-256, and handoff to `mode` for implementation. | Self-review allowed when isolation is unavailable, parallel Goldfish panel introduced, or `reviewer.md` isolation/invalidation clause weakened. |
| `SHP-07` | Run `bun run check:docs` (`0 problems`) and `node --test scripts/check-docs-v2.test.mjs`: all 9 active `docs/*.md` pages (including `docs/README.md` and `docs/02-first-task.md`), `README.md`, `mirage/README.md`, `AGENTS.md`, and `docs/diagrams/v2/{overview,entry,clients}.svg` reflect 5 public skills / 29 functional files, version-neutral prose, and byte-identical `AC-39.1a` historical records. | Any active doc page still claims 3 or 4 skills or stale file counts, broken link/anchor, or byte drift in historical specs/licenses/`CHANGELOG.md` `1.0.0`. |
| `SHP-08` | Run `bun run check`, `bun check --no-script`, and `dagger check`: zero failures, zero skipped suites, and zero `git`/`gh` dependency in `sets.repo`. | Any validator, typecheck, doc check, or containerized CI check fails or is skipped. |
| `SHP-09` | Execute live disposable-repo scenarios in `tests/scenarios.md` for `shape` (hybrid interview, `docs/domain.md` preview/confinement/pre-hash ordering, direct spec draft, fresh `Reviewer`, handoff to `mode`), recording outcomes per client (`Codex`, `Claude Code`, `Cursor`, `Antigravity`). Mark every untested host explicitly `Unverified`. | Live claim made without disposable-repo observation, or untested client left unmarked. |

## Risks and rollback

- **Baseline drift from `2.2.0` (`2026-12-28-repo-setup-and-retro.md`).** `2.2.0` is now merged at `480811b4f64e3aaea68d8a620d44b3c17c8a4ad1`; this reopening refreshes all prior decisions, inventory counts (`28` → `29` functional files, `35` → `36` files in `mirage/`), and manifest hashes against `2.2.0` before implementation begins.
- **Post-review `docs/domain.md` drift.** Writing `docs/domain.md` after `spec-integrity.mjs hash` would break `verify-spec` in `mode`. **Mitigation:** enforce strict pre-hash ordering whenever `docs/domain.md` is updated and included in the manifest.
- **Host isolation limits.** A client or session unable to isolate a fresh read-only `Reviewer` cannot complete Phase 5. **Mitigation:** fail-closed stop with explicit `Unverified` / blocked status; never substitute same-context self-review.
- **Retired-token collision in `check-plugin-v2.test.mjs`.** Mentioning retired command names literally in `shape/SKILL.md` would fail package validation. **Mitigation:** state boundaries neutrally, link to `../mode/SKILL.md`, and enforce with negative fixtures.
- **Rollback.** Revert the single `2.3.0` implementation PR cleanly to restore `2.2.0` (4 public skills, 28 functional files). Any `docs/specs/...` or `docs/domain.md` files created in consumer repositories remain harmless plain Markdown.

## Review status

**Ready for approval (0 blockers).** Reopened and refreshed onto Mirage `2.2.0` (`480811b4f64e3aaea68d8a620d44b3c17c8a4ad1`); implementation proceeds under explicit user authorization (`"C'est bon la 2.2.0 est out tu peux rebaser et implem"`).

Independent Reviewer (`research` subagent, fresh strictly read-only session), batch `SHP-R3`, base `480811b4f64e3aaea68d8a620d44b3c17c8a4ad1`. All 25 frozen `0o444` items were covered (`23/23` present manifest entries `READ_FULL`, `1/1` expected absence confirmed, plus separate frozen `original-SHP-R1-body.md` independently hashed at `3032918f2c29f3cca21788bd39662ac5c636d8e4815d591c86e592d854d71e70` with exact verbatim excerpt match), zero omissions, zero waivers, and zero hash drift verified before and after review.

Prior rounds:
- `SHP-R1` (base `dea81458ccdd304356f672cf3a680ec823d4ee03`, `23/23` entries): `Ready for approval (0 blockers)` with reminders `M1`, `M2`, `L1`–`L3` incorporated here.
- `SHP-R2` (base `480811b4f64e3aaea68d8a620d44b3c17c8a4ad1`, `25` rows): `Not ready for approval (1 blocker)` (`M1`: residual `[specs].language` contradiction between `Prior decisions` and `Phase 3` step 3), resolved before `SHP-R3`.

Non-blocking implementation reminders from `SHP-R3`:
- `L1`: include `mirage/skills/shape/SKILL.md` / `skills/shape/SKILL.md` in `activeFiles` (`scripts/check-docs-v2.test.mjs`), the `Mirage 2.0.0` loop, and `SCOPED_RETIRED_TOKENS` (`scripts/check-plugin-v2.test.mjs`).
- `L2`: `2026-12-27-mirage-2-cutover-release.md` (`AC-27.1`) is already partially superseded via `2026-12-28-simplify-documentation.md`; optional editorial note if ever reopened.
- `L3`: respect `[specs].pattern` when configured in `.mirage/config.toml` or fall back to `<specs.dir>/<YYYY>/<MM>/<YYYY-MM-DD>-<slug>.md`.
- `L4`: inspect all 9 active `docs/*.md` pages (including `docs/04-multiple-prs.md` and `docs/08-verification.md`).

Review limits: documentary review only over the frozen `0o444` snapshot at `480811b4f64e3aaea68d8a620d44b3c17c8a4ad1`; no runtime tests or live client execution (`Codex`, `Claude Code`, `Cursor`, `Antigravity`) were run during review.

~~~text
docs/specs/2026/12/2026-12-28-shape-skill.md body e18f8b8d7e2d447ad8557d28519d1c4b0582482f712b5c7cab95a193aa991fca
docs/specs/2026/12/2026-12-23-mirage-2.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a
docs/specs/2026/12/2026-12-25-mirage-2-validators.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 7efcd0319c48c8df89d3b304993c73b3d079b86e93d8be5a509a36a4abfce481
docs/specs/2026/12/2026-12-26-mirage-2-dagger-ci.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 abedcd50d812096f9083e2a082a21b97c73367f0edc86650ed8494c38e123329
docs/specs/2026/12/2026-12-28-simplify-documentation.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
mirage/skills/mode/SKILL.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 d2c88b6aa84c0d69371496ff19950d3d5f5832de70ce2ce2f0a823c98deec4af
mirage/skills/help/SKILL.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 33f7dd1ceaef961f22ebb06bbfc5a4edcd607e95806fd5d6b68f92f7b8269883
mirage/procedures/design.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 aa3f8115f3487fd814bd63af3f37f87f6817ffb01f13f824cc0113e2b0787dbc
mirage/procedures/development.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 d89a7dff7f4faf06de110293e82301df2851d7e2a7854347bd9951019821b8a9
mirage/roles/reviewer.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 86ccc3a6593bcbb63d2fb926f03a649fae9662c5fcede7ba1db03d733a167ff8
mirage/plugin.json 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 11e779287c7c8751424771eeb211eebc03112eab6a8ba3afe31e49ac412d1509
docs/05-how-mirage-works.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 a6b252edb429f49ca1093c18a3f91d3c288f5aa248a08ba01bfbc36bff17a8be
docs/06-reference.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 a9ad166ad736eb06fde7342e55f78dca78b3de46d7052096005399e3cf99bd9e
scripts/validate-plugins.mjs 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 b9d36cddded3868d82335108f0a4aaed1797bebfd57e79d9fa376f34eca16339
scripts/check-cutover-v2.test.mjs 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 6bdc2b3f6aba83e5b7bfa2e708a37e11df0d1a8d90881953fd8c91f1141d2c3a
scripts/check-plugin-v2.test.mjs 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 c09f976c5f5bfa7d447d2e2b7b3ddf0e3c1d6aa420c77e06ab02ce855625c6c3
scripts/check-docs-v2.test.mjs 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 080fe5725027bba6b7835a5899ce827587f619905ea273dc529ca3b1d7307aa7
mirage/skills/shape/SKILL.md 480811b4f64e3aaea68d8a620d44b3c17c8a4ad1 absent
~~~

- Body SHA-256: `e18f8b8d7e2d447ad8557d28519d1c4b0582482f712b5c7cab95a193aa991fca`
- Manifest SHA-256: `9a3d1a51eea5c308886972c79d459bef5100c2c74ce439b73fdbbd1d59c5dbb3`
