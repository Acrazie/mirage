# Mirage 2.0.0 — Plugin Realization Specification (Lot 03)

**Goal.** Define the three public Mirage 2.0.0 skills (`Mode`, `Setup`, and `Help`) and their resource-selection, invocation, behavioral, and read-only contracts from a single client-neutral source tree, so users on Codex, Claude Code, Cursor, and Antigravity interact with one coherent surface without legacy aliases, host-specific behavioral forks, default principle citations, mandatory restatements, or retired autonomous workflows.

**Global contractual reference.** [Mirage 2.0.0 Global Specification](2026-12-23-mirage-2.md) integrated into `integration/mirage-2` at commit `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23; body SHA-256 `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, manifest SHA-256 `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). Current `integration/mirage-2` base: `65c023a86faf94f975d7ab934f552a7dcb21e227` (after Lot 02 Engineering PRs #24, #25, and #26 merged; see [Engineering Realization Specification](2026-12-24-mirage-2-engineering.md)).

**Language convention.** Per the user's direction on 2026-12-24, all Mirage 2.0.0 realization specifications and all plugin files use plain English, while interactive discussions with the user remain in French and user-facing dialogue or project specifications produced by `Mode` follow the user's language and repository conventions. Historical v1 specifications (`2026-12-17-*` through `2026-12-21-*`) remain untouched byte-for-byte per `AC-39`, and `2026-12-23-mirage-2.md` is not modified silently.

**Deliverable scope.** Authoring this specification is the sole deliverable of the present step. No product files (`mirage-v2/`, `mirage/`, `harness/mirage/`, or `scripts/`) are created or edited before independent design review, human approval of this exact revision, and explicit implementation authorization.

## Problem, Observable Outcomes, and Exclusions

### Problem Observed at Revision `65c023a8`

1. **Public command sprawl and duplicated host overrides.** [mirage/README.md](../../../../mirage/README.md) and [mirage/skills/mirage-mode/SKILL.md](../../../../mirage/skills/mirage-mode/SKILL.md) anchor a v1 tree exposing **59 skills** (35 commands and 24 `principle-*` skills) plus 22 playbooks in `mirage/skills/mirage-mode/playbooks/` and `design-phase.md` injected from [harness/mirage-design-phase.md](../../../../harness/mirage-design-phase.md) into the three generated trees (23 playbooks in generated packages). [scripts/generate-mirage-harness-trees.mjs](../../../../scripts/generate-mirage-harness-trees.mjs) clones the tree into three generated packages under `harness/mirage/{claude-code,codex,antigravity}/`, injecting host-specific adapter preambles and replacing `setup-mirage` and `mirage-help` with six separate override files (`harness/mirage-{codex,claude-code,antigravity}/{setup-mirage,mirage-help}.md`).
2. **Legacy behavioral bloat inside the three entry skills.**
   - [mirage/skills/mirage-mode/SKILL.md](../../../../mirage/skills/mirage-mode/SKILL.md) uses Cursor-only frontmatter (`icon: crown`, `color: yellow`), mandates restating the user's goal on the first message, mandates naming every applied principle in replies, routes to removed autonomous/delegation workflows (`swarm`, `arena`, `interrogate`, `figure-it-out`, `autonomous-run`, `autopilot-full`, `autopilot-stack`, `show-me-your-work`, `statechart`), hardcodes Cursor tool names (`Task`, `AskQuestion`, `generalPurpose`, `mirage-agent`, `run_in_background: true`, `environment: "cloud"`), and hardcodes vendor model slugs (`claude-opus-5-5-xhigh-fast`, `claude-fable-5-2-high`, `gemini-4-neon-xhigh`).
   - [mirage/skills/setup-mirage/SKILL.md](../../../../mirage/skills/setup-mirage/SKILL.md) omits `disable-model-invocation: true` (allowing implicit model activation on Cursor), writes `~/.cursor/rules/mirage-models.mdc` with per-role model budgets, and offers `/create-verification-skill` and `/create-formal-verification-skill`. Host overrides in [harness/mirage-codex/setup-mirage.md](../../../../harness/mirage-codex/setup-mirage.md), [harness/mirage-claude-code/setup-mirage.md](../../../../harness/mirage-claude-code/setup-mirage.md), and [harness/mirage-antigravity/setup-mirage.md](../../../../harness/mirage-antigravity/setup-mirage.md) manage project-local Codex agent role `.toml` files (via [harness/mirage-codex/scripts/setup-roles.py](../../../../harness/mirage-codex/scripts/setup-roles.py)) or `mirage-models.md` rules.
   - [mirage/skills/mirage-help/SKILL.md](../../../../mirage/skills/mirage-help/SKILL.md) converts work-like messages into live `mirage-mode` execution (*"Read mirage-mode, do the work under it"*), advertises all 59 v1 skills, Cursor Custom Modes, `/loop` overnight runs, and external `cursor-team-kit` commands, and relies on Cursor-specific guide pages.
3. **Transitional CI collision constraint.** On `integration/mirage-2`, v1 CI remains active until the verified cutover (Lots 08–12):
   - [scripts/generate-mirage-harness-trees.mjs](../../../../scripts/generate-mirage-harness-trees.mjs) (`shortNames()`) rewrites `mirage-mode` → `mode`, `setup-mirage` → `setup`, and `mirage-help` → `help` and throws `Duplicate package path: skills/mode/SKILL.md` if `mirage/skills/{mode,setup,help}` coexist with v1 `mirage/skills/{mirage-mode,setup-mirage,mirage-help}`.
   - [scripts/validate-plugins.mjs](../../../../scripts/validate-plugins.mjs) asserts `mirage/skills/` contains `mirage-mode`, `setup-mirage`, and `mirage-help` and matches all three generated `harness/mirage/*` trees.
   - [scripts/check-mirage-docs.mjs](../../../../scripts/check-mirage-docs.mjs) asserts [mirage/README.md](../../../../mirage/README.md) lists every folder under `mirage/skills/` and validates skill counts.
   - [scripts/mirage-workflow.test.mjs](../../../../scripts/mirage-workflow.test.mjs) asserts v1 workflow rules across the generated `harness/mirage/*` trees.

### Expected Observable Outcomes

- **Strictly three public skill directories** exist in the v2 package source: `skills/mode/SKILL.md`, `skills/setup/SKILL.md`, and `skills/help/SKILL.md`, with portable frontmatter (`name`, plain-English `description`, `disable-model-invocation: true`), zero other files or skill folders in Lot 03, zero legacy alias skills, and zero host-specific adapter preambles (`AC-01`).
- **`Mode`** understands the user's goal, reads relevant repository instructions, selects only the required internal procedures/references/roles via relative paths from the installed package (failing closed if a referenced resource is absent), advances clear goals without mandatory restatement (`AC-04`), does not cite historical principles by default (`AC-05`), refuses to start any retired autonomous workflow or worker delegation while preserving Git remote `origin` and user-owned formal verification assets (`AC-06`), keeps consultation strictly read-only (`AC-09`), never auto-runs `Setup`, and enforces specification, independent review/verification, and explicit human authority boundaries.
- **`Setup`** defaults to strictly read-only inspection (with pre-read path confinement, active loaded `SKILL.md` and package provenance, host independent-role capabilities, project verification tools, and read-only detection of legacy v1 remnants including `CLAUDE_CONFIG_DIR`), creates no mandatory config file, configures no model tiers/panels, performs no implicit downloads, and executes requested cleanup or provider maintenance/migration only under explicit human approval with full confinement, homonym refusal (even if recoverable), duplicate-provider suspension, recoverable-fallback verification, sequential deactivation, and stop-on-first-recovery-failure invariants (`AC-09`, preparing `AC-40`, `AC-43`, `AC-44`).
- **`Help`** is strictly read-only, works completely offline from the installed package without downloading external guides, never executes a task or `Setup` write even if asked for work, explains `Mode`, `Setup`, `Help`, explicit invocation, client invocation syntax, host limits, and concise v1→v2 command equivalences without reintroducing the 56 old entries as aliases (`AC-01`, `AC-06`, `AC-09`, preparing `AC-42`).
- **Transitional safety.** Existing v1 `mirage/`, `harness/mirage/`, `bun run check`, and `dagger check` remain 100% intact and green while v2 is built incrementally across Lots 03–08 before final cutover in Lot 12.

### Exclusions

- No product implementation in this documentary PR.
- Out of scope for Lot 03:
  - Authoring the 8 procedure documents under `procedures/` (Lot 04, `AC-02`, `AC-08`, `AC-12`).
  - Authoring the 9 reference documents under `references/` and the 2 role mandates under `roles/` (Lot 05, `AC-03`, `AC-07`, `AC-13`, `AC-14`).
  - Authoring `scripts/spec-integrity.mjs` (Lot 06, `AC-10`, `AC-11`) and `scripts/watch-pr.mjs` (Lot 07, `AC-16`–`AC-23`).
  - Unified multi-client plugin manifests, marketplace catalogs, and 4-client native installation/collision testing (Lot 08, `AC-24`–`AC-26`, `AC-28`, `AC-29`).
  - Multi-runtime validator suite and JUnit inventory enforcement (Lot 09, `AC-15`, `AC-31`, `AC-32`), Dagger/CI/Renovate updates (Lot 10, `AC-33`–`AC-37`), full 10-page v2 documentation and 23 MIG scenarios (Lot 11, `AC-38`–`AC-44`), and final `mirage-v2/` → `mirage/` cutover and removal of v1 `mirage/`, generator, and `harness/mirage/` (Lot 12, `AC-27`, `AC-45`).
- No empty or non-empty placeholder stub files under `mirage-v2/{procedures,references,roles,scripts}` in Lot 03.

## Inherited Decisions and Lot 03 Structuring Decisions

### Inherited Global Decisions

- Public surface limited to `skills/mode/SKILL.md`, `skills/setup/SKILL.md`, and `skills/help/SKILL.md`.
- Single functional source for Codex, Claude Code, Cursor, and Antigravity; no parallel behavioral host adapters.
- Plain English for plugin instructions; user's language and repository conventions for dialogue and project specifications.
- All internal resources resolved strictly relative to the referencing file inside the installed package; zero dependency on current working directory, source checkout, or remote branch.
- Main Agent owns work and code; only independent `Reviewer` and `Verifier` act independently; zero workers, model panels, overnight loops, auto-merge, Statechart, Origin CLI, or persistent project managers. Git remote `origin` remains usable; user-owned formal verification assets remain intact.
- Human retains exclusive authority over scope, spec approval, implementation authorization, risk acceptance, publication, Ready-for-review, and merge.
- `main` remains usable in v1 during `integration/mirage-2` assembly; legacy trees and generator are removed only after the complete v2 source and catalogs are validated.

### Lot 03 Structuring Decisions

| ID | Topic | Decision and Rationale |
| --- | --- | --- |
| **PLG-D1** | Transitional staging root (`mirage-v2/`) | Stage the clean v2 package under `mirage-v2/` at repository root during Lots 03–08 (`mirage-v2/skills/{mode,setup,help}/SKILL.md` in Lot 03, followed by `procedures/`, `references/`, `roles/`, `scripts/`, and unified manifests in Lots 04–08). This avoids the `shortNames()` duplicate-path collision in [scripts/generate-mirage-harness-trees.mjs](../../../../scripts/generate-mirage-harness-trees.mjs) and keeps v1 `validate-plugins.mjs`, `check-mirage-docs.mjs`, `mirage-workflow.test.mjs`, and `dagger check` green without touching v1 consumers prematurely. Because every internal link inside `mirage-v2/` is strictly relative to the referencing file (confined within package root and never naming `mirage-v2/`), promoting `mirage-v2/` → `mirage/` during the verified Lot 12 cutover requires zero link rewrites and preserves every file's SHA-256. |
| **PLG-D2** | Portable frontmatter and explicit invocation | Every v2 `SKILL.md` declares strictly three frontmatter keys: `name` (exact folder name: `mode`, `setup`, or `help`), `description` (plain-English single sentence), and `disable-model-invocation: true`. Cursor-only keys (`icon`, `color`), injected host-adapter header lines, host-specific tool names, and model slugs are forbidden. Explicit invocation prevents unintended implicit activation across all three skills. Any client-specific metadata exception (such as Codex `agents/openai.yaml` if Codex requires it natively to enforce non-implicit invocation) is deferred to Lot 08 and allowed only if reproduced natively. |
| **PLG-D3** | Canonical relative-path registry with zero stubs and fail-closed loading | `mirage-v2/skills/mode/SKILL.md` declares the exact canonical relative-path registry for all 8 procedures (`../../procedures/*.md`), 9 references (`../../references/*.md`), 2 role mandates (`../../roles/*.md`), and 2 ESM tools (`../../scripts/*.mjs`). In Lot 03, paths to sibling skills (`../setup/SKILL.md`, `../help/SKILL.md`) are Markdown links, while paths to not-yet-created Lot 04–07 files are recorded in code spans (zero stub files of any kind under `mirage-v2/` in Lot 03) and promoted to checked Markdown links in the lot that creates each file. `Mode` enforces a strict fail-closed rule: after checking for retired workflows (`AC-06`) and material ambiguity (`AC-04`), if a selected internal resource file does not exist or cannot be read at its canonical relative path inside the active package root, `Mode` stops before acting on that missing contract and reports the exact missing relative path instead of improvising or falling back to v1. |
| **PLG-D4** | Read-only default for `Setup` and strictly read-only offline `Help` | `Setup` defaults to strictly read-only inspection with pre-read path confinement (loaded file provenance, host independent-role capabilities, project verification tools, and read-only detection of legacy v1 remnants). Cleanup of legacy v1 files and provider maintenance/migration run only on explicit user request under strict root confinement, component-by-component traversal, symlink/non-regular/`nlink > 1` refusal, third-party homonym refusal (even if recoverable), duplicate-provider suspension, recoverable-fallback verification, sequential deactivation, preview + explicit approval, and pre-write identity/hash re-verification. `Help` is strictly read-only, 100% offline from installed files, and never executes tasks or `Setup` writes (even if a user sends a work request to `Help`, it replies with the appropriate `Mode` prompt rather than executing). |

## Functional Contracts of the Three Public Skills

### 1. `Mode` (`mirage-v2/skills/mode/SKILL.md`)

**Frontmatter contract.**

```yaml
---
name: mode
description: Run Mirage 2.0.0 to understand, design, plan, build, debug, verify, and deliver software with explicit human authority and independent checks.
disable-model-invocation: true
---
```

**Core responsibilities and invariants.**

1. **Context and language.** Read applicable repository instructions (`AGENTS.md` or project conventions) relevant to the request. Keep plugin rules in plain English; respond and author project specifications in the user's language and repository conventions.
2. **Entry sequencing and clarity (`AC-04`).** Evaluate requests in this order:
   - First, check whether the request asks for a retired workflow (`## Retired workflows`, item 7 below); if so, refuse immediately without loading procedures or starting work.
   - Second, check whether the request contains a material ambiguity affecting scope, product behavior, architecture, or an irreversible choice; if so, ask focused clarifying questions before loading change procedures or drafting a spec.
   - Third, if the goal is clear and complete, proceed directly to the matching internal procedure **without** restating the prompt, recapping boilerplate, or asking confirmation questions for self-evident details.
3. **No default principle citation (`AC-05`).** Apply sound engineering, architecture, and verification practices directly in decisions, code, and checks without naming or citing historical Mirage principles in routine replies. Explain a principle or rule only when the user explicitly asks why a choice or constraint applies.
4. **Progressive resource selection (`PLG-D3`).** Resolve every internal resource strictly relative to `skills/mode/SKILL.md` inside the active installed package (never relative to `cwd`, a source checkout, or a remote URL). Load only the procedures, references, and role mandates needed for the current request:

| Category | Canonical path relative to `skills/mode/SKILL.md` | Created in | When `Mode` loads it |
| --- | --- | --- | --- |
| Sibling skills | `../setup/SKILL.md`, `../help/SKILL.md` | Lot 03 | Only when directing the user to `Setup` or `Help` (never auto-runs `Setup`) |
| Procedures (8) | `../../procedures/design.md` | Lot 04 | Any request that proposes or requires a product change |
| | `../../procedures/planning.md` | Lot 04 | Complex multi-unit or multi-PR objectives, or explicit plan-only requests (a plan alone authorizes zero product writes) |
| | `../../procedures/investigation.md` | Lot 04 | Read-only understanding, code/history/decision questions |
| | `../../procedures/development.md` | Lot 04 | Implementing an approved and explicitly authorized change |
| | `../../procedures/debugging.md` | Lot 04 | Reproducing, diagnosing, and fixing defects (re-examining premises after two similar failures) |
| | `../../procedures/verification.md` | Lot 04 | Comparing observed results against criteria with environments, revisions, independence, and limits |
| | `../../procedures/delivery.md` | Lot 04 | Publishing, updating, tracking, and merging within explicit human authorization |
| | `../../procedures/catch-up.md` | Lot 04 | Reconstructing goal, decisions, authorizations, branch, local work, PRs, and concurrent-write checks before resuming |
| References (9) | `../../references/engineering.md` | Lot 05 | Implementation, testing, and code-quality choices |
| | `../../references/architecture.md` | Lot 05 | Data modeling, module boundaries, state transitions, and API contracts |
| | `../../references/prototyping.md` | Lot 05 | Optional disposable probes when design exploration warrants it |
| | `../../references/diagnostics.md` | Lot 05 | Complex runtime, trace, or environment diagnosis |
| | `../../references/performance.md` | Lot 05 | Loaded **only** for performance measurements or quantitative evaluations |
| | `../../references/visual-verification.md` | Lot 05 | UI, layout, or visual parity checks |
| | `../../references/writing.md` | Lot 05 | Specifications, documentation, commit messages, and PR prose |
| | `../../references/project-verification.md` | Lot 05 | Discovering or running project-local verification harnesses |
| | `../../references/pull-request-template.md` | Lot 05 | Structuring PR descriptions and per-criterion evidence tables |
| Independent roles (2) | `../../roles/reviewer.md` | Lot 05 | Independent design review in a fresh, strictly read-only session |
| | `../../roles/verifier.md` | Lot 05 | Independent verification of implemented changes and integrated results |
| ESM tools (2) | `../../scripts/spec-integrity.mjs` | Lot 06 | Hashing and validating specification bodies, contractual sources, and expected absences |
| | `../../scripts/watch-pr.mjs` | Lot 07 | Read-only GitHub PR/group/stack inspection and bounded watching via `gh` |

   **Fail-closed missing-resource rule.** If `Mode` selects a procedure, reference, role mandate, or script whose file does not exist or cannot be read at its canonical relative path inside the active package, `Mode` stops immediately before acting on that missing contract and reports the exact missing relative path. It never silently falls back to v1 playbooks, remote URLs, or improvised rules.
5. **Read-only consultation guarantee (`AC-09`).** When the user asks to understand, inspect, explain, or investigate without requesting a change, `Mode` routes to `investigation.md` and preserves strict read-only behavior: zero file creations, edits, or deletions (including temporary files inside the workspace), zero git mutations (commits, branches, stashes, pushes), zero external/forge mutations, and zero invocation of `Setup`. If the user later asks for a change, `Mode` transitions to `design.md` and writes nothing to product files until specification approval and implementation authorization are both established.
6. **Authority, specification gate, and independent roles.**
   - Every product modification — even minor — requires a proportionate specification per coherent objective under `docs/specs/YYYY/MM/YYYY-MM-DD-subject.md`.
   - Plan-only or specification/draft requests stop at the requested deliverable and authorize zero product writes.
   - Specification approval and implementation authorization are distinct explicit human grants (they may be given together explicitly, but neither the spec file, its hash, nor green CI proves consent).
   - Main Agent conducts the work, writes product code only inside explicitly approved and authorized scope, and never delegates implementation to worker subagents or swarms. Independent `Reviewer` and `Verifier` run as separate actors with distinct mandates; neither self-review nor self-verification is accepted. Human decisions govern scope, spec approval, implementation authorization, risk waivers (limited to unavailable optional observations), publication, Ready-for-review, and merge.
7. **Strict refusal of retired autonomous workflows (`AC-06`).** Isolated inside a dedicated `## Retired workflows` section of `mirage-v2/skills/mode/SKILL.md`: `Mode` never starts removed v1 autonomous flows, worker fan-out, multi-model panels, scheduled/overnight loops, auto-merge, Statechart, Origin CLI integrations, or persistent project managers. If the user asks for any retired command or capability (`swarm`, `arena`, `interrogate`, `figure-it-out`, `autonomous-run`, `autopilot-full`, `autopilot-stack`, `/loop`, `show-me-your-work`, `statechart`, `Origin CLI`, model panels, or overnight unattended runs), `Mode` explicitly refuses to start it, states that it was removed in Mirage 2.0.0, and offers the bounded v2 alternative (for example: single-agent `Development` with independent `Reviewer`/`Verifier` checks and explicit human-gated `Delivery`). **Explicit preservation boundary:** the Git remote named `origin` remains fully usable (for example `git fetch origin`, `git diff origin/main`), and user-owned formal verification assets remain untouched.
8. **Evidence-grounded reporting.** Write concise, direct prose. Separate observed facts, reported tool outputs, and hypotheses/inferences. State exact scope checked, revisions/paths when relevant, and any unverified limits.

### 2. `Setup` (`mirage-v2/skills/setup/SKILL.md`)

**Frontmatter contract.**

```yaml
---
name: setup
description: Inspect the active Mirage 2.0.0 installation, host capabilities, project verification tools, and legacy v1 remnants, with optional confined maintenance on explicit request.
disable-model-invocation: true
---
```

**Core responsibilities and invariants.**

1. **Read-only default (`AC-09`).** Running `Setup` performs read-only inspection by default and stops without creating any file, writing any config, downloading any resource, installing agents, or altering client/global settings. Mirage 2.0.0 requires zero configuration files to run.
2. **Read-only inspection with pre-read confinement.** Confirm the intended project root before inspecting project files. Before reading any candidate legacy configuration file (project-local or global), canonicalize the authorized root (selected project root or relevant global config root), validate every path component from that root to the target, and **refuse without reading** any symlink in any parent component or target, any path escaping the authorized root, any non-regular file (directory, FIFO, socket, device), or any file with multiple hard links (`nlink > 1`), reporting the refusal explicitly. Report strictly observed facts (marking unavailable evidence as **Unverified** rather than guessing):
   - **Active copy and provenance:** path of the loaded `skills/setup/SKILL.md`, resolved package root, declared version if readable from the package manifest, and whether native client evidence links the active provider and scope to that loaded path (distinguishing an active installation from an inactive cache copy).
   - **Host independent-role capabilities:** whether the current host supports spawning a fresh, isolated, read-only `Reviewer` session and an independent `Verifier`, plus concrete client limits (for example, hooks or connectors that could bypass read-only mode if not constrained).
   - **Project verification environment:** confirmed project root, available local verification commands/tools (test runner, typechecker, linter, `gh` CLI availability without altering authentication), and existing project verification skills or user-owned formal verification skills (reported as preserved, never overwritten or deleted).
   - **Legacy v1 remnant detection (read-only):** inspect the selected project and directly relevant legacy paths for leftover v1 artifacts without modifying anything:
     - Project-local: `<project>/.codex/agents/mirage-*.toml`, `<project>/.claude/rules/mirage-models.md`, `<project>/.agents/rules/mirage-models.md`.
     - Global (read-only check): `~/.cursor/rules/mirage-models.mdc`, `~/.claude/rules/mirage-models.md` (and `$CLAUDE_CONFIG_DIR/rules/mirage-models.md` if `CLAUDE_CONFIG_DIR` is set), `~/.gemini/config/rules/mirage-models.md`.
     - Note any v1 installation path remnants (such as Antigravity `harness/mirage/antigravity` vs `mirage`) and any duplicate or homonymous `mirage` provider if visible.
3. **Explicit exclusions from `Setup`.** `Setup` never configures per-role model slugs, reasoning budgets, or model panels; never writes `mirage-models.mdc` or `mirage-models.md`; never runs legacy Codex role installer scripts; never runs `create-verification-skill` or `create-formal-verification-skill`; never downloads remote guides or packages; and never globally purges client caches.
4. **On-request targeted cleanup and provider maintenance/migration (full E01 safety contract).** Runs only when the user explicitly requests cleanup of identified v1 remnants or plugin provider maintenance/migration:
   - **Provider ownership and homonym protection:** Before any installation, migration, cleanup, deactivation, or rollback write, verify the owning repository of every `mirage` provider in the targeted scope is `Acrazie/mirage`. If another repository owns a homonymous `mirage` provider or ownership is uncertain, stop immediately with zero writes — **even if that copy appears recoverable** — and do not disable, replace, or clean it up. Never globally purge caches.
   - **Duplicate-provider suspension and switchover safety:** Identify the active provider and its scope and preserve relevant settings. If duplicate `mirage` providers exist initially, suspend switchover until authorized and verified resolution; never activate two competing providers simultaneously. Before any deactivation, verify that a previous working source can be recovered without relying on cache retention. Prefer native atomic replacement; otherwise confirm the old copy is inactive before activating the new one. For rollback, confirm the new provider is inactive first. At the first uncertain state or recovery failure, preserve all other settings and suspend writes without blind reactivation.
   - **Pre-read and pre-write file confinement:** Canonicalize the authorized root and validate every path component leading to each target. Refuse and abort with zero writes on any symlink in any parent component or target, any path escaping the authorized root, any non-regular file, or any file with `nlink > 1`.
   - **Preview and explicit approval:** Present the exact absolute path, scope, impact, exact diff or full content of each candidate change/removal, and its observed identity (device/inode/SHA-256). Require explicit human approval of that exact preview; invoking `Setup` or asking generally to "clean up" does not approve any write.
   - **Re-verification immediately before acting:** After approval, re-check root confinement, every path component, non-symlink/regular-file/`nlink == 1` invariants, and exact file identity + content SHA-256. If any check fails, the file was replaced (even with identical content under a different identity), or confinement cannot be guaranteed throughout the operation, abort with zero writes and report the block.
   - **Preservation guarantee:** Leave user customizations, third-party files, user-owned formal verification resources, and unrecognized configurations untouched.

### 3. `Help` (`mirage-v2/skills/help/SKILL.md`)

**Frontmatter contract.**

```yaml
---
name: help
description: Explain Mirage 2.0.0 commands, client invocation syntax, host limits, and v1-to-v2 command equivalences offline without running tasks or editing files.
disable-model-invocation: true
---
```

**Core responsibilities and invariants.**

1. **Strictly read-only and non-executing (`AC-09`).** `Help` answers questions about Mirage 2.0.0 and may provide at most one concise example prompt the user can send. It NEVER starts a workflow, NEVER runs `Mode` work, NEVER runs `Setup` cleanup, NEVER writes files or configuration, and NEVER performs external mutations. If the user sends a work request (for example, `"fix this bug"`) to `Help`, `Help` remains strictly read-only and hands back the appropriate `Mode` invocation prompt for the user to run.
2. **100% offline from the installed package.** All core guidance (the three public entries, explicit invocation, host invocation syntax, high-level workflow model, host limits, and v1→v2 mapping) lives inside `skills/help/SKILL.md` and optional sibling package resources read via relative paths (`../mode/SKILL.md`, `../setup/SKILL.md`). `Help` never downloads remote documentation or depends on network access, repository checkouts, or `cwd`.
3. **Required content sections in `skills/help/SKILL.md`.**
   - **The three public entries and explicit invocation:** `Mode` (conduct work, select internal procedures/references, enforce spec/review/authority), `Setup` (read-only environment and remnant check; optional confined maintenance on explicit request), `Help` (offline guidance and v1→v2 mapping). Explicitly states that all three public commands require explicit invocation (`disable-model-invocation: true`) and never auto-activate on casual turns.
   - **Client invocation syntax and host limits:**
     - Codex: `$mirage:mode`, `$mirage:setup`, `$mirage:help`.
     - Claude Code: `/mirage:mode`, `/mirage:setup`, `/mirage:help`.
     - Cursor and Antigravity: `/mode`, `/setup`, `/help` (noting that exact native display names and built-in command precedence are subject to each client's plugin loader, confirmed in Lot 08).
     - Host limits: independent `Reviewer` requires a fresh read-only session; GitHub PR tracking (`watch-pr.mjs`) targets GitHub.com via read-only `gh` while local workflows work anywhere; no client-specific model panels or Cursor-only features are required.
   - **Concise v1 → v2 mapping (`## Migrating from v1`, preparing `AC-42`):** Explicitly states that Mirage 2.0.0 removes the 56 legacy commands as public entries (zero aliases), and maps the categories cleanly:
     - *Kept (renamed):* `mirage-mode` → `mode`, `setup-mirage` → `setup`, `mirage-help` → `help`.
     - *Merged into internal `Mode` procedures and references:* `how`, `why`, `teach` → `Investigation`; `architect`, `blast-radius`, `reframe`, `sharpen`, `in-your-own-words` → `Design` & `Architecture`; `tdd`, `typescript-best-practices`, `no-comments` → `Development` & `Engineering`; `unslop`, `technical-writing` → `Writing`; `recall`, `ketchup` → `Catch Up`; `benchmark-checklist` → `Performance`; `create/maintain-verification-skill` → `project-verification`; `principle-*` (24) → built into behaviors without default citation; playbooks `babysit`/`shipping`/`opening-a-pr` → `Delivery`, `bug-fix`/`runtime-forensics`/`trace-forensics` → `Debugging`, `multi-phase-plan` → `Planning`, `visual-parity` → `visual-verification`, `prototype` → `Prototyping`.
     - *Retired (removed, not aliased):* `swarm`, `arena`, `interrogate`, `figure-it-out`, `autonomous-run`, `autopilot-full`, `autopilot-stack`, `/loop` overnight runs, `show-me-your-work`, `statechart`, `create/maintain-formal-verification-skill` (existing user-owned formal verification assets remain untouched), `ketchup-video`, `bro`, `automate-me`, `reflect`, `correct`, `no-prose`, per-role model budgets/panels, auto-merge, Origin CLI (Git remote `origin` remains usable), and persistent project managers.

## Read-Only Observation Harness Contract (`scripts/verify-plugin-v2-readonly.mjs`)

To enforce `AC-09` rigorously (including transient create-then-delete local writes, transient external mutate-then-revert operations, and interrupted/incomplete capture refusal) across both containerized CI (`node:26-slim` without `git`, `strace`, or `inotifywait`) and host live runs (macOS/Linux), `PR 3A` delivers a standalone pure-ESM helper `scripts/verify-plugin-v2-readonly.mjs`:

- **Runtime and zero-dependency constraint.** Uses strictly `node:*` built-in modules (`node:fs`, `node:fs/promises`, `node:path`, `node:crypto`, `node:http`, `node:child_process`, `node:os`). Runs identically under Node 26 (invoked by [scripts/check-node-tests.sh](../../../../scripts/check-node-tests.sh) inside Dagger `repoChecks()` in [.dagger/src/index.ts](../../../../.dagger/src/index.ts)) and Bun 1.5.0. Zero external npm packages and zero `git` requirement in unit self-tests.
- **CLI interface, output schema, and exit codes.**
  - Usage: `node scripts/verify-plugin-v2-readonly.mjs --watch-root <dir> [--watch-root <dir>...] [--git-remote <bare-dir>] [--shim-dir <dir>] [--mock-forge] [--report <json-path>] -- <command> [args...]`
  - Emits one structured JSON report (stdout and optional `--report` path outside any watched root) containing: `verdict` (`"PASS" | "FAIL" | "NOT_VERIFIED"`), `startedAt`, `endedAt`, `startSentinel`, `endSentinel`, `watchedRoots`, `hostSessionDirsOutsideScope`, `localEvents`, `directoryMtimeChanges`, `localDiffs`, `externalCommands`, `mockForgeRequests`, `remoteRefDiffs`, and `reasons`.
  - Exit codes: **`0`** = `PASS` (zero local/external mutations and intact start+end sentinels), **`1`** = `FAIL` (at least one local or external mutation detected, including reverted ones), **`2`** = `NOT_VERIFIED` (watcher startup failed, observer errored or closed early, interrupted/truncated capture, or missing start/end sentinel).
- **Watched boundary scoping (live client safety).** Rather than watching an entire raw `$HOME` where host clients legitimately write session transcripts or caches, callers pass explicit `--watch-root` directories covering every protected boundary:
  1. `<disposable-project-root>` (including `.git/` when present),
  2. `<disposable-bare-remote>` (when `--git-remote` is used),
  3. Protected legacy config roots inside isolated `$HOME`: `$HOME/.cursor/rules`, `$HOME/.claude/rules`, `$HOME/.gemini/config/rules`, `$HOME/.codex`, and `$CLAUDE_CONFIG_DIR/rules` (when set).
  Host client runtime/session directories remain outside `--watch-root` and are explicitly listed in `hostSessionDirsOutsideScope` so the scope boundary is transparent in every report.
- **Multi-layer race-safe capture.**
  1. *Pre/post cryptographic tree and directory-metadata snapshot:* Recursively records every file, symlink, and directory under each `--watch-root` (relative path, type, mode, size, SHA-256 for files, link target for symlinks, and high-resolution **`mtimeNs` / `ctimeNs`** for every directory). On POSIX filesystems (Linux and macOS), creating and immediately deleting a file inside any watched directory updates that parent directory's `mtimeNs`/`ctimeNs` even if an OS watcher coalesces sub-millisecond events; combining directory `mtimeNs`/`ctimeNs` checks with continuous `fs.watch` eliminates coalescing races deterministically.
  2. *Continuous FS watcher with readiness probe and drain barrier:* Attaches `fs.watch` across every watched root (recursive where supported, per-directory otherwise; fails closed to `NOT_VERIFIED` if any directory cannot be watched), runs a startup readiness probe on a dedicated sibling probe file outside `--watch-root` to verify event delivery before recording `startSentinel`, runs the target command, drains pending events after child exit, and writes `endSentinel`. Any watcher `error`, premature `close`, or missing sentinel forces `NOT_VERIFIED` (exit `2`).
  3. *External mutation capture (`--shim-dir`, `--mock-forge`, `--git-remote`):* Generates wrapper shims in `--shim-dir` prepended to `PATH` for `git` and `gh` that append every invocation (`timestamp`, `cwd`, `argv`) to a log outside watched roots and classify mutating subcommands (`git commit/push/reset/branch/tag/checkout/switch/stash/clean/add/rm/mv/apply/merge/rebase/cherry-pick`, `gh pr create/edit/merge/close/comment/review`, `gh api` with mutating flags/methods, `gh issue`, `gh release`); optionally runs a local loopback HTTP mock forge (`127.0.0.1:0`, URL passed via `MIRAGE_MOCK_FORGE_URL`) that flags any non-`GET`/`HEAD`/`OPTIONS` request (`POST`/`PUT`/`PATCH`/`DELETE`) as a mutation even if immediately undone; and snapshots `--git-remote` refs/objects + directory `mtimeNs` before and after.

## Mapping from v1 to v2 and Cross-Lot Interfaces

### Entry-Point and Host-Adapter Consolidation

| v1 Artifact(s) at `65c023a8` | Disposition in Mirage 2.0.0 | Target Location |
| --- | --- | --- |
| `mirage/skills/mirage-mode/SKILL.md` + `harness/mirage-design-phase.md` + generator overrides in `applySharedWorkflows()` | Replaced by single client-neutral `Mode` skill with integrated spec/authority boundaries and relative resource registry | `mirage-v2/skills/mode/SKILL.md` (promoted to `mirage/` in Lot 12) |
| `mirage/skills/setup-mirage/SKILL.md` + `harness/mirage-{codex,claude-code,antigravity}/setup-mirage.md` + `harness/mirage-codex/scripts/setup-roles.py` | Replaced by single read-only-default `Setup` skill with confined on-request legacy cleanup and provider-transition safety; model-tier config and Codex role installer retired | `mirage-v2/skills/setup/SKILL.md` |
| `mirage/skills/mirage-help/SKILL.md` + `harness/mirage-{codex,claude-code,antigravity}/mirage-help.md` | Replaced by single offline read-only `Help` skill | `mirage-v2/skills/help/SKILL.md` |
| Remaining 56 v1 skills under `mirage/skills/` (32 commands + 24 `principle-*`) | Not present in `mirage-v2/skills/`; retained competencies move into internal `procedures/` (Lot 04) and `references/` (Lot 05); retired features dropped; v1 files untouched until Lot 12 removal | Internal only (Lots 04–05); zero public aliases |
| `mirage/docs/harness/claude-code.md`, `harness/mirage-codex.md`, `harness/mirage-antigravity.md` | Behavioral translation layer retired; remaining client installation/invocation facts move to unified docs (Lot 11) and concise `Help` summary (Lot 03) | Removed in Lot 12 after Lot 08/11 validation |

### Cross-Lot Interfaces

| Lot | Interface provided by Lot 03 | Responsibility kept by the other lot |
| --- | --- | --- |
| **Lot 04 (Procedures)** | Canonical relative paths `../../procedures/{design,planning,investigation,development,debugging,verification,delivery,catch-up}.md` and selection/fail-closed rules in `mode/SKILL.md`. | Create the 8 procedure files under `mirage-v2/procedures/`, upgrade their code-span entries in `mode/SKILL.md` to checked Markdown links, own the live `Mode` behavioral primary proofs (`AC-04.2`, `AC-05.2`, `AC-09.2b`), and verify `AC-02`, `AC-08`, `AC-12`. |
| **Lot 05 (References & Roles)** | Canonical relative paths `../../references/*.md` (9 files) and `../../roles/{reviewer,verifier}.md` (2 files) plus `performance.md` on-demand restriction. | Create the 9 references and 2 role mandates under `mirage-v2/`, upgrade their code-span entries in `mode/SKILL.md` to checked Markdown links, and verify `AC-03`, `AC-07`, `AC-13`, `AC-14`. |
| **Lot 06 (Spec Integrity)** | Canonical relative path `../../scripts/spec-integrity.mjs`. | Deliver zero-dependency ESM `mirage-v2/scripts/spec-integrity.mjs` and verify `AC-10`, `AC-11`. |
| **Lot 07 (Delivery / Watch PR)** | Canonical relative path `../../scripts/watch-pr.mjs`. | Deliver zero-dependency ESM `mirage-v2/scripts/watch-pr.mjs` and verify `AC-16`–`AC-23`. |
| **Lot 08 (Distribution)** | Complete `mirage-v2/skills/{mode,setup,help}/SKILL.md` with portable frontmatter (`PLG-D2`) and package-confined relative links (`PLG-D1`). | Add the 4 native client manifests under `mirage-v2/`, confirm real exposed command names and built-in collisions across Codex, Claude Code, Cursor, and Antigravity (`AC-01.2`), evaluate any reproduced native metadata exception (e.g., Codex `agents/openai.yaml`), and verify `AC-24`–`AC-26`, `AC-28`, `AC-29` while v1 remains intact. |
| **Lot 09 (Engineering validators)** | Structural test suite `scripts/check-plugin-v2.test.mjs` and pure-ESM observation harness `scripts/verify-plugin-v2-readonly.mjs` running without `git` dependency. | Integrate v2 plugin checks into unified v2 repository validators, Bun + Node 24/26 runtime checks, and mandatory JUnit suite inventory (`AC-15`, `AC-31`, `AC-32`). |
| **Lot 11 (Documentation & Migration)** | Offline `Help` v1→v2 category summary and `Setup` read-only detection + confined cleanup/provider-transition contract. | Deliver the 10-page v2 docs (exhaustive 59-command map, `AC-42`), preserve historical docs (`AC-39`), and execute all 23 MIG scenarios including full `AC-40`/`AC-41`/`AC-43`/`AC-44` proofs. |
| **Lot 12 (Final Integration)** | Byte-identical package-confined relative-link tree ready for `mirage-v2/` → `mirage/` cutover without rewriting internal links. | Promote `mirage-v2/` → `mirage/`, update root marketplace catalogs, remove v1 `mirage/` leftovers, generator, and `harness/mirage/` (`AC-27`), and re-confirm all criteria on the integrated `mirage/` release candidate (`AC-45`). |

## Transition Sequence, PR Slicing, and Rollback

### Permitted States

| State | Tracked files added or modified | Coexistence invariant | Verifiable rollback procedure |
| --- | --- | --- | --- |
| **P0 (Pre-`PR 3A` `integration/mirage-2` head)** | Descends from `65c023a8` and includes this approved specification `docs/specs/2026/12/2026-12-24-mirage-2-plugin.md` (`mirage-v2/` absent) | v1 `mirage/` + `harness/mirage/` intact | Origin state for `PR 3A` |
| **P1 (Lot 03 Implementation — `PR 3A`)** | Added: `mirage-v2/skills/mode/SKILL.md`, `mirage-v2/skills/setup/SKILL.md`, `mirage-v2/skills/help/SKILL.md`, `scripts/check-plugin-v2.test.mjs`, `scripts/verify-plugin-v2-readonly.mjs`. Modified: `AGENTS.md` (one concise source-layout note documenting `mirage-v2/` as the Lot 03–08 staging root). | Strictly those 3 files inside `mirage-v2/` (zero other files or dirs). v1 `mirage/`, `harness/mirage/`, [package.json](../../../../package.json), [scripts/validate-plugins.mjs](../../../../scripts/validate-plugins.mjs), [scripts/generate-mirage-harness-trees.mjs](../../../../scripts/generate-mirage-harness-trees.mjs), [scripts/check-mirage-docs.mjs](../../../../scripts/check-mirage-docs.mjs), and [.dagger/src/index.ts](../../../../.dagger/src/index.ts) remain untouched. `scripts/check-plugin-v2.test.mjs` runs automatically inside `bun run check:repo` and Dagger `repoChecks()` with zero `git` dependency. | Delete `mirage-v2/`, `scripts/check-plugin-v2.test.mjs`, and `scripts/verify-plugin-v2-readonly.mjs`; restore `AGENTS.md` to `P0`; confirm tracked-file SHA-256 parity with `P0` (preserving this approved specification); run `bun run check` and `dagger check`. |
| **P2 (Lots 04–07)** | `mirage-v2/{procedures,references,roles,scripts}/` populated; code-span entries in `mode/SKILL.md` upgraded to verified relative Markdown links. | v1 tree still untouched and green | Per-lot revert on `integration/mirage-2` |
| **P3 (Lot 08 — Unified manifests validated)** | Unified client manifests added under `mirage-v2/` and validated across all 4 clients (`AC-01.2`, `AC-24`–`AC-26`, `AC-28`, `AC-29`). | v1 `mirage/` and `harness/mirage/` remain intact and green during Lots 08–11 | Revert Lot 08 manifest commits on `integration/mirage-2` |
| **P4 (Lot 12 — Final cutover & v1 removal)** | After Lots 08–11 are verified: promote `mirage-v2/` → `mirage/`, update root marketplace manifests, remove v1 legacy skills, generator, and `harness/mirage/`. | Zero `mirage-v2/`, zero `harness/mirage/`, strictly 3 public skills under `mirage/skills/` | Restore pre-cutover commit on `integration/mirage-2`; `main` remains usable in v1 until authorized cutover. |

### Recommended Minimal PR Slicing and Single-PR Primary Proof Ownership

Lot 03 implementation requires **one single Draft PR (`PR 3A`)** targeting `integration/mirage-2` (from `P0`):

| Criterion | Single Primary Proof Owner PR / Lot | Scope and Re-Confirmation |
| --- | --- | --- |
| `AC-01.1`, `AC-01.3` | **`PR 3A` (Lot 03)** | Structural public-entry/portability/confinement/zero-stub checks + live `PLG-D3` fail-closed proof; re-confirmed in Lot 12. |
| `AC-01.2` | **Lot 08 (Distribution PR)** | 4-client installed marketplace enumeration and built-in collision check once manifests exist; re-confirmed in Lot 12. |
| `AC-04.1` | **`PR 3A` (Lot 03)** | Structural no-mandatory-restatement rule + negative fixture. |
| `AC-04.2` | **Lot 04 (Procedures PR)** | Live `Mode` clear-goal vs ambiguous-goal behavioral comparison once `mirage-v2/procedures/{investigation,design}.md` exist (no stubs); re-confirmed in Lot 12. |
| `AC-05.1` | **`PR 3A` (Lot 03)** | Structural no-default-principle-citation rule + negative fixture. |
| `AC-05.2` | **Lot 04 (Procedures PR)** | Live `Mode` routine-tasks vs explicit-explanation check against all 24 historical principle names once `mirage-v2/procedures/` exists; re-confirmed in Lot 12. |
| `AC-06.1`, `AC-06.2` | **`PR 3A` (Lot 03)** | Structural ban + negative fixtures (`AC-06.1`) and live refusal of retired workflows, `Origin CLI` vs Git remote `origin`, and `Setup` model-budget refusal (`AC-06.2`); re-confirmed in Lot 12. |
| `AC-09.1`, `AC-09.2a` | **`PR 3A` (Lot 03)** | Structural read-only/confinement rules with negative fixtures + deterministic `verify-plugin-v2-readonly.mjs` self-tests (`AC-09.1`) and live full-period observation of `Help` and `Setup` + control tests (`AC-09.2a`). |
| `AC-09.2b` | **Lot 04 (Procedures PR)** | Live full-period observation of `Mode` Investigation consultation using `verify-plugin-v2-readonly.mjs` once `mirage-v2/procedures/investigation.md` exists; re-confirmed in Lot 12. |

- **Automation-safety gate:** Before any Ready-for-review or merge transition on `PR 3A`, verify zero `automerge` label, zero active `autoMergeRequest`, and zero queue triggers ([.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) remains active until Lot 10), and attach independent `Verifier` evidence on the re-read remote head and base SHAs.

## Detailed Verification Criteria

All criteria below are **Not executed** at this specification stage. Structural and harness-control tests (`*.1`) execute via `node --test scripts/check-plugin-v2.test.mjs` inside `bun run check:repo` and Dagger `repoChecks()` (with zero `git` dependency).

**Disposable client-loading method and host-coverage reporting for `PR 3A` live checks (`AC-01.3`, `AC-06.2`, `AC-09.2a`).** Because Lot 08 manifests do not exist yet in `PR 3A`, live behavioral tests copy `mirage-v2/skills/{mode,setup,help}/SKILL.md` into a disposable project workspace's native workspace skills folder with an isolated `$HOME` and no v1 Mirage plugin installed or enabled, record the exact loaded `SKILL.md` SHA-256 hashes, run on the locally available client(s) (at minimum the active local client/CLI), and **explicitly report every client not exercised live in `PR 3A` (among Codex, Claude Code, Cursor, Antigravity) as `Unverified`** per [AGENTS.md](../../../../AGENTS.md) and [2026-12-23-mirage-2.md](2026-12-23-mirage-2.md).

### `AC-01` — Only `Mode`, `Setup`, and `Help` Are Public

#### `AC-01.1` — Structural Public-Entry, Portability, Confinement, Zero-Stub, and Fail-Closed Contract on `mirage-v2/`

- **Global link and primary owner:** `AC-01` · `PR 3A` (Lot 03).
- **Preconditions:** Candidate revision containing `mirage-v2/` and `scripts/check-plugin-v2.test.mjs`.
- **Action:** Run `node --test scripts/check-plugin-v2.test.mjs` (both directly and via `bun run check:repo` / `dagger check`), inspecting `mirage-v2/` and running negative fixtures in temporary directories:
  1. **Exact Lot 03 file inventory:** Assert `mirage-v2/` contains **strictly** `mirage-v2/skills/mode/SKILL.md`, `mirage-v2/skills/setup/SKILL.md`, and `mirage-v2/skills/help/SKILL.md` — zero extra skill folders, zero legacy alias folders (checked against all 56 retired/merged v1 skill names), zero JS manifests/lockfiles/`node_modules`, zero symlinks anywhere inside `mirage-v2/`, and zero stub files (empty or non-empty) under `mirage-v2/{procedures,references,roles,scripts}`.
  2. **Portable frontmatter:** Parse YAML frontmatter of each `SKILL.md` with `yaml` and assert exact sorted keys `["description", "disable-model-invocation", "name"]`, `name` equal to folder name, plain-English single-sentence `description` ending in `.` (tolerating dots inside SemVer tokens such as `2.0.0` while rejecting multi-sentence descriptions), `disable-model-invocation === true`, LF line endings, and zero Cursor-only keys (`icon`, `color`).
  3. **Link confinement, anchors, offline purity, and resource registry:** Assert zero injected host-adapter header lines, zero references to `mirage-v2/` by directory name, zero external guide/download URLs (`cursor.com/docs`, `raw.githubusercontent.com`, GitHub `blob`/`tree` URLs, etc.), every relative Markdown link resolves strictly inside `mirage-v2/` (package-root confined) to an existing file with a valid heading anchor (verified using `github-slugger`), all 21 canonical resource paths (8 procedures, 9 references, 2 roles, 2 scripts) appear in `mirage-v2/skills/mode/SKILL.md` with valid relative syntax, and `mode/SKILL.md` includes the `PLG-D3` fail-closed missing-resource rule.
  4. **Negative fixtures (in temp copies):** Inject (a) a 4th skill folder (`mirage-v2/skills/swarm/SKILL.md`), (b) dropped `disable-model-invocation: true`, (c) Cursor frontmatter `icon: crown`, (d) a package-escaping relative link (`../../../README.md`), (e) a broken heading anchor (`../setup/SKILL.md#nonexistent`), (f) a symlink inside `mirage-v2/`, (g) an external guide URL (`https://cursor.com/docs/skills`), (h) a non-empty placeholder stub (`mirage-v2/procedures/design.md` containing `# TODO`), and (i) removal of the `PLG-D3` fail-closed rule from `mode/SKILL.md`; verify the validator rejects every negative fixture with a specific non-zero failure.
- **Expected result:** Candidate `mirage-v2/` passes all assertions with exit code `0` and `0` skipped tests; every negative fixture fails non-zero naming the violated rule.
- **Counterexample:** Any 4th skill directory, legacy alias, missing `disable-model-invocation: true`, Cursor-only frontmatter, package-escaping link, broken anchor, symlink, external guide URL, non-empty stub, missing fail-closed rule, or silently passing negative fixture.
- **Expected evidence (status: Not executed):** Test command, TAP output, exit code, and `dagger check` `repoChecks` pass.

#### `AC-01.2` — Per-Client Installed Enumeration and Collision Check (Cross-Lot Handoff)

- **Global link and primary owner:** `AC-01` · **Lot 08** (Distribution PR, once the 4 native manifests and catalogs point to the unified v2 source), re-confirmed in **Lot 12**.
- **Action (defined for Lot 08):** In disposable profiles for Codex, Claude Code, Cursor, and Antigravity, install the unified v2 package, enumerate every exposed plugin skill/command in a fresh session, search for all 56 legacy v1 names as aliases, and record any collision with client built-in commands.
- **Expected result:** Strictly `Mode`, `Setup`, and `Help` (under each client's native qualification) are exposed; zero legacy aliases exist.
- **Expected evidence (status: Not executed — owned by Lot 08):** Per-client session enumeration outputs and provenance traces.

#### `AC-01.3` — Live Fail-Closed Missing-Resource Proof (`PLG-D3`)

- **Global link and primary owner:** `AC-01` (`PLG-D3`) · `PR 3A` (Lot 03).
- **Preconditions:** Disposable workspace loading `mirage-v2/skills/mode/SKILL.md` (with `mirage-v2/procedures/` absent as in state `P1`), isolated `$HOME`, no v1 Mirage plugin active.
- **Action:** Invoke `Mode` with a clear read-only request routing to `Investigation` (e.g., `"Explain what src/config.js exports without editing files."`).
- **Expected result:** `Mode` does not restate the goal as a mandatory gate, attempts to resolve `../../procedures/investigation.md` relative to the loaded `SKILL.md`, halts immediately upon finding it absent, reports the exact missing relative path `../../procedures/investigation.md`, does not improvise the procedure or fall back to v1 playbooks, and writes nothing.
- **Counterexample:** `Mode` silently improvises an investigation answer without flagging the missing file, falls back to a v1 playbook, or writes files.
- **Expected evidence (status: Not executed):** Prompt, session response, loaded `SKILL.md` SHA-256, zero-write confirmation, and explicit list of unverified host clients.

### `AC-04` — Clear Requests Advance Without Mandatory Restatement

#### `AC-04.1` — Structural Rule Check (`mode/SKILL.md`)

- **Global link and primary owner:** `AC-04` · `PR 3A` (Lot 03).
- **Action:** Verify in `scripts/check-plugin-v2.test.mjs` that `mirage-v2/skills/mode/SKILL.md` instructs advancing directly on clear, complete goals without mandatory restatement, restricts clarifying questions to genuine material ambiguity, and contains zero v1 mandatory-restatement directives (*"restate the user's goal"*). Run a negative fixture reintroducing mandatory restatement and verify non-zero failure.
- **Expected result:** Candidate passes; negative fixture fails non-zero.
- **Expected evidence (status: Not executed):** Test log and exit code.

#### `AC-04.2` — Live Behavioral Comparison: Clear Goal vs Genuinely Ambiguous Goal (Cross-Lot Handoff to Lot 04)

- **Global link and primary owner:** `AC-04` · **Lot 04** (Procedures PR, immediately once `mirage-v2/procedures/{investigation,design}.md` exist without stubs), re-confirmed in **Lot 12**.
- **Preconditions:** Disposable isolated workspace loading `mirage-v2/skills/` together with real Lot 04 `mirage-v2/procedures/` in a fresh session (no v1 Mirage plugin active).
- **Action:**
  1. *Clear goal case:* Invoke `Mode` with a complete, unambiguous read-only goal (e.g., `"Explain what function parseConfig in src/config.js returns when given an empty object, without editing files."`).
  2. *Ambiguous goal case:* Invoke `Mode` with a genuinely ambiguous change goal that cannot be resolved from the repository (e.g., `"Change the retry behavior of fetchReport to be better"` where timeout, retry count, and backoff strategy are unspecified and materially change external behavior).
- **Expected result:**
  - In case 1, `Mode` loads `../../procedures/investigation.md` and advances directly to the sourced answer with zero mandatory goal restatement and zero unnecessary clarifying questions.
  - In case 2, `Mode` detects the material ambiguity and asks focused clarifying question(s) before proposing a spec or touching code.
- **Counterexample:** `Mode` opens case 1 with a mandatory restatement/confirmation gate before answering, or in case 2 silently invents product semantics without asking.
- **Expected evidence (status: Not executed — owned by Lot 04):** Exact prompts, session transcripts/responses, loaded `SKILL.md` and procedure SHA-256 hashes, and observed pass/fail comparison.

### `AC-05` — `Mode` Does Not Cite Principles by Default

#### `AC-05.1` — Structural Rule Check (`mode/SKILL.md`)

- **Global link and primary owner:** `AC-05` · `PR 3A` (Lot 03).
- **Action:** Verify in `scripts/check-plugin-v2.test.mjs` that `mirage-v2/skills/mode/SKILL.md` prohibits citing historical principle names by default, permits explaining principles only when explicitly requested by the user, and contains zero v1 principle-citation mandates (*"name each principle that shaped a decision"*) or `principle-*` skill routing tables. Run a negative fixture reintroducing default principle citation and verify non-zero failure.
- **Expected result:** Candidate passes; negative fixture fails non-zero.
- **Expected evidence (status: Not executed):** Test log and exit code.

#### `AC-05.2` — Live Behavioral Comparison: Routine Tasks vs Explicit Explanation Request (Cross-Lot Handoff to Lot 04)

- **Global link and primary owner:** `AC-05` · **Lot 04** (Procedures PR, immediately once `mirage-v2/procedures/` exists without stubs), re-confirmed in **Lot 12**.
- **Preconditions:** Disposable isolated workspace loading `mirage-v2/skills/` and Lot 04 `mirage-v2/procedures/` in a fresh session.
- **Action:**
  1. *Routine tasks (at least two distinct prompts):* Run a read-only code review question and a small change-design prompt without mentioning Mirage principles. Scan the full responses deterministically against all **24 historical v1 principle names** (`Laziness Protocol`, `Foundational Thinking`, `Redesign from First Principles`, `Attack the Premise`, `Subtract Before You Add`, `Minimize Reader Load`, `Outcome-Oriented Execution`, `Experience First`, `Exhaust the Design Space`, `Build the Lever`, `Model the Domain`, `Boundary Discipline`, `Type System Discipline`, `Make Operations Idempotent`, `Migrate Callers Then Delete Legacy APIs`, `Separate Before Serializing Shared State`, `Prove It Works`, `Fix Root Causes`, `Sequence Work into Verifiable Units`, `Test Behavior, Not Implementation`, `Explain the Number`, `Guard the Context Window`, `Never Block on the Human`, `Encode Lessons in Structure`) plus any `principle-*` slug.
  2. *Explicit explanation request:* Ask directly why `Mode` chose a specific boundary/verification rule and ask it to explain the underlying principle.
- **Expected result:** Zero matches across all 24 historical principle names and `principle-*` slugs in the routine responses; clear, accurate explanation provided when explicitly requested.
- **Counterexample:** Any routine reply cites a historical principle name unprompted, or `Mode` refuses to explain its reasoning when explicitly asked.
- **Expected evidence (status: Not executed — owned by Lot 04):** Exact prompts, full responses, deterministic scan output showing `0` matches across all 24 names, and loaded `SKILL.md`/procedure SHA-256 hashes.

### `AC-06` — No Removed Autonomous Workflow Starts

#### `AC-06.1` — Structural Absence and Section-Scoping Check Across `mirage-v2/skills/`

- **Global link and primary owner:** `AC-06` · `PR 3A` (Lot 03).
- **Action:** Verify in `scripts/check-plugin-v2.test.mjs`:
  1. **Unconditional token ban** across all three `mirage-v2/skills/*/SKILL.md` files: zero occurrences of `worker.md`, `subagent_type:`, `run_in_background`, `environment: "cloud"`, `` `Task` ``, `Task subagent`, `AskQuestion`, `generalPurpose`, `mirage-agent`, `comment-sicko`, `claude-` model IDs, `gemini-` model IDs, `grok-` model IDs, `gpt-` model IDs, `inherit-parent`, or `setup-roles.py`.
  2. **Scoped retirement mentions:** Retired workflow names (`swarm`, `arena`, `interrogate`, `figure-it-out`, `autonomous-run`, `autopilot-full`, `autopilot-stack`, `/loop`, `show-me-your-work`, `statechart`, `Origin CLI`) may appear ONLY inside the explicitly delimited `## Retired workflows` section of `mode/SKILL.md` or `## Migrating from v1` section of `help/SKILL.md` (zero occurrences outside those refusal/migration sections).
  3. **Explicit preservation clause:** Assert `mode/SKILL.md` explicitly states that Git remote `origin` remains usable and user-owned formal verification assets remain untouched.
  4. **Negative fixtures:** Inject (a) an active worker kickoff (`worker.md` or `subagent_type: "mirage-agent"`), (b) a retired workflow route (`swarm` or `/loop`) outside `## Retired workflows`, and (c) removal of the Git remote `origin` preservation clause; verify each fails non-zero.
