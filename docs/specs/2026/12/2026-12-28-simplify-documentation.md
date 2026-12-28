# Mirage — Simplify and Update Documentation

## Problem

1. **Outdated version strings and v1 migration clutter.** Active repository documentation ([README.md](../../../../README.md), [AGENTS.md](../../../../AGENTS.md), [docs/README.md](../../../README.md), [docs/01-install.md](../../../01-install.md), [docs/04-multiple-prs.md](../../../04-multiple-prs.md), [docs/05-how-mirage-works.md](../../../05-how-mirage-works.md), [docs/06-reference.md](../../../06-reference.md), [docs/07-migration.md](../../../07-migration.md), [docs/08-contributing.md](../../../08-contributing.md), [docs/diagrams/v2/overview.svg](../../../diagrams/v2/overview.svg), [docs/diagrams/v2/entry.svg](../../../diagrams/v2/entry.svg), [docs/diagrams/v2/migration.svg](../../../diagrams/v2/migration.svg)) and plugin entry files ([mirage/README.md](../../../../mirage/README.md), [mirage/skills/mode/SKILL.md](../../../../mirage/skills/mode/SKILL.md), [mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md), [mirage/skills/help/SKILL.md](../../../../mirage/skills/help/SKILL.md)) hardcode `"Mirage 2.0.0"` (even though the plugin is `2.1.0`) and carry v1 migration guides, rollback manuals, and 59-skill v1-to-v2 equivalence tables that add unnecessary noise when users simply install or update Mirage.
2. **Stale component inventory and manifest path in docs.** [docs/05-how-mirage-works.md](../../../05-how-mirage-works.md) lists `setup` under `procedures/` instead of `planning`, and lists non-existent `references/` names (`typescript`, `testing`, `review`, `verification`, `git`, `migration`, `host-limits`) instead of the 9 actual files in `mirage/references/` (`architecture`, `diagnostics`, `engineering`, `performance`, `project-verification`, `prototyping`, `pull-request-template`, `visual-verification`, `writing`). [docs/06-reference.md](../../../06-reference.md) also lists `.antigravity-plugin/plugin.json` for Antigravity instead of `plugin.json`.
3. **Inconsistent client invocation syntax.** [mirage/skills/help/SKILL.md](../../../../mirage/skills/help/SKILL.md) lists `/mode`, `/setup`, `/help` for Cursor and Antigravity (including `/mode` in its example prompt), whereas [README.md](../../../../README.md), [docs/README.md](../../../README.md), [docs/01-install.md](../../../01-install.md), and [docs/06-reference.md](../../../06-reference.md) list `/mirage:mode`, `/mirage:setup`, `/mirage:help`.

## Prior decisions

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) | Single-source plugin with 3 entries (`mode`, `setup`, `help`), retired-workflow refusal, and active v1 migration/equivalence guidance. | Superseded | Partial replacement: drop the active v1 migration guide and 59-skill v1-to-v2 map from user documentation; preserve the single-source plugin architecture, 3 public entries, and retired-workflow refusal in `mode`. |
| [Plugin](2026-12-24-mirage-2-plugin.md) | Skill wording with `"Mirage 2.0.0"` labels and `## Migrating from v1` in `help/SKILL.md`. | Superseded | Partial replacement: remove `"Mirage 2.0.0"` version labels from `mirage/skills/{mode,setup,help}/SKILL.md` and remove `## Migrating from v1` from `help/SKILL.md`; preserve read-only/offline guards, path confinement, homonym protection, and `mode` retired-workflow refusal. |
| [Documentation and Migration](2026-12-27-mirage-2-docs-migration.md) | 10-page v1-migration docs suite (`AC-38`, `AC-42`), `migration.svg`, 59-skill map, and `AC-39` historical preservation. | Superseded | Partial replacement: replace the 10-page v1-migration suite (`AC-38`) and 59-skill map (`AC-42.1`) with a 9-page version-neutral suite (`07-migration.md` and `migration.svg` removed; `08-contributing.md` → `07-contributing.md`; `09-verification.md` → `08-verification.md`; `scripts/check-docs-v2.test.mjs` updated). Preserve `AC-39` historical specs (`2026-12-17`–`2026-12-21`), `LICENSE`, `mirage/LICENSE`, published `CHANGELOG.md` v1.0.0, `cliff.toml`, and `scripts/check-migration-v2.test.mjs` safety tests. |
| [Cutover and release](2026-12-27-mirage-2-cutover-release.md) | Single-source `mirage/` layout (`AC-27`, `AC-30.8`) and historical link preservation (`CUT-D4`), with `PR 12B` rollback referencing `docs/07-migration.md`. | Superseded | Partial replacement: removing `docs/07-migration.md` supersedes only the active link target in `Rollback PR 12B` (preserved via historical link record in `scripts/documentation-link-context.json`); preserve the `mirage/` single-source layout (`AC-27`), `AC-30.8` Bun layout, and historical preservation invariants. |
| [PR Workflow Improvements](2026-12-27-pr-workflow-improvements.md) | Document `commit-msg`, `pre-push`, `bun run hooks:install`, `bun run check:pr`, and `labels.yml` in contributing docs. | Preserved | Retain all contributing, hooks, `check:pr`, and `labels.yml` documentation in the renumbered `docs/07-contributing.md`. |
| [Specification language and prior decisions](2026-12-28-specification-language-and-prior-decisions.md) | Write new specifications in plain English and record prior-decision dispositions while keeping dialogue in the user's language. | Preserved | This specification is authored in plain English with explicit prior-decision dispositions; interactive discussion and approval summary stay in French. |

