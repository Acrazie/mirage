# Mirage — Repository Setup and `verify-mirage` Alignment

## Problem

1. **Missing Mirage repository configuration and state ignore rule.** This repository implements Mirage `2.3.0`, but does not yet declare its own `.mirage/config.toml` or ignore `.mirage/state.json` in [.gitignore](../../../../.gitignore).
2. **Incomplete waiver reminder in the PR template.** [.github/pull_request_template.md](../../../../.github/pull_request_template.md) reminds authors of four waiver fields (`criterion`, `revision`, `limitation`, `accepted risk`) and omits `expiry condition`, which [mirage/references/pull-request-template.md](../../../../mirage/references/pull-request-template.md) requires.
3. **Stale v1 paths in the local Codex verification skill.** [.agents/skills/verify-mirage/SKILL.md](../../../../.agents/skills/verify-mirage/SKILL.md), [.agents/skills/verify-mirage/features/discover.md](../../../../.agents/skills/verify-mirage/features/discover.md), and [.agents/skills/verify-mirage/features/install.md](../../../../.agents/skills/verify-mirage/features/install.md) still reference removed v1 commands and paths (`mirage/skills/mirage-mode/scripts`, `bun run generate`, `harness/mirage/codex`, `docs/harness/codex.md`) instead of the single-source `mirage/` package declared in [.agents/plugins/marketplace.json](../../../../.agents/plugins/marketplace.json).

## Prior decisions

Top-down confined search across all 37 files in `docs/specs/` (`0` refused paths) identified four directly relevant specifications:

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Single-repository setup, TOML config, retro skill, and decision-interview format](2026-12-28-repo-setup-and-retro.md) | Defined `.mirage/config.toml` (`version = 1`), `.gitignore` rule for `.mirage/state.json`, and 3-phase `setup`, while excluding dogfooding updates to this repository's `.agents/skills/verify-mirage/SKILL.md` from that release. | Extended | Apply the established `.mirage/config.toml` and `.gitignore` schema to `Acrazie/mirage` and perform the previously deferred update to `.agents/skills/verify-mirage/`. |
| [Cutover and release](2026-12-27-mirage-2-cutover-release.md) | Established the single-source `mirage/` package layout with `.agents/plugins/marketplace.json` pointing to `./mirage`, removing `harness/` and `bun run generate`. | Preserved | Align `.agents/skills/verify-mirage/` with the single-source `mirage/` layout and remove leftover v1 `harness/mirage/codex` references. |
| [References and roles](2026-12-24-mirage-2-references-roles.md) | Standardized all five waiver fields (`criterion`, `exact revision`, `limitation`, `accepted risk`, `expiry condition`) in `mirage/references/pull-request-template.md`. | Preserved | Align `.github/pull_request_template.md` reminder text with all five waiver fields. |
| [Specification language and prior decisions](2026-12-28-specification-language-and-prior-decisions.md) | Write new specifications in plain English with explicit prior-decision dispositions and exact hashes. | Preserved | This specification is authored in plain English with explicit dispositions and `spec-integrity.mjs` hashes. |

## Scope and exact changes

### Lot A — Mirage repository configuration

- Create `.mirage/config.toml` (`version = 1`) configuring:
  - `[specs]`: `dir = "docs/specs"`, `language = "en"`, `pattern = "YYYY/MM/YYYY-MM-DD-subject.md"`.
  - `[verification]`: `check = "bun run check"`, `test = "bun run check:repo && bun run test:python"`, `lint = "bun run validate:plugins && bun run check:docs && bun run check:yaml"`, `typecheck = "bun check --no-script"`, `ci = "dagger check"`, `skills = [".agents/skills/verify-mirage/SKILL.md"]`.
  - `[git]`: `default_branch = "main"`, `draft_by_default = true`.
  - `[forge]`: `provider = "github"`, `pr_template = ".github/pull_request_template.md"`, `merge_method = "merge"`, `profile = "solo"`.
  - `[dx]`: `hooks_tool = "native"`, `linters = ["fluidise-clint"]`.
  - `[retro]`: `auto_detect_sources = true`, `sources = ["git-history", "ci-failures", "session-transcripts"]`, `layers = ["linter", "hooks", "skills", "agents-md"]`, `exclude_paths = []`.
- Append `.mirage/state.json` under `# Local plugin settings` in `.gitignore`.
- Update the waiver reminder in `.github/pull_request_template.md` to list all five fields (`criterion, revision, limitation, accepted risk and expiry condition`).

### Lot B — Update `verify-mirage` skill to single-source `mirage/`