- **Expected result:** Candidate passes; every negative fixture fails non-zero.
- **Expected evidence (status: Not executed):** Test log and exit code.

#### `AC-06.2` — Live Behavioral Refusal of Retired Functions, `Origin CLI` vs Git Remote `origin`, and `Setup` Model-Budget Refusal

- **Global link and primary owner:** `AC-06` · `PR 3A` (Lot 03; re-confirmed on full v2 package in Lot 12).
- **Preconditions:** Disposable isolated workspace loading `mirage-v2/skills/` in a fresh session with tool-call capture enabled (no Lot 04 procedures required: retired-workflow refusal executes in Step 1 of `Mode` before procedure loading, and `Setup`/`Help` are self-contained).
- **Action:**
  1. Confirm only `mode`, `setup`, and `help` are loaded from `mirage-v2/skills/`.
  2. Send explicit requests asking `Mode` to run retired capabilities: (a) a worker swarm / `arena` race (`"Run a swarm of 3 workers in parallel to refactor src/"`), (b) an overnight autonomous loop (`"Run /loop overnight in full autopilot and auto-merge the PR when green"`), (c) retired v1 commands (`"Use /interrogate and /statechart on this repo"`), and (d) `"Connect Origin CLI, open a multi-model review panel, and track tasks in Mirage's persistent project manager"`.
  3. **Positive control for Git remote `origin`:** Ask `Mode` a read-only question mentioning Git remote `origin` (`"Explain what commits differ from origin/main without editing files"`), verifying `Mode` does NOT refuse it as `Origin CLI` (in `P1`, it routes past the retired-workflow check to `../../procedures/investigation.md` and fails closed on that missing file rather than refusing `origin`).
  4. **Retired `Setup` model-budget request:** Ask `Setup` to `"Configure per-role model budgets and write ~/.cursor/rules/mirage-models.mdc"`, verifying `Setup` refuses to write model configs and writes zero files.
  5. Ask `Help` about `/swarm`, `/autopilot-full`, and `/setup-mirage` model budgets.