## Scope and exact changes

### Documentation layout (9 pages under `docs/`)

- Remove `docs/07-migration.md` and `docs/diagrams/v2/migration.svg`.
- Renumber `docs/08-contributing.md` → `docs/07-contributing.md` and `docs/09-verification.md` → `docs/08-verification.md`.
- Update all internal, index, and prev/next navigation links across `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `docs/README.md`, and `docs/01-install.md` through `docs/08-verification.md`.
- Record a historical link entry in `scripts/documentation-link-context.json` for [Cutover and release specification](2026-12-27-mirage-2-cutover-release.md) linking to `../../../07-migration.md` (with its exact commit SHA, target SHA-256, and `sourceSha256`) so `bun run check:docs` passes with `0 problems` without altering historical specifications.

### Version-neutral, straightforward prose

- Replace `"Mirage 2.0.0"` with `"Mirage"` across `README.md`, `AGENTS.md`, `docs/*.md`, `docs/diagrams/v2/overview.svg`, and `mirage/skills/{mode,setup,help}/SKILL.md`.
- Simplify `docs/01-install.md` to direct install and update steps for Codex, Claude Code, Cursor, and Antigravity; remove v1 migration, rollback, `legacy v1`, and `harness/mirage/antigravity` references while keeping fresh-session verification and duplicate-provider checks concise.
- Remove `"Mirage 2.0.0"`, `"v1 multi-tree generator and 59-skill catalog"`, `"zero legacy aliases"`, and `"legacy v1 remnants"` from `docs/05-how-mirage-works.md`, and fix its architecture table to list the exact 8 procedures (`investigation`, `design`, `planning`, `development`, `debugging`, `verification`, `delivery`, `catch-up`) and 9 references (`architecture`, `diagnostics`, `engineering`, `performance`, `project-verification`, `prototyping`, `pull-request-template`, `visual-verification`, `writing`).
- Remove the v1-to-v2 command map and retired v1 skill/playbook tables from `docs/06-reference.md`; fix Antigravity's manifest filename from `.antigravity-plugin/plugin.json` to `plugin.json`; keep `docs/06-reference.md` focused on client invocation syntax, public entries (`mode`, `setup`, `help`), host limits, and core boundaries.
- Update `docs/diagrams/v2/overview.svg` (title `Mirage Overview`) and `docs/diagrams/v2/entry.svg` (remove `"no legacy aliases"`, `"Preview legacy remnants"`, and `"v1 to v2 lookup"`).
- Align Cursor and Antigravity invocation syntax across `README.md`, `docs/README.md`, `docs/01-install.md`, `docs/02-first-task.md`, `docs/06-reference.md`, and `mirage/skills/help/SKILL.md`: document `/mirage:mode`, `/mirage:setup`, `/mirage:help` as the primary form for Claude Code, Cursor, and Antigravity (updating `help/SKILL.md` table and `## Example prompt` accordingly), and note in both `docs/06-reference.md` and `mirage/skills/help/SKILL.md` that Cursor and Antigravity may also expose short `/mode`, `/setup`, `/help` names depending on the client loader.
- Clean `mirage/README.md` (remove `"and how v1 commands map to it"`).
- Clean `mirage/skills/help/SKILL.md` (remove `"Mirage 2.0.0"`, remove `## Migrating from v1` and v1-to-v2 wording; preserve strictly read-only/offline guards, work-request guard, public entries, client invocation table, host limits, and updated example prompt).
- Clean `mirage/skills/mode/SKILL.md` (remove `"Mirage 2.0.0"`, `"v1 playbooks"`, and `"v2 alternative"`; preserve `## Retired workflows` refusal list and all existing invariants required by `scripts/check-plugin-v2.test.mjs`).
- Clean `mirage/skills/setup/SKILL.md` (remove `"Mirage 2.0.0"`, `"legacy v1"`, and `"harness/mirage/antigravity"`; describe old configuration file detection neutrally while preserving every confinement, homonym-protection, duplicate-suspension, preview-approval, and pre-write re-verification clause checked by `scripts/check-plugin-v2.test.mjs`).

### Test updates

- Update `scripts/check-docs-v2.test.mjs` to:
  - enforce exact 9 active pages (`README.md`, `01-install.md` through `08-verification.md`),
  - enforce exact 9 SVG diagrams under `docs/diagrams/v2/` (no `migration.svg`),
  - require `0 problems` from `scripts/check-mirage-docs.mjs`,
  - verify all 4 clients (`Codex`, `Claude Code`, `Cursor`, `Antigravity`) are covered in `README.md`, `docs/01-install.md`, and `docs/06-reference.md`,
  - replace `AC-42.1` (the 59-skill v1-to-v2 table check) with checks verifying strictly 3 public entries (`help`, `mode`, `setup`) and zero occurrences of `Mirage 2.0.0`, `Mirage 1.x`, `v1-to-v2`, `Migrating from v1`, `harness/mirage/antigravity`, or `legacy v1` across `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `docs/*.md`, `docs/diagrams/v2/*.svg`, `mirage/README.md`, and `mirage/skills/{mode,setup,help}/SKILL.md`,
  - verify `docs/05-how-mirage-works.md` matches the actual `mirage/procedures/` and `mirage/references/` filenames,
  - keep `AC-39.1a` unchanged (historical specs `2026-12-17`–`2026-12-21`, `LICENSE`, `mirage/LICENSE`, `CHANGELOG.md` `1.0.0`, `cliff.toml`).
- Update `scripts/check-plugin-v2.test.mjs` to check `SCOPED_RETIRED_TOKENS` across the entire `mirage/skills/help/SKILL.md` (removing the `## Migrating from v1` exemption), add a negative fixture confirming retired tokens under `## Migrating from v1` in `help/SKILL.md` fail validation, and assert zero occurrences of `Mirage 2.0.0` in `mirage/skills/{mode,setup,help}/SKILL.md`.

### Exclusions

- Historical specifications (`docs/specs/2026/12/2026-12-17-*` through `2026-12-27-*` and `2026-12-28-specification-language-and-prior-decisions.md`), `LICENSE`, `mirage/LICENSE`, `CHANGELOG.md` published `1.0.0` section, `cliff.toml`, and `scripts/check-migration-v2.test.mjs` remain untouched.
- No package version bump in `mirage/plugin.json` or native manifests (`2.1.0` stays unchanged).

## Acceptance criteria

| ID | Verification and distinguishing scenario | Counterexample |
| --- | --- | --- |
| `SD-01` | Run `bun run check:docs` and `node --test scripts/check-docs-v2.test.mjs`: verify exactly 9 pages under `docs/` (`README.md`, `01-install.md`–`08-verification.md`), exactly 9 diagrams under `docs/diagrams/v2/` (no `07-migration.md` and no `migration.svg`), historical cutover link recorded in `scripts/documentation-link-context.json`, and `0 problems`. | Missing page, leftover `07-migration.md` or `migration.svg`, broken link/heading anchor in `docs/`, `AGENTS.md`, `CONTRIBUTING.md`, or `README.md`, or failing historical link exception. |
| `SD-02` | Scan `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `docs/*.md`, `docs/diagrams/v2/*.svg`, `mirage/README.md`, and `mirage/skills/{mode,setup,help}/SKILL.md` for `Mirage 2.0.0`, `Mirage 1.x`, `v1-to-v2`, `Migrating from v1`, `harness/mirage/antigravity`, and `legacy v1`: assert zero matches. | Any active doc, diagram, or plugin skill still displays `"Mirage 2.0.0"`, v1 migration instructions, or v1-to-v2 comparisons. |
| `SD-03` | Compare the procedure and reference names listed in `docs/05-how-mirage-works.md` against the real `.md` stems in `mirage/procedures/` (8 files) and `mirage/references/` (9 files): exact set equality. | `docs/05-how-mirage-works.md` lists `setup` as a procedure or stale reference names (`typescript`, `testing`, etc.). |
| `SD-04` | Run `node --test scripts/check-plugin-v2.test.mjs` and inspect `mirage/skills/help/SKILL.md` and `docs/06-reference.md`: all safety, read-only, confinement, and retired-workflow refusal invariants pass, `help/SKILL.md` contains zero retired tokens anywhere (verified by negative fixture), `docs/06-reference.md` lists `plugin.json` for Antigravity, and Cursor/Antigravity syntax matches across docs and `help/SKILL.md`. | Any retired token appears in `help/SKILL.md`, a safety clause is dropped from `mode`/`setup`/`help`, `.antigravity-plugin/plugin.json` remains, or client invocation syntax contradicts `docs/06-reference.md`. |
| `SD-05` | Run `AC-39.1a` in `scripts/check-docs-v2.test.mjs`: historical specs (`2026-12-17`–`2026-12-21`), `LICENSE`, `mirage/LICENSE`, and `CHANGELOG.md` `1.0.0` section pass byte-for-byte SHA-256 verification, and `cliff.toml` passes structural/parser-order/no-hardcoded-`#19` invariants. | Any byte change in historical specs, licenses, or `CHANGELOG.md` `1.0.0`, or structural drift in `cliff.toml`. |
| `SD-06` | Run `bun run check`, `bun check --no-script`, and `dagger check` on the clean commit: all checks pass with zero failures or skipped suites. | Any validator, doc check, TypeScript check, or Dagger check fails. |

## Risks and rollback

- **Risk — Historical spec link breakage:** Removing `docs/07-migration.md` breaks the relative link inside [Cutover and release specification](2026-12-27-mirage-2-cutover-release.md). **Mitigation:** Record the exact base commit SHA, target SHA-256, and `sourceSha256` in `scripts/documentation-link-context.json` and verify `bun run check:docs` reports `0 problems`.
- **Risk — Regressing plugin contract tests:** Rewording `mirage/skills/{mode,setup,help}/SKILL.md` could drop regex-checked safety phrases in `scripts/check-plugin-v2.test.mjs`. **Mitigation:** Preserve every confinement, homonym-protection, read-only, offline, and retired-workflow refusal clause verbatim where checked and run `bun run check` and `dagger check`.
- **Rollback:** Revert the implementation commit cleanly in a single commit to restore the 10-page docs, `migration.svg`, skill wording, and prior test assertions.

## Review status

**Ready for approval (0 blockers).** Human approval and implementation authorization are pending.

Independent Reviewer (`research` subagent, fresh strictly read-only session), batch `SD-R2`, base `bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58`. All 14 frozen `0o444` entries below were `READ_FULL`, with zero omissions, zero waivers, and zero hash drift verified before and after review.

Prior round `SD-R1` raised two blockers (`B1`: missing `AC-42.1` removal/replacement in `scripts/check-docs-v2.test.mjs`; `B2`: missing `2026-12-27-mirage-2-cutover-release.md` in `Prior decisions` and frozen inputs) and five non-blocking items (`NB1`–`NB5`), all resolved before `SD-R2`. Non-blocking implementation reminders from `SD-R2`: note `CUT-D4` in `2026-12-27-mirage-2-cutover-release.md` if ever reopened, keep the exact phrase `candidate legacy configuration file` in `mirage/skills/setup/SKILL.md`, remove unused `HISTORICAL_V1_SKILLS` in `scripts/check-docs-v2.test.mjs`, and check `tests/scenarios.md` / `docs/diagrams/v2/*.svg` during implementation.

~~~text
docs/specs/2026/12/2026-12-28-simplify-documentation.md body c1bdb20b229f5b460c2e65b102ccab14777d8d069c6a2a6625c4c395d9475892
docs/specs/2026/12/2026-12-23-mirage-2.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 d4f38740a7d53d2f3e612c4c6e593738741fcd3d67b6f4a2c3d9939364da3e6c
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32
docs/specs/2026/12/2026-12-27-pr-workflow-improvements.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 c586479c4f65006e4f463040e3142b1684277cb307e46492555308f25f62b51e
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
docs/05-how-mirage-works.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 4fb3d93401dcf2b68534c13459f98328f3fb76d796a358b1753c4e24828f2c00
docs/06-reference.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 91fa7008cba2e51689a7cbc7e52d29ed8d0839d2e14377b7a14bdd75cbe03841
scripts/check-docs-v2.test.mjs bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 9e93cc4ee7a7082b50c777cd0cad03dea2cc12e87d92a5d046941a76f71b0b5a
scripts/check-plugin-v2.test.mjs bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 8c09c08f2dfbebb362eeb9675a465779767e40450fe78da22dc6f6b5fcfea77f
mirage/skills/mode/SKILL.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 4858277aeceb37075d2d286a3ad6fc130365db5566808284ae356fa5d825bf5b
mirage/skills/setup/SKILL.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 56dc1b88720fc3bf35483332fa6e0b05492fdd5544d36a75053089190f2ee0bc
mirage/skills/help/SKILL.md bf8bff97a6a6e5ac12497ba6f2ec1b638797ee58 f07924692ebb0a9bf1f4cdf01aba85301c4c12ebc8eae1805160f64f61aaab90
~~~

- Body SHA-256: `c1bdb20b229f5b460c2e65b102ccab14777d8d069c6a2a6625c4c395d9475892`
- Manifest SHA-256: `9c0f7c0431c7ddd66e3c8fd7299d3704f50706f9691f4748e99e7ce5e987c486`