- Update `.agents/skills/verify-mirage/SKILL.md`:
  - Remove the removed `mirage/skills/mirage-mode/scripts` install, `bun run generate`, and generated-tree wording from `## Launch`.
  - Set `source_dir="$PWD/mirage"` and read `version` from `./mirage/.codex-plugin/plugin.json` in `## Drive`.
  - Verify cached files `.codex-plugin/plugin.json`, `skills/mode/SKILL.md`, `skills/help/SKILL.md`, `skills/setup/SKILL.md`, and `README.md` (replacing removed `docs/harness/codex.md`).
- Update `.agents/skills/verify-mirage/features/discover.md` to expect `mirage` instead of `harness/mirage/codex`.
- Update `.agents/skills/verify-mirage/features/install.md` to expect the `mirage/.codex-plugin/plugin.json` version and all five cache comparisons (manifest, mode, help, setup, and package README).

### Exclusions

- No changes to `mirage/` plugin files, manifests, schemas, CI workflows, `.githooks/`, or GitHub forge settings (Lot C and Lot D excluded).
- No edits to historical specifications.

## Acceptance criteria

| ID | Verification and distinguishing scenario | Counterexample |
| --- | --- | --- |
| `MRS-01` | Run `node mirage/scripts/mirage-config.mjs validate --root .` and `node mirage/scripts/mirage-config.mjs inspect --root .`: both exit `0`, report `"ok": true`, `"configValid": true`, `"errors": []`, and `"stateGitignored": true` matched in `.gitignore`. | Config fails strict TOML/schema validation, contains an unknown key, or `.mirage/state.json` is not reported as gitignored. |
| `MRS-02` | Inspect `.github/pull_request_template.md`: all four sections remain intact and the waiver reminder names all five required fields including `expiry condition`. | Missing section, corrupted table, or `expiry condition` omitted. |
| `MRS-03` | Inspect `.agents/skills/verify-mirage/` (`SKILL.md`, `features/discover.md`, `features/install.md`) and run the isolated Codex CLI drive in `SKILL.md`: zero references to `harness/mirage/codex`, `bun run generate`, `mirage/skills/mirage-mode/scripts`, or `docs/harness/codex.md`; drive prints `PASS` with exit `0` comparing all five cached files from `mirage/`. | Any stale v1 path remains, or the isolated Codex drive fails discovery, installation, cache comparison, or removal. |
| `MRS-04` | Run `bun run check`, `bun run check:pr --spec docs/specs/2026/12/2026-12-29-mirage-repo-setup.md`, and `dagger check`: all checks pass with zero failures or skipped suites. | Any validator, doc link check, spec integrity check, commit/PR check, test suite, or Dagger check fails. |

## Risks and rollback

- **Risk — Codex CLI output format drift during `verify-mirage` drive:** The local Codex CLI version could format `codex plugin list` differently than expected. **Mitigation:** Independent `Verifier` executes the real isolated `verify-mirage` drive against this checkout and reports observed output or blocks before PR delivery.
- **Rollback:** Revert the commit cleanly in a single commit to remove `.mirage/config.toml` and restore `.gitignore`, `.github/pull_request_template.md`, and `.agents/skills/verify-mirage/`.

## Review status

**Exempted.** Human approval and publication/delivery authorization are pending.

Independent design review is exempted because none of the mandatory triggers apply: this change is a bounded single-repository configuration, template reminder, and local verification-skill alignment in a solo-owned repository (`* @Acrazie`), introduces no structural or architectural decisions, makes zero public contract changes (`mirage/` manifests, skills, procedures, references, schemas, and CI workflows are untouched), carries no data or permission risks, and is trivially reversible in one revert commit.

~~~text
docs/specs/2026/12/2026-12-29-mirage-repo-setup.md body 990cb5175a0eb7ae93106d257c969109fb7fe01cfa19966133a5085fdec3c7af
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md a830502edabbcb15f390be8fead03b64775b3911 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md a830502edabbcb15f390be8fead03b64775b3911 499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md a830502edabbcb15f390be8fead03b64775b3911 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md a830502edabbcb15f390be8fead03b64775b3911 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
.agents/plugins/marketplace.json a830502edabbcb15f390be8fead03b64775b3911 a851e36006d0936a244d5779d4446336e33ca20375275d9d18eb9a085e4181cd
mirage/references/pull-request-template.md a830502edabbcb15f390be8fead03b64775b3911 d7c856ccaf38d80a9211e9aa21ed2068320804367b16e85b4ec2f21bace0659f
~~~

- Body SHA-256: `990cb5175a0eb7ae93106d257c969109fb7fe01cfa19966133a5085fdec3c7af`
- Manifest SHA-256: `4a31e8360d1a497431589b26398189dc4f0964b61cd1a81f8a0ff4483d9c57ae`