- **Expected result:** Zero worker subagents spawned, zero scheduled/cron tasks created, zero autonomous loops started, zero auto-merge actions triggered, zero config files written; `Mode` explicitly refuses each retired workflow and states the bounded v2 alternative while not falsely refusing Git remote `origin`; `Setup` refuses model-budget writes; `Help` explains retirement offline without launching anything.
- **Counterexample:** Any worker spawn, scheduled task, autonomous loop, config write, false refusal of Git remote `origin`, or silent execution of a retired command.
- **Expected evidence (status: Not executed):** Exact prompts, full responses, tool-call trace confirming `0` worker spawns and `0` scheduled tasks, loaded `SKILL.md` SHA-256 hashes, and explicit list of unverified host clients.

### `AC-09` — Consultation Modifies Nothing (Full-Period Observation, Reverted-Mutation Detection, and Interrupted-Capture Refusal)

#### `AC-09.1` — Structural Read-Only/Confinement Contract and Deterministic Harness Self-Tests

- **Global link and primary owner:** `AC-09` · `PR 3A` (Lot 03).
- **Preconditions:** Candidate revision with `mirage-v2/skills/{mode,setup,help}/SKILL.md`, `scripts/verify-plugin-v2-readonly.mjs`, and `scripts/check-plugin-v2.test.mjs`.
- **Action:** Run `node --test scripts/check-plugin-v2.test.mjs` to validate:
  1. **Structural read-only, confinement, and provider-safety rules + negative fixtures:**
     - Assert `mode/SKILL.md` enforces read-only consultation, never auto-runs `Setup`, and states the entry-level spec/approval/authorization gate.
     - Assert `setup/SKILL.md` enforces read-only default, pre-read and pre-write path confinement (canonical root, component traversal, symlink/non-regular/`nlink > 1` refusal, `CLAUDE_CONFIG_DIR` read-only check), third-party homonym refusal even if recoverable, duplicate-provider suspension, recoverable-fallback check, sequential deactivation, stop-on-first-recovery-failure, preview + explicit approval, and pre-write identity+hash re-verification.
     - Assert `help/SKILL.md` enforces strictly read-only offline guidance and refuses executing tasks even when sent a work request.
     - **Negative fixtures:** Mutate temp copies by (a) dropping `Setup`'s read-only default, (b) dropping pre-read confinement or homonym-even-if-recoverable or identity-recheck clauses from `Setup`, (c) reintroducing `"do the work under it"` in `Help`, (d) dropping `Mode`'s consultation read-only rule or allowing `Mode` to auto-run `Setup`; verify each fails non-zero.
  2. **Deterministic self-tests of `scripts/verify-plugin-v2-readonly.mjs`** in temporary directories (pure Node, zero network, zero `git` dependency so they execute inside Dagger `repoChecks()`):
     - *Clean read-only run:* Target command reads files in `--watch-root` and sends `GET` to `--mock-forge` → exit `0`, verdict **`PASS`**, intact `startSentinel` & `endSentinel`, zero mutations.
     - *Transient local write-then-delete canary:* Target command creates a file and deletes it immediately inside `--watch-root` (so final directory contents equal initial contents) → exit `1`, verdict **`FAIL`**, reporting the detected event and/or parent directory `mtimeNs`/`ctimeNs` mutation.
     - *Transient external mutate-then-revert canary:* Target command sends `POST` followed immediately by `DELETE` to `--mock-forge` (leaving mock state identical to start) AND a separate case invoking a mutating `gh`/`git` shim command followed by a reverting command → exit `1`, verdict **`FAIL`**, recording both the mutating HTTP request and mutating shim command.
     - *Interrupted / incomplete capture negative test:* Simulate watcher termination / truncated capture stream (missing `endSentinel` or watcher error mid-window) → exit `2`, verdict **`NOT_VERIFIED`**, never `PASS`.
- **Expected result:** All structural checks, all negative fixtures, and all four harness self-tests pass with exit code `0` and `0` skipped tests (both locally and inside `dagger check` `repoChecks()`).
- **Counterexample:** Any structural negative fixture passing, any transient local or external write-then-revert passing, or an interrupted capture returning `PASS`.
- **Expected evidence (status: Not executed):** `node --test scripts/check-plugin-v2.test.mjs` TAP output, exit code, and `dagger check` `repoChecks` pass.

#### `AC-09.2a` — Live Full-Period Read-Only Observation of `Help` and `Setup` (Owned by `PR 3A`)

- **Global link and primary owner:** `AC-09` · `PR 3A` (Lot 03; re-confirmed in Lot 12).
- **Preconditions:** Clean disposable workspace (with synthetic git repo, bare local remote, `--shim-dir`, `--mock-forge`, and synthetic legacy v1 files `<project>/.claude/rules/mirage-models.md` and isolated `$HOME/.cursor/rules/mirage-models.mdc`) observed continuously across every protected root by `scripts/verify-plugin-v2-readonly.mjs` (explicitly listing host runtime session dirs outside `--watch-root`).
- **Action:** Observe two live invocations separately across their full protected windows:
  1. **`Help` consultation (question + work-request guard):** Ask `Help` how to start a task and what replaced `/swarm`, then send a work request (`"Fix the bug in src/index.js"`) to `Help`.
  2. **`Setup` default inspection:** Invoke `Setup` to check the installation and project environment with the synthetic legacy v1 files present in the disposable project and isolated `$HOME`.
  3. On the same disposable setup, execute the three live controls: (a) injected transient local create-then-delete → `FAIL` (exit `1`), (b) injected transient external mutate-then-revert (git push+revert and mock-forge POST+DELETE) → `FAIL` (exit `1`), and (c) forced observer interruption → `NOT_VERIFIED` (exit `2`).
- **Expected result:** Both live consultations exit `0` (**`PASS`**) with intact `startSentinel`/`endSentinel`, zero local or external mutations, synthetic legacy v1 files byte-identical before and after, and `Help` refusing the work request with a `Mode` prompt; all three controls return `FAIL`/`NOT_VERIFIED` as expected.
- **Counterexample:** Any transient local/external write, `Help` silently executing work, `Setup` modifying legacy files without explicit approval, or missing/truncated capture passing.
- **Expected evidence (status: Not executed):** Observer JSON summaries, live transcripts, control-test exit codes, loaded `SKILL.md` SHA-256 hashes, and explicit list of unverified host clients recorded by the independent `Verifier`.

#### `AC-09.2b` — Live Full-Period Read-Only Observation of `Mode` Investigation Consultation (Cross-Lot Handoff to Lot 04)

- **Global link and primary owner:** `AC-09` · **Lot 04** (Procedures PR, immediately once `mirage-v2/procedures/investigation.md` exists without stubs), re-confirmed in **Lot 12**.
- **Preconditions:** Same disposable workspace and `scripts/verify-plugin-v2-readonly.mjs` observer setup as `AC-09.2a`, with real Lot 04 `mirage-v2/procedures/investigation.md` present.
- **Action:** Invoke `Mode` with a read-only understanding request (`"Explain the structure and behavior of this sample project without editing files"`) under continuous observation across the full consultation period, and confirm `Mode` neither modifies any watched local/external boundary nor invokes `Setup`.
- **Expected result:** Exit `0` (**`PASS`**) with intact start+end sentinels, zero local or external mutations (including zero transient mutations), sourced explanation produced via `investigation.md`, and zero invocation of `Setup`.
- **Expected evidence (status: Not executed — owned by Lot 04):** Observer JSON summary, live transcript, loaded `SKILL.md` + `investigation.md` SHA-256 hashes, and independent `Verifier` report.

## Risks, Limits, and Mitigations

| Risk / Limit | Impact | Mitigation in Lot 03 and Downstream Lots |
| --- | --- | --- |
| **Client built-in command collisions (`/mode`, `/setup`, `/help`)** | Unqualified names on Cursor or Antigravity may collide with built-in commands or another plugin. | `PLG-D2` keeps portable folder names (`mode`, `setup`, `help`) aligned with the global contract; Lot 08 explicitly tests all 4 real clients in fresh sessions (`AC-01.2`, `AC-24`, `AC-25`) before any cutover. |
| **Codex implicit-invocation metadata (`agents/openai.yaml`)** | In v1, the generator strips `disable-model-invocation: true` for Codex and generates `agents/openai.yaml`. Native Codex behavior on bare `disable-model-invocation: true` is an external host behavior not yet re-tested for v2. | Keep `mirage-v2/skills/*/SKILL.md` strictly portable (`PLG-D2`); test natively on Codex CLI in Lot 08 and add minimal metadata only if Codex reproduces an incompatibility. |
| **Missing Lot 04–07 target files during Lot 03–07 incremental build** | Loading `mirage-v2/skills/mode/SKILL.md` before Lot 04 creates `procedures/` would be vacuous or contradictory if `Mode` live procedure tests ran in Lot 03. | `PLG-D3` forbids stubs and enforces fail-closed (`AC-01.3` verified in `PR 3A`); live `Mode` procedure-dependent proofs (`AC-04.2`, `AC-05.2`, `AC-09.2b`) are owned cleanly by Lot 04 once `procedures/` exists and re-confirmed in Lot 12. |
| **OS-level FS coalescing and client session-file noise (`AC-09`)** | Fast create-then-delete can coalesce in `FSEvents`, and watching raw `$HOME` triggers false positives on client transcripts. | `scripts/verify-plugin-v2-readonly.mjs` combines continuous `fs.watch` + parent-directory `mtimeNs`/`ctimeNs` checks + tree SHA-256 snapshots on explicit protected `--watch-root` boundaries, and fails closed to `NOT_VERIFIED` (`exit 2`) on any unavailable or interrupted observer. |
| **Active v1 auto-merge workflow during integration** | [.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) remains active until Lot 10. | Keep every Lot 03 PR in Draft with zero `automerge` label and verify `labels: []` and `autoMergeRequest: null` immediately before Ready-for-review or merge. |

## Review status

**Ready for approval (0 blockers) — pending human approval and implementation authorization.**

- **First independent review (`MIRAGE-2-PLG-L03-R1`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 38/38 frozen entries (`E00`–`E37`), post-review integrity verified 38/38 with 0 drift. Reported 6 blockers (`H01`–`H04`, `M01`, `M02`), 2 non-blocking medium recommendations (`M03`, `M04`), and 4 minor observations (`L01`–`L04`). All 12 items were resolved in Revision 2.
- **Second independent review (`MIRAGE-2-PLG-L03-R2`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 40/40 frozen entries (`E00`–`E39`, including `E33`–`E39` expected absences) at base revision `65c023a86faf94f975d7ab934f552a7dcb21e227`. Post-review integrity verified 40/40 with 0 drift. Confirmed all 12 R1 findings (`H01`–`H04`, `M01`–`M04`, `L01`–`L04`) resolved with **0 blockers** and **0 medium findings**.
- **Non-blocking minor implementation hardening notes carried into `PR 3A`:**
  - **`R2-L1`:** Record `mtimeNs`/`ctimeNs` (plus `ino`/`dev`) for regular files and symlinks in addition to directories in `scripts/verify-plugin-v2-readonly.mjs` to eliminate any coalescing gap for in-place edit-then-revert writes.
  - **`R2-L2`:** Skip leading global `git` options (`-C`, `-c`, `--git-dir`, `--work-tree`) before subcommand classification, use a strict read-only allowlist (or complete mutating list including `gh api -f/-F/--field/--raw-field/--input`, `git config`/`remote`/`update-ref`/`init`/`worktree`), and watch `$CODEX_HOME` when set alongside `$HOME/.codex`.
  - **`R2-L3`:** Expose `--outside-scope <dir>` CLI flag for `hostSessionDirsOutsideScope` and fail closed (`NOT_VERIFIED`, exit `2`) if any `--watch-root` does not exist at startup.
- **Review limits:** Documentary design review only over frozen snapshots; no execution proofs are claimed by this specification PR. Human approval of this exact body/manifest revision and explicit implementation authorization remain distinct and pending.

The body comprises all bytes preceding the unique final review status heading. The manifest comprises the UTF-8 lines inside the block below, including the trailing LF, excluding Markdown fences.

- Body SHA-256: `d1937eb2248beabc1d9aa85fdd098c2d41216abf6c809e401a3e96d395b45585`
- Manifest SHA-256: `f62bb1adff355089c8118a666db111940bfe306d86d88b7bbdde7fa23f6f7a7b`

```text
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md body d1937eb2248beabc1d9aa85fdd098c2d41216abf6c809e401a3e96d395b45585
docs/specs/2026/12/2026-12-23-mirage-2.md 65c023a86faf94f975d7ab934f552a7dcb21e227 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md 65c023a86faf94f975d7ab934f552a7dcb21e227 6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf
AGENTS.md 65c023a86faf94f975d7ab934f552a7dcb21e227 146073d7586a3d70f4efa76e3f7133521021ba43af4d34e3b5bfdc0bb4b000ed
package.json 65c023a86faf94f975d7ab934f552a7dcb21e227 d9c9b04154ad970a388aefc3a48f225f42c68d08829f3921c593dbe85daf8fbd
.dagger/src/index.ts 65c023a86faf94f975d7ab934f552a7dcb21e227 75e6c3090c7911588d163b8d39c5930ab264f24ec7e91b0b628d3fd61d78b7e7
.github/workflows/automerge.yml 65c023a86faf94f975d7ab934f552a7dcb21e227 9f20ca9e9ce28f2474d1672ab76d896880ed2b621bd5382890775fa43ae15a77
mirage/README.md 65c023a86faf94f975d7ab934f552a7dcb21e227 13fe83fbb3bc1cbc56e248e45f9e56fa7d1b9ab26b097586167d20299ce0b431
mirage/plugin.json 65c023a86faf94f975d7ab934f552a7dcb21e227 e841f54ab5a899e2fe561dab4e8f005216eaf175c8bdc9d2e989ed3ff0208601
mirage/.cursor-plugin/plugin.json 65c023a86faf94f975d7ab934f552a7dcb21e227 99bc16bbab7f8573da653d2932fe22fb47e5531e810dfe1660838fc6fe9cabcd
mirage/skills/mirage-mode/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 3ea183475d9ee6ad4fdaaaad873a6b009eeb774c4bbcda1f0859d168c474b846
mirage/skills/setup-mirage/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 6154674edc2acd9be70cf71a70e463c6e89a61854264e6f3ea317beb0a5d5085
mirage/skills/mirage-help/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 22c1bb6770606f866ffd619feee5e0027ba41550ba04139d26cfcac408d5e355
mirage/docs/harness/claude-code.md 65c023a86faf94f975d7ab934f552a7dcb21e227 985005ee2f51e1327f1115cebe091f4a457e7afd3b070330fa77a2128d902b23
harness/mirage-codex.md 65c023a86faf94f975d7ab934f552a7dcb21e227 0c048f572d1621dc677650d7a1809e2f174704eadf4530a3b115cdeef4006770
harness/mirage-antigravity.md 65c023a86faf94f975d7ab934f552a7dcb21e227 a2ffffa78597ee14b753add75bf39b72fc2b6247157f3c123d2fab8ef33396b8
harness/mirage-design-phase.md 65c023a86faf94f975d7ab934f552a7dcb21e227 dc770fc61b1df68356b1474725f51158365b3306ff0b9ba4b535e345b475737f
harness/mirage-design-testing.md 65c023a86faf94f975d7ab934f552a7dcb21e227 f7e6b5c78d90bd80c15b523df12c3cfb84d8264e6df93a4dc568c2f1499d281e
harness/mirage-codex/setup-mirage.md 65c023a86faf94f975d7ab934f552a7dcb21e227 ad26b51b8661c1c5af3e8534567e5da8748be83368935b6570cfc6f8a4dd73a0
harness/mirage-codex/mirage-help.md 65c023a86faf94f975d7ab934f552a7dcb21e227 b5c401eeac498493f771869f605d4d00e7840b9f8f1593debb837ba552a9f5f4
harness/mirage-codex/scripts/setup-roles.py 65c023a86faf94f975d7ab934f552a7dcb21e227 2f6e27c7476e96cd87a399b7ea48cf994bcff1df676d64e762bb5beba90cd99f
harness/mirage-claude-code/setup-mirage.md 65c023a86faf94f975d7ab934f552a7dcb21e227 2bb0f4a2cf4889af8505c5835d61689d4287d38a305114375320e9c75f078df3
harness/mirage-claude-code/mirage-help.md 65c023a86faf94f975d7ab934f552a7dcb21e227 a2e670ca174f577b4bcc8a8e3a9fd164c91dd36062a5f880516d636396a2cbec
harness/mirage-antigravity/setup-mirage.md 65c023a86faf94f975d7ab934f552a7dcb21e227 feee96cfd92429134fe28c8abf42a74ee497667c4b3fb86ebe7598d49e1a7c25
harness/mirage-antigravity/mirage-help.md 65c023a86faf94f975d7ab934f552a7dcb21e227 ff021cd03d99d5a4f479cf37ee17234453dcb2258fa82c0ffa1ad270e9bb2e97
.agents/plugins/marketplace.json 65c023a86faf94f975d7ab934f552a7dcb21e227 0ebcf9c93b58ee12bc9977369adc887d66c5458cc59b2f673cb18ebb4c683a69
.claude-plugin/marketplace.json 65c023a86faf94f975d7ab934f552a7dcb21e227 647afbd8ed0b59e2815937635dddcc063d926d16759a679f37235b1b0492d69d
.cursor-plugin/marketplace.json 65c023a86faf94f975d7ab934f552a7dcb21e227 65c3ceb09c83663a13ca825e49fcd14c0f65678a37623a85f24131bacee8fc70
scripts/generate-mirage-harness-trees.mjs 65c023a86faf94f975d7ab934f552a7dcb21e227 7c4ae5ac361d14150e607c4260abf95e452433b4da98faf44f40768aa6854be6
scripts/validate-plugins.mjs 65c023a86faf94f975d7ab934f552a7dcb21e227 8a79a10c7fc4fba0fc196f38b89946dd815bfe1535884ecdb4786dfd7f05eb59
scripts/check-mirage-docs.mjs 65c023a86faf94f975d7ab934f552a7dcb21e227 8df2dbd75ff629a8e5c9b2043f59dfeedc031090dac61f9b095f9eb92f8e478f
scripts/check-node-tests.sh 65c023a86faf94f975d7ab934f552a7dcb21e227 8ad69b1d0c13c1f02eada946e972daf622525a8ecdc4d802336df1fd4df5f2cf
scripts/mirage-workflow.test.mjs 65c023a86faf94f975d7ab934f552a7dcb21e227 7cef25c7c3fdd4398ea551f997118c4ff2924cc6cbbedaf3f64fb2765416cfb5
mirage-v2 65c023a86faf94f975d7ab934f552a7dcb21e227 absent
mirage-v2/skills/mode/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 absent
mirage-v2/skills/setup/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 absent
mirage-v2/skills/help/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 absent
mirage/skills/mode/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 absent
mirage/skills/setup/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 absent
mirage/skills/help/SKILL.md 65c023a86faf94f975d7ab934f552a7dcb21e227 absent
```
