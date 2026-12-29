# Mirage — Automated Micro-Releases

**Status:** Proposed for human approval. Implementation requires a separate explicit authorization.

**Base:** `main` at `218e64b4da57ff08afa2033cdcf2e17de70600d1` (Mirage 3.0.0 release).

## Problem

Publishing a release takes two pull requests and three manual steps.

1. The feature PR carries the bump of the 4 native manifests (`mirage/plugin.json`, `mirage/.claude-plugin/plugin.json`, `mirage/.codex-plugin/plugin.json`, `mirage/.cursor-plugin/plugin.json`).
2. A second PR `chore(release): X.Y.Z` changes only `CHANGELOG.md`. Observed: `87b307d` (3.0.0), `930c500` (2.3.0), and `ac1e470` (2.2.0) each touch only `CHANGELOG.md`.
3. After merging, the maintainer creates a tag and a GitHub Release by hand.

Observed result: v2.2.0, v2.3.0, and v3.0.0 were published on 2026-12-28 and 2026-12-29, each with this full sequence. Clients react only to a version change. Claude Code reports "already at the latest version" when `version` is unchanged, so a merged fix does not reach users until a release is cut.

Repository facts that constrain the design (observed at `218e64b4da57ff08afa2033cdcf2e17de70600d1` and on GitHub on 2026-12-29):

- Ruleset `Protect main` (`29859203`) requires a pull request (merge commits only), the `validate` check with an up-to-date branch, and thread resolution. Its only bypass actor is the repository admin role. Tags are not covered by any ruleset.
- `allow_auto_merge` is `false`. Workflow `GITHUB_TOKEN` defaults to read-only and cannot approve pull requests.
- A pull request opened with `GITHUB_TOKEN` does not trigger CI, so it could never satisfy `validate`. A rolling "release PR" bot is therefore not viable without an extra credential, and it would keep the PR-and-merge step.
- `.github/workflows/` holds only `ci.yml` and `labels.yml`. `scripts/check-github-yaml.ts` rejects any other workflow filename. No release workflow exists. `cliff.toml` already skips `chore(release)` commits, `docs(spec)` commits, and merge commits.
- Squash and rebase merges are disabled, so every branch commit stays visible to release tooling.
- `scripts/check-cutover-v2.test.ts` (line 73) and `scripts/check-plugin-v2.test.ts` (line 638) currently assert literal `"3.0.0"` on `mirage/plugin.json`. Without updating those two assertions, CI would fail on the first automated `3.0.1` release commit.
- `CHANGELOG.md` at `218e64b4` has footer drift: `[unreleased]` still points to `compare/v2.3.0...HEAD` and `[3.0.0]:` is missing. `scripts/check-docs-v2.test.ts` (`AC-39.1a`) checks the `## [1.0.0] - 2026-12-19` section byte-for-byte up to `[unreleased]: `.
- `scripts/check-automation-policy.ts` enforces exactly 7 Renovate groups in `.github/renovate.json` (`bun`, `ci-tools`, `dagger-cli-and-engine`, `dagger-typescript`, `github-actions`, `javascript-libraries`, `node-compatibility`) and verifies every SHA-pinned action in `ci.yml`, `labels.yml`, and `.github/actions/native-ci/action.yml`.
- Existing tags `v1.0.0`, `v2.1.0`, and `v2.3.0` are lightweight commit refs, while `v2.0.0`, `v2.2.0`, and `v3.0.0` are annotated SSH-signed tags.

## Goal

Merging a pull request into `main` publishes a release when, and only when, shipped plugin content changed. No release pull request, manual tag, or manual GitHub Release remains. Major releases stay a separate, explicit decision.

## Prior decisions

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [First official release](2026-12-19-release-mirage.md) | Merge and publication each require a distinct authorization; a published version is corrected by a new version, never by moving its tag. | Extended and Superseded | Superseded: merging into `main` now authorizes publishing a micro-release, and a major requires the explicit label or dispatch below. Preserved: a defect is fixed by a new version and a published tag never moves. Takes effect only on approval. |
| [Changelog with git-cliff](2026-12-18-changelog-git-cliff.md) | `git-cliff` generates `CHANGELOG.md`; the spec excluded any release workflow and tag for its own scope. | Preserved and Extended | `cliff.toml` stays the single source of release notes. The earlier "no workflow" line limited that PR only; this specification adds the release workflow. |
| [Changelog configuration redesign](2026-12-21-changelog-config-redesign.md) | Themed sections, `chore(release)` and `docs(spec)` commits excluded, no token in `cliff.toml`, and `[X.Y.Z]` / `[unreleased]` compare footer links. | Preserved | The workflow reads `cliff.toml` unchanged, supplies read-only `GITHUB_TOKEN` only through the environment, inserts `[X.Y.Z]: .../compare/vPREV...vX.Y.Z`, and advances `[unreleased]: .../compare/vX.Y.Z...HEAD`. |
| [GitHub automation and DX](2026-12-19-github-automation-dx.md) | No `.github/release.yml`; `cliff.toml` and `CHANGELOG.md` remain the source for release notes. | Preserved | Release notes are extracted from the `git-cliff`-generated section in `CHANGELOG.md`, not GitHub auto-generated notes. |
| [PR workflow improvements](2026-12-27-pr-workflow-improvements.md) | Zero auto-merge, merge-commit only, strict status checks, PR-title lint. | Preserved and Extended | Nothing here merges a PR. Ruleset `29859203` gains one narrowly scoped bypass actor for the release App. |
| [Setup of the GitHub repository](2026-12-18-setup-github-repo.md) | Default workflow permissions stay `read`; environments were out of that PR's scope. | Extended | The release workflow declares top-level `permissions: {}`, explicit read-only per-job permissions, and adds one environment `release`. The repository default stays `read`. |
| [Dagger and CI realization (Lot 10)](2026-12-26-mirage-2-dagger-ci.md) | Two-architecture native CI, SHA-pinned actions, `permissions: {}`, zero auto-merge, metadata-only `labels.yml`, and 7-group proposal-only Renovate policy (`AC-35`, `AC-36`, `AC-37`). | Extended | Preserves `ci.yml`, `labels.yml`, zero auto-merge, pinned actions, and the exact 7 Renovate groups. Extends the default-branch workflow set from 2 to 3 by adding `release.yml` (isolated in environment `release` with read-only `GITHUB_TOKEN` and a write-scoped App token only inside `publish`), adds `actions/create-github-app-token` under `github-actions`, and adds checksum-pinned `orhun/git-cliff` under `ci-tools`. |
| [Documentation and Migration realization (Lot 11)](2026-12-27-mirage-2-docs-migration.md) | Byte-for-byte preservation of historical specs, `LICENSE`, `mirage/LICENSE`, published `CHANGELOG.md` `1.0.0` section, and `cliff.toml` invariants (`AC-39.1a`). | Preserved | `updateChangelog` inserts new releases above older sections and updates only `[unreleased]:` and the new `[X.Y.Z]:` link. `## [1.0.0] - 2026-12-19` through `[unreleased]: ` stays byte-identical. |
| [Mirage 2.0.0 cutover and release](2026-12-27-mirage-2-cutover-release.md) | Single-source `mirage/`, 2-lockfile Bun steady state (`AC-30.8`), steady-state `AC-35`/`AC-36` default-branch workflow/actor contract, and post-release provenance verification. | Extended | Preserves single-source `mirage/` and the 2-lockfile 6-`devDependencies` steady state. Extends the steady-state `AC-35`/`AC-36` default-branch workflow/actor set with `release.yml` and the ruleset-bypass Release App, automates post-release provenance verification, and replaces literal `"3.0.0"` assertions in `scripts/check-cutover-v2.test.ts` and `scripts/check-plugin-v2.test.ts` with strict SemVer 2.0.0 + 4-manifest parity. |
| [Native TypeScript and CI unification](2026-12-29-native-typescript-and-ci-unification.md) | Native TypeScript scripts, pinned actions, two Bun lockfiles, CI trusted-pin checks, and `scripts/test-suite-inventory.json`. | Preserved | New scripts are Node 26 native erasable TypeScript (`.ts`) with zero `Bun.*` globals, pass `bun run check:types`, are registered in `scripts/test-suite-inventory.json`, add zero `package.json` dependencies, and extend trusted-pin checks. |
| [Client plugin update workflow](2026-12-29-client-plugin-update.md) | `scripts/update-mirage.ts` defaults to ref `main` for Antigravity. | Preserved | Unchanged. After this change, `main` matches the latest release for shipped `mirage/` content except for the short window between a merge touching `mirage/` and its release commit. |

Search scope: all of `docs/specs/` was searched by filename and body for `release`, `tag`, `changelog`, `version`, `bump`, `cliff`, `automerge`, and `ruleset`. Repository files read: `AGENTS.md`, `.mirage/config.toml`, `CHANGELOG.md`, `cliff.toml`, `fluidise.toml`, `package.json`, `.github/workflows/ci.yml`, `.github/workflows/labels.yml`, `.github/actions/native-ci/action.yml`, `.github/renovate.json`, `.dagger/src/images.ts`, `docs/07-contributing.md`, `scripts/validate-plugins.ts`, `scripts/test-suite-inventory.json`, `scripts/check-ci-native.ts`, `scripts/check-github-yaml.ts`, `scripts/check-automation-policy.ts`, `scripts/check-cutover-v2.test.ts`, `scripts/check-plugin-v2.test.ts`, `scripts/check-docs-v2.test.ts`, and `scripts/dx-checks.test.ts`. Live GitHub state (ruleset `29859203`, merge settings, workflow permissions, releases, upstream action SHAs, and `git-cliff 2.14.2` release checksums) was read with `gh api`. No gap was found that blocks a decision.

## Decisions

D1–D3 were settled on 2026-12-29 by the human answering "je suis ok avec tes reco" in the initial shaping round. D5–D7 were settled on 2026-12-29 by the human answering "je suis ok avec tes reco" in the `AMR-R1` resolution round. D4 reflects a verified GitHub REST API constraint disclosed below for explicit confirmation at approval.

| # | Decision | Chosen option |
| --- | --- | --- |
| D1 | Trigger and bump | A release is published only if an active commit since the last tag touches `mirage/`. Bump follows commit types: breaking → major, `feat` → minor, anything else → patch. |
| D2 | Major releases | Every active breaking change requires the label `release:major` on its own merged PR. A manual `workflow_dispatch` with `bump=major` can also request a major. Nothing infers a major from a commit alone. |
| D3 | Writing to protected `main` | A dedicated GitHub App with ruleset bypass writes one release commit and creates the GitHub Release. Its credentials live only in the protected `release` environment. |
| D4 | Governance and verification | Merging into `main` authorizes publication. Release commits (`chore(release): X.Y.Z`) created via GraphQL `createCommitOnBranch` are automatically signed and verified by GitHub (`commit.verification.verified === true`). Release tags (`vX.Y.Z`) are **lightweight Git tags** created atomically by `POST /repos/{owner}/{repo}/releases` pointing to the verified release commit (matching existing `v1.0.0`, `v2.1.0`, and `v2.3.0`). **API constraint disclosure:** during the `AMR-R1` resolution round the human accepted annotated GitHub-verified tags via the Git Database API, but GitHub's `POST /repos/{owner}/{repo}/git/tags` does not sign tag objects (it returns `verified: false`, `reason: "unsigned"`). Creating lightweight tags pointing to GitHub-verified commits avoids adding a long-lived local/CI signing key while keeping verified release provenance. Confirm this adjustment at approval. |
| D5 | Revert cancellation | `scripts/release.ts plan` deterministically cancels in-range commits matched by line-anchored `^This reverts commit ([0-9a-f]{40})\.$` (with re-revert parity), so reverting an unlabeled breaking commit unblocks subsequent micro-releases. |
| D6 | `release:major` without breaking commit | If a merged PR with active eligible commits touching `mirage/` carries `release:major` but none of its active eligible commits is breaking (and dispatch is not `bump=major`), `plan` fails closed (`unmatched-major-label`). |
| D7 | Resume after trailing merge | If an untagged `chore(release): X.Y.Z` commit exists in `lastTag..HEAD` matching the current manifests (even when a newer PR merged on top of it), `plan` returns `resume` targeting that exact release commit SHA (`targetSha`) and reads notes from `CHANGELOG.md` at `targetSha`. |

## Scope

**In scope:**

- `.github/workflows/release.yml` (new).
- `scripts/release.ts` and `scripts/release.test.ts` (new; Node 26 native erasable TypeScript, zero `Bun.*` globals, zero `git` or network in tests; registered in `scripts/test-suite-inventory.json` under `sets.repo`).
- `scripts/check-github-yaml.ts` (allow `.github/workflows/release.yml`, add `validateReleaseWorkflow`).
- `scripts/check-automation-policy.ts` (scan `.github/workflows/release.yml` in `extractLinkedSurfaces`, add `actions/create-github-app-token` to `LINKED_SURFACES` and `DEFAULT_TRUSTED_EXPECTATIONS.actions`, add `orhun/git-cliff` version + SHA-256 surface under `ci-tools` preserving strictly 7 `EXPECTED_RENOVATE_GROUPS`).
- `scripts/check-ci-native.ts` (verify `release.yml` action pins and `git-cliff` SHA-256 pin in `verifyPins` alongside existing workflow pins).
- `.github/renovate.json` (add `orhun/git-cliff` to the existing `ci-tools` group and add a scoped regex `customManagers` entry on `.github/workflows/release.yml`).
- `scripts/check-cutover-v2.test.ts` and `scripts/check-plugin-v2.test.ts` (replace literal `"3.0.0"` assertions with strict SemVer 2.0.0 validation and 4-manifest parity).
- `scripts/dx-checks.test.ts` (positive and negative tests for `validateReleaseWorkflow` and updated linked surfaces).
- `CHANGELOG.md` (repair baseline `[unreleased]` → `v3.0.0...HEAD` and add missing `[3.0.0]: https://github.com/Acrazie/mirage/compare/v2.3.0...v3.0.0` footer link without modifying `## [1.0.0] - 2026-12-19` through `[unreleased]: `).
- Documentation: `docs/07-contributing.md` and `AGENTS.md`.
- Live GitHub prerequisites listed under [Operator prerequisites](#operator-prerequisites).

**Out of scope:**

- Changes to `mirage/` plugin behavior, `cliff.toml`, or manifest schemas.
- Changes to `package.json`, `.dagger/package.json`, or either `bun.lock` (preserving the 2-lockfile 6-`devDependencies` steady state).
- Marketplace submissions and Cursor, Codex, or Antigravity catalog publication.
- Pre-release channels, release branches, backports, and CalVer.
- Changing `scripts/update-mirage.ts`.

## Design

### Release plan contract

`scripts/release.ts` exports pure functions compatible with Node 26 native erasable TypeScript (zero `Bun.*` globals, strict `tsconfig.json`), so `scripts/release.test.ts` runs inside Dagger `repoChecks` with zero `git` and zero network.

**`plan(input)` input fields:**

- `lastTag`: `{ name: string, version: string, commit: string, releaseExists: boolean } | null` — highest reachable tag matching `^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$`.
- `invalidVTagsAboveLast`: `string[]` — any reachable `v*` tags above `lastTag` (or all reachable `v*` tags if `lastTag` is `null`) that are prereleases or malformed SemVer. Unrelated non-`v*` tags are ignored.
- `manifests`: `Record<string, string>` — the 4 native manifest paths mapped to their `version` strings.
- `head`: `{ sha: string, subject: string, tags: string[] }`.
- `commits`: chronological (oldest → newest) non-merge commits in `lastTag..HEAD` excluding `chore(release): X.Y.Z` commits: `{ sha, subject, body, paths, prNumber, prLabels }`.
- `releaseCommitsInRange`: chronological (oldest → newest) non-merge commits in `lastTag..HEAD` matching `^chore\(release\): (\d+\.\d+\.\d+)$`: `{ sha, version, tags, changelogHasSection }`.
- `overrideBump`: `"auto" | "patch" | "minor" | "major"`.
- `dryRun`: `boolean`.

**`plan(input)` output:**

- `{ action: "none" | "release" | "resume", reason: string, bump: "none" | "patch" | "minor" | "major", version: string | null, targetSha: string | null, head: string, hasTrailingCommits: boolean }` (throws/exits non-zero with a stable `code` on fail-closed errors).

**Strict top-to-bottom precedence:**

| # | Check / Rule | Outcome |
| --- | --- | --- |
| 1 | `lastTag === null`, or `invalidVTagsAboveLast.length > 0` | Fail closed (`invalid-tag`) |
| 2 | Any of the 4 manifests is missing, invalid SemVer 2.0.0, or disagrees with the others (single agreed version `M`) | Fail closed (`manifest-mismatch`) |
| 3 | `lastTag.releaseExists === false` and `M === lastTag.version` (or the commit at `lastTag.commit` has a `CHANGELOG.md` section for `lastTag.version`) | `resume` (`version: lastTag.version`, `targetSha: lastTag.commit`, `hasTrailingCommits: lastTag.commit !== head.sha`) |
| 4 | `lastTag.commit === head.sha` and `M === lastTag.version` | `none` (including when `overrideBump !== "auto"`) |
| 5 | Untagged `chore(release): V` commit `R` exists in `releaseCommitsInRange` (newest checked first; evaluated **before** manifest-drift): fail closed (`resume-invalid`) if `V !== M`, `semverCompare(V, lastTag.version) <= 0`, `vV` is already in `R.tags` or exists as a tag, or `R.changelogHasSection === false`; otherwise resume | `resume` (`version: V`, `targetSha: R.sha`, `hasTrailingCommits: R.sha !== head.sha`) |
| 6 | `M !== lastTag.version` | Fail closed (`manifest-drift`) |
| 7 | Revert cancellation (oldest → newest): extract every line-anchored `^This reverts commit ([0-9a-f]{40})\.$` from `commit.body`. If the target SHA is in `commits`, toggle its active state (a pure in-range revert cancels its target and is excluded from direct bump classification; reverting an in-range revert restores the original target). A revert targeting a commit outside `lastTag..HEAD` remains active as a real change. | Feeds rule 8 |
| 8 | Eligibility filter: an active commit is eligible iff at least one entry in `paths` (covering adds, modifies, deletes, and both old and new paths of renames/copies) satisfies `path.startsWith("mirage/")`. Paths containing `mirage` outside `mirage/` (e.g. `scripts/update-mirage.ts`, `docs/mirage.svg`) are ineligible. If zero active eligible commits exist → `none` (even when `overrideBump !== "auto"`). | `none` or feeds rule 9 |
| 9 | Breaking detection: an active eligible commit is breaking iff its subject matches `^[a-z]+(?:\([^)]+\))?!: ` OR any line in `body` matches `^(?:BREAKING CHANGE|BREAKING-CHANGE): ` (mid-line prose does not match). Unless `overrideBump === "major"`: (a) every active eligible breaking commit `B` must have `B.prNumber !== null` and `B.prLabels.includes("release:major")` (otherwise fail closed `unauthorized-breaking` — a label on PR #A never authorizes a breaking commit in PR #B); (b) every merged PR `P` with at least one active eligible commit that carries `release:major` must contain at least one active eligible breaking commit (otherwise fail closed `unmatched-major-label`). | Fail closed or feeds rule 10 |
| 10 | Computed bump: `major` if any active eligible commit is breaking; else `minor` if any active eligible commit subject matches `^feat(?:\([^)]+\))?: `; else `patch` (covering `fix`, `perf`, `refactor`, `docs`, `chore`, revert of a pre-tag commit, and non-conventional subjects touching `mirage/`). If `overrideBump !== "auto"` and `rank(overrideBump) < rank(computed)`, fail closed (`override-downgrade`); else final bump = `overrideBump`. Next version = SemVer bump of `lastTag.version`. | `release` (`bump`, `version`, `targetSha: head.sha`, `hasTrailingCommits: false`) |

### PR-to-commit mapping (in workflow data gathering)

The `plan` job gathers commit metadata over `lastTag..HEAD` using read-only `GITHUB_TOKEN`:

- Walk first-parent commits: `git rev-list --first-parent --reverse <lastTag>..HEAD`.
- For each first-parent merge commit `M` (parents `P1 P2`): list branch commits via `git rev-list --no-merges --reverse P1..P2`, collect paths via `git diff-tree --no-commit-id --name-status -r -M <sha>` (emitting **both** old and new paths for `R*`/`C*` rename/copy entries), query paginated `GET /repos/{owner}/{repo}/commits/{M}/pulls` filtered to `merged_at != null && base.ref === "main"` (preferring `merge_commit_sha === M`), and attach that PR's `number` and `labels` to every commit in `P1..P2`.
- For any non-merge first-parent commit `C`: collect paths identically, query paginated `GET /repos/{owner}/{repo}/commits/{C}/pulls` filtered to `merged_at != null && base.ref === "main"`, and attach `{ prNumber: null, prLabels: [] }` if none exists.
- Fail closed on any GitHub API error or non-2xx response.

### File rewrite and `CHANGELOG.md` contract

All file transformations are pure functions in `scripts/release.ts`:

1. **`rewriteManifests(files, nextVersion)`:** Updates only `"version"` in the 4 manifests (`mirage/plugin.json`, `mirage/.claude-plugin/plugin.json`, `mirage/.codex-plugin/plugin.json`, `mirage/.cursor-plugin/plugin.json`), preserving 2-space indentation and trailing LF. Root marketplace files are untouched.
2. **`updateChangelog(existing, cliffSection, prevVersion, nextVersion, utcDate)`:**
   - The workflow invokes `git-cliff --config cliff.toml --unreleased --tag vX.Y.Z --strip all` using read-only `GITHUB_TOKEN` (never the App token) so neither the `# Changelog` header nor footer is duplicated inside `CHANGELOG.md`.
   - If `cliffSection` is empty or contains no bullet items (`^- `) after trimming (for example, when every eligible commit touching `mirage/` was skipped by `cliff.toml`, such as `docs(spec):`), synthesize:
     ```markdown
     ## [X.Y.Z] - YYYY-MM-DD

     ### 🔧 Maintenance
     - **mirage**: Maintenance release (internal plugin changes only).
     ```
   - Insert the normalized section immediately below `## [Unreleased]\n`. If `## [Unreleased]` is absent, insert `## [Unreleased]\n\n` plus the new section before the first `## [` heading. If neither exists, fail closed.
   - Footer update: locate the single line matching `^\[unreleased\]: https://github\.com/Acrazie/mirage/compare/v[^\s]+\.\.\.HEAD$` (fail closed if absent) and replace it with:
     ```markdown
     [unreleased]: https://github.com/Acrazie/mirage/compare/vX.Y.Z...HEAD
     [X.Y.Z]: https://github.com/Acrazie/mirage/compare/vPREV...vX.Y.Z
     ```
   - Every earlier release section (including `## [1.0.0] - 2026-12-19` through `[unreleased]: ` checked by `AC-39.1a`) and every prior footer link down to `[1.0.0]:` stays byte-identical.
3. **`extractReleaseNotes(changelog, version)`:** Extracts the exact trimmed Markdown body beneath `## [X.Y.Z] - YYYY-MM-DD` up to the next `## [` heading (or `[unreleased]: `). Used identically in both `release` and `resume` modes (reading `git show <targetSha>:CHANGELOG.md` in `resume` mode so a UTC midnight rollover never causes date drift).

### Workflow `.github/workflows/release.yml`

- **Triggers:**
  - `workflow_run`: `workflows: ["CI"]`, `types: [completed]`.
  - `workflow_dispatch`: inputs `bump` (`choice`: `auto`, `patch`, `minor`, `major`; default `auto`) and `dry_run` (`boolean`; default `false`).
- **Top-level:** `permissions: {}` and `concurrency: { group: release, cancel-in-progress: false }` so runs execute serially and recompute from the live `main` tip.
- **`plan` job:**
  - `if`: `github.event_name == 'workflow_dispatch' || (github.event_name == 'workflow_run' && github.event.workflow_run.event == 'push' && github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.head_repository.full_name == github.repository)`.
  - `runs-on: ubuntu-24.04`, `timeout-minutes: 10`, `permissions: { contents: read, pull-requests: read }`, no environment, no secrets.
  - Step 1 fails explicitly if `github.event_name == 'workflow_dispatch' && github.ref != 'refs/heads/main'` (visible failure on off-`main` dispatch).
  - Checkout `main` via `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` with `persist-credentials: false` and `fetch-depth: 0`.
  - Extract pinned `bun 1.5.0` from `.dagger/package.json` `dagger.baseImage` (`oven/bun:1.5.0-slim@sha256:...`), matching `.github/actions/native-ci/action.yml`.
  - If `workflow_run` and `github.event.workflow_run.head_sha` does not equal the current `main` tip: emit a `::warning::` annotation and job summary note stating that a newer commit landed on `main` (and that if the newer commit's CI fails, this merge stays unreleased until fixed or manually dispatched), then output `action=none` and exit `0`.
  - Gather repository tags, manifests, commits, PR labels, and release-commit state via read-only `GITHUB_TOKEN`, run `$BUN scripts/release.ts plan`, and emit outputs: `action`, `bump`, `version`, `target_sha`, `head_sha`, `has_trailing_commits`.
- **`publish` job:**
  - `needs: [plan]`.
  - `if: needs.plan.outputs.action != 'none' && !(github.event_name == 'workflow_dispatch' && inputs.dry_run == true)`.
  - `runs-on: ubuntu-24.04`, `timeout-minutes: 15`, `environment: release`, `permissions: { contents: read, pull-requests: read }`.
  - Checkout `main` via `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` with `persist-credentials: false` and `fetch-depth: 0`.
  - Mint a short-lived installation token via `actions/create-github-app-token@acaece7d8da19e4b5d04e168913c70a76932682e # v3.5.0` using `vars.RELEASE_APP_ID`, `secrets.RELEASE_APP_PRIVATE_KEY`, `owner: ${{ github.repository_owner }}`, and `repositories: ${{ github.event.repository.name }}` (auto-revoked post-job). Pass the App token **only** to `createCommitOnBranch` and `POST /repos/{owner}/{repo}/releases`; pass read-only `GITHUB_TOKEN` to `git-cliff` and all read queries.
  - Re-verify that the current `main` tip still equals `needs.plan.outputs.head_sha` (fail closed if moved).
  - **Normal branch (`action == 'release'`):**
    1. Extract pinned `bun 1.5.0` from `.dagger/package.json` `dagger.baseImage`; run `$BUN install --frozen-lockfile --ignore-scripts`.
    2. Download `https://github.com/orhun/git-cliff/releases/download/v2.14.2/git-cliff-2.14.2-x86_64-unknown-linux-musl.tar.gz` and verify SHA-256 `fa21e2fc70046fcfd0e43e5e4613873ab799aff3d9dc8559c00d31b270e417d0` with `sha256sum -c`.
    3. Run `git-cliff --config cliff.toml --unreleased --tag vX.Y.Z --strip all` with `GITHUB_TOKEN` (read-only).
    4. Run `$BUN scripts/release.ts apply` to rewrite the 4 manifests and `CHANGELOG.md`.
    5. Run validators on the modified tree: `$BUN scripts/validate-plugins.ts`, `$BUN scripts/check-mirage-docs.ts`, `$BUN scripts/check-github-yaml.ts`, and `$BUN run check:types`.
    6. Create one commit `chore(release): X.Y.Z` on `main` via GraphQL `createCommitOnBranch` using the App token with `expectedHeadOid: needs.plan.outputs.head_sha` and `fileChanges.additions` containing the 5 modified files (4 manifests + `CHANGELOG.md`). Record the returned commit OID as `releaseSha`.
    7. Compute `notes` with `extractReleaseNotes(CHANGELOG.md, version)`.
  - **Resume branch (`action == 'resume'`):**
    1. Skip manifest/`CHANGELOG.md` rewrite, `git-cliff`, validators, and `createCommitOnBranch`.
    2. Set `releaseSha = needs.plan.outputs.target_sha`.
    3. Compute `notes` from `git show <releaseSha>:CHANGELOG.md` via `extractReleaseNotes`.
  - **Release creation and post-release verification (both branches):**
    1. Create GitHub Release `vX.Y.Z` via `POST /repos/{owner}/{repo}/releases` using the App token (`tag_name: "vX.Y.Z"`, `target_commitish: releaseSha`, `name: "vX.Y.Z"`, `body: notes`, `draft: false`, `prerelease: false`, `make_latest: "true"`).
    2. Verify read-only via `GITHUB_TOKEN`: (a) `GET /repos/{owner}/{repo}/git/ref/tags/vX.Y.Z` resolves to `releaseSha`; (b) `GET /repos/{owner}/{repo}/commits/<releaseSha>` has `commit.verification.verified === true`; (c) `GET /repos/{owner}/{repo}/releases/latest` has `tag_name === "vX.Y.Z"`, `draft === false`, `prerelease === false`, and `body` equal to `notes`; (d) all 4 manifests at ref `vX.Y.Z` carry `"version": "X.Y.Z"`.
    3. If `needs.plan.outputs.has_trailing_commits == 'true'`, write a job summary note reminding the maintainer that newer commits remain on `main` for the next merge or manual `workflow_dispatch`.

The release commit triggers `CI` on `main`. Its downstream `workflow_run` finds `lastTag.commit === head.sha` and `M === lastTag.version` and exits with `none`, so the pipeline cannot loop.

### Major releases

A major version is published only when:

- every active eligible breaking commit belongs to a merged PR on `main` carrying `release:major`, or
- a maintainer dispatches `workflow_dispatch` with `bump=major`.

An unlabeled breaking commit makes every later run fail visibly (`unauthorized-breaking`), because the commit stays in `lastTag..HEAD`. Recovery is either reverting the breaking commit (D5 cancels it cleanly) or dispatching `bump=major`. This stops hotfixes while an unlabeled breaking change remains active, which is accepted in exchange for never publishing an unintended major. A `dry_run` dispatch prints the full plan without writing anything.

### Operator prerequisites

These live changes cannot be made from the repository. App creation requires the maintainer in the GitHub UI. Each prerequisite is verified read-only with `gh api` before enabling live releases.

- Create a GitHub App owned by `Acrazie` with strictly repository permissions `Contents: write` and `Metadata: read` (zero `Pull requests`, `Actions`, `Workflows`, or `Administration` permissions). Install it on `Acrazie/mirage` only (`repository_selection: "selected"`).
- Add the App as a bypass actor (type `Integration`, mode `always`) to ruleset `29859203`. Keep the existing admin bypass, `required_status_checks`, `pull_request`, `deletion`, and `non_fast_forward` rules unchanged.
- Create environment `release` restricted to deployment branch `main`, holding variable `RELEASE_APP_ID` and secret `RELEASE_APP_PRIVATE_KEY`.
- Create label `release:major`.

### Documentation

- `docs/07-contributing.md`: add a short "Releases" section covering the `mirage/` trigger rule, bump table, major path, `dry_run`, resume behavior, and the rule that pull requests never edit manifest versions or `CHANGELOG.md`. Update the existing `Changelog (cliff.toml)` bullet to state that `bun run changelog` is for local preview only rather than manual PR edits.
- `AGENTS.md`: remove the hardcoded `(currently 3.0.0)` version string, keep the 4-manifest SemVer 2.0.0 parity rule, and state that only the release workflow bumps versions and updates `CHANGELOG.md`.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Rolling release PR (release-please style) | Needs an extra credential to get CI on the bot PR and still requires a PR and a merge per release. |
| Bump in every feature PR plus a CI check | Parallel or stacked PRs conflict on the version lines, as described in `docs/04-multiple-prs.md`. |
| Remove `version` from manifests so each commit is a version | Loses SemVer and `validate-plugins.ts` requires a valid SemVer. Only Claude Code documents the commit-SHA fallback. |
| Tag-only release with no manifest commit | Manifests would not carry the released version, which clients read. |
| A release for every merge | Docs-only and CI-only merges would publish versions with no client effect. |
| Annotated tags via `POST /repos/{owner}/{repo}/git/tags` | GitHub's REST API does not sign tag objects (`verified: false`, `reason: "unsigned"`), so it does not provide verified tag signatures without storing a signing key. |
| Deploy key as bypass actor instead of an App | Simpler, but less auditable and scoped. Not chosen by the human. |
| Keep SSH-signed tags | Requires a local signing key, so a human step remains. Not chosen by the human. |

## Acceptance criteria

Every criterion has a counterexample it must catch.

- **AC-01. Plan rules.** `scripts/release.test.ts` (zero `git`, zero network) covers every row of the precedence table plus: `fix:` under `mirage/` → `patch`; `feat:` + `fix:` → `minor`; `docs:` outside `mirage/` → `none`; path containing `mirage` outside `mirage/` (`scripts/update-mirage.ts`) → `none`; deleted or renamed file under `mirage/` → eligible; `feat(scope)!:` and line-anchored `BREAKING-CHANGE:` footer without `release:major` → fail (`unauthorized-breaking`); prose containing `"BREAKING CHANGE:"` mid-line → not breaking; multi-PR isolation (PR #A with `release:major` does not authorize an unlabeled breaking commit in PR #B); `release:major` on a PR with eligible commits and zero breaking commits → fail (`unmatched-major-label`); revert cancellation (revert of an unlabeled breaking commit cancels it and leaves `none`/`patch`; re-revert restores it and fails closed; revert of a pre-tag commit remains `patch`); non-conventional subject touching `mirage/` → `patch`; manifest mismatch/drift → fail; prerelease or malformed `v*` tag → fail; override downgrade (`patch` over pending `feat`) → fail; untagged `chore(release): X.Y.Z` at `HEAD` and behind trailing commits → `resume` targeting that release commit SHA; `lastTag.releaseExists === false` → `resume`. Counterexample: releasing on any commit fails the docs-only and `scripts/update-mirage.ts` cases; range-wide label checking fails multi-PR isolation.
- **AC-02. File rewrite and changelog contract.** Pure fixture tests show: the 4 manifests change `"version"` only while preserving 2-space formatting and trailing LF; the 3 root marketplaces stay untouched; `updateChangelog` handles both existing `## [Unreleased]` and absent `## [Unreleased]`; footer `[unreleased]:` advances to `vX.Y.Z...HEAD` and `[X.Y.Z]: .../compare/vPREV...vX.Y.Z` is inserted while `## [1.0.0] - 2026-12-19` through `[unreleased]: ` stays byte-identical (`AC-39.1a`); an empty or bullet-free `git-cliff` output synthesizes the deterministic maintenance section; `extractReleaseNotes` produces identical notes for normal and `resume` modes; `validate-plugins` accepts the rewritten package. Counterexample: reformatting JSON, dropping a trailing LF, omitting `[X.Y.Z]:`, or duplicating `# Changelog` fails the byte assertions.
- **AC-03. Workflow and policy checks.** `bun run check:yaml`, `bun run check:repo`, and `dagger check` (`actionlint` clean) pass, and `scripts/dx-checks.test.ts` adds negative tests verifying: top-level `permissions: {}`; `plan` and `publish` on `ubuntu-24.04` with explicit `timeout-minutes` and read-only `GITHUB_TOKEN` (`contents: read`, `pull-requests: read`); `environment: release` and `actions/create-github-app-token` only in `publish`; `persist-credentials: false` and `fetch-depth: 0` on checkouts; `head_repository.full_name == github.repository` on `workflow_run`; off-`main` `workflow_dispatch` failure guard; `concurrency: { group: release, cancel-in-progress: false }`; SHA-pinned actions and `git-cliff` SHA-256 enforced by `scripts/check-automation-policy.ts` and `scripts/check-ci-native.ts`; Renovate keeps strictly 7 groups; `expectedHeadOid` in `createCommitOnBranch`. Counterexample: moving `environment: release` or `contents: write` outside `publish`, or dropping `expectedHeadOid`, fails.
- **AC-04. Prerequisites.** Read-only `gh api` checks confirm: App installation has `repository_selection == "selected"` for `Acrazie/mirage` only and permissions strictly `{ contents: "write", metadata: "read" }` (zero `workflows`, `actions`, `administration`, or `pull_requests` permissions); ruleset `29859203` lists the App as an `Integration` bypass actor with all existing rules intact; environment `release` is limited to branch `main`; label `release:major` exists. Counterexample: an App installed on all repositories or holding `pull_requests` or `workflows` write fails.
- **AC-05. Positive live run.** After this change merges, a later merged PR containing a `fix:` under `mirage/` produces, with zero human action: a `chore(release): X.Y.Z` commit authored by the App with `commit.verification.verified === true`; lightweight tag `vX.Y.Z` pointing to that release commit; `/releases/latest` non-draft, non-prerelease release whose body equals `extractReleaseNotes(CHANGELOG.md, X.Y.Z)`; 4 manifests at `X.Y.Z`; the downstream `CI` run triggered by `chore(release): X.Y.Z` passes on both `amd64` and `arm64`; and that `CI` run's downstream `release.yml` run exits `none`. Counterexample: a tag on the merge commit, a failing hardcoded-version test on `chore(release): 3.0.1`, or a looping release run fails.
- **AC-06. Negative live run.** A merged docs-only PR outside `mirage/` leaves the tag list and `main` unchanged, and `release.yml` ends successfully with `none`.
- **AC-07. Idempotence, dry run, and resume.** A live `workflow_dispatch` on an already-released `HEAD` creates no commit or tag and exits `none`. Fixture tests (plus an optional pre-release `dry_run` probe while a `fix:` is pending) verify `dry_run` with `bump=major` on a pending `fix` prints the major plan with zero writes, `resume` at `HEAD`, and `resume` behind a trailing merge.
- **AC-08. Documentation.** `bun run check:docs` passes with `0 problems`; `AGENTS.md` contains no hardcoded version string; `docs/07-contributing.md` documents the bump table, major path, `dry_run`, resume behavior, and "no manual version or changelog edit" rule, and marks `bun run changelog` as local preview only.
- **AC-09. No regression.** `bun run check` and `dagger check` pass on the implementation PR, including `scripts/check-docs-v2.test.ts` (`AC-39.1a`) after repairing the `CHANGELOG.md` `3.0.0` footer link, and `scripts/check-cutover-v2.test.ts` / `scripts/check-plugin-v2.test.ts` with SemVer 2.0.0 + parity checks.

The first real major release is deferred. `AC-01` and `AC-07` cover its logic, and the live path is verified at the first major.

## Risks and rollback

| Risk | Mitigation |
| --- | --- |
| The App key can push to protected `main`. | Key stored only in environment `release` limited to `main`. App permissions limited strictly to `Contents: write` and `Metadata: read`. `publish` runs only merged `main` code after CI passes. Suspending/revoking the App removes the bypass immediately. |
| An unlabeled breaking commit blocks later releases. | Fails visibly (`unauthorized-breaking`). Recover by reverting the breaking commit (D5 cancels it cleanly) or running `workflow_dispatch` with `bump=major`. |
| A newer merge whose CI fails can leave an earlier superseded `workflow_run` unreleased. | The superseded run emits a `::warning::` annotation and summary note. Fixing the newer commit's CI or running `workflow_dispatch` publishes both. |
| Every release adds a commit to `main`, and strict checks force open PRs to update their branch. | Same one-click update already needed after each merge. Accepted. |
| Release tags are lightweight and not SSH-signed. | Points to a GitHub-verified `createCommitOnBranch` commit (`commit.verification.verified === true`). Matches existing `v1.0.0`, `v2.1.0`, and `v2.3.0`. Disclosed under D4 for confirmation at approval. |
| Partial failure leaves an untagged `chore(release): X.Y.Z` commit, possibly followed by a newer merge. | D7 (`resume`) targets the untagged release commit SHA directly, extracts notes from `CHANGELOG.md` at that commit, creates the release, and reminds that trailing commits remain. |
| `git-cliff` or App action supply-chain drift. | `actions/create-github-app-token` is SHA-pinned (`github-actions`) and `git-cliff` is SHA-256 checksum-pinned (`ci-tools`), both verified by `check-automation-policy.ts` and `check-ci-native.ts` and tracked by Renovate. |
| Ruleset bypass behavior for `createCommitOnBranch` is not yet live-tested. | The implementation PR touches nothing under `mirage/`, so its merge is a `none` no-op allowing a safe `dry_run` probe first. `createCommitOnBranch` fails closed with zero side effects if ruleset bypass fails. `AC-05` proves the live write path. |

Rollback: run `gh workflow disable release.yml`, remove the App from ruleset `29859203`, delete `RELEASE_APP_PRIVATE_KEY` from environment `release` (or suspend/uninstall the App), and revert the implementation PR. A defective release is fixed by a newer release. Published tags never move.

## Review status

**Ready for approval (0 blockers).** Human approval (including explicit confirmation of the disclosed `D4` lightweight-tag API constraint) and separate implementation authorization are pending.

- **`AMR-R1`** — Fresh read-only `Independent Design Reviewer` (`research` subagent, session `914c5443-d546-4b9d-aa2c-6ad15d4814ec`). Read `20/20` entries (`17` `READ_FULL`, `3` `ABSENT_VERIFIED`). Verdict: **Not ready for approval (6 blockers)** (`AMR-R1-C01`, `AMR-R1-C02`, `AMR-R1-M01`–`M04`, plus `m01`–`m03` and `n01`). Body SHA-256 `1aaa412a8560c42c2330280f483c592999cc4eff935cfca9352f78a1b026ff5d`. Manifest SHA-256 `80d1f9f9cbdd5f6f9862c4e853747181c88a17b3c602af3ea66aeec24749506a`.
- **`AMR-R2`** — Fresh read-only `Independent Design Reviewer` (`research` subagent, session `b3f821d8-ce87-40ab-aa28-e5c69a430ae7`). Read `34/34` entries (`31` `READ_FULL`, `3` `ABSENT_VERIFIED`), zero omissions, zero hash drift verified before and after review. Confirmed all `AMR-R1` blockers, minor findings, and nit resolved. Verdict: **Ready for approval (0 blockers)**. Body SHA-256 `c63563a8aadf59aa901a55c071e08ae50b8cb432d7e8bcb6aaae4b5c9bde021a`. Manifest SHA-256 `892fde94fa2301c8eb74ca22f45da71a7799d3724c05fdf2d37ed93c5ed6b296`.

- **Integrity and isolation:** Parent verified body, manifest, all `31` frozen `0o444` snapshot files, all `30` live repository sources, and all `3` expected absences before and after `AMR-R2` with zero drift. Both review rounds ran in fresh `research` subagent sessions with zero parent history, read-only tool calls only (`read_file`, `ls -la`, `shasum -a 256`, `test -e`, `grep -n`), and zero file mutations, Git mutations, or MCP calls. Audit note: `run_command` and `context7_context7` were declared in the `research` subagent toolset (unused for mutations); host-level kernel blocking of shell/MCP tools is enforced by role compliance and parent snapshot verification.
- **Limits:** Documentary design review only against the `34` frozen `AMR-R2` entries at base `218e64b4da57ff08afa2033cdcf2e17de70600d1`. No implementation files exist yet. Live GitHub state (ruleset `29859203`, `allow_auto_merge`, existing tag signatures, `POST /repos/{owner}/{repo}/git/tags` unsigned behavior), upstream `actions/create-github-app-token` SHA `acaece7d8da19e4b5d04e168913c70a76932682e` (`v3.5.0`), and `git-cliff 2.14.2` tarball SHA-256 `fa21e2fc70046fcfd0e43e5e4613873ab799aff3d9dc8559c00d31b270e417d0` were not frozen in the batch and are verified during prerequisites / CI execution. `bun run check:docs` could not run in this worktree because `node_modules` (`github-slugger`) is not installed; a read-only Python check verified every relative file link and heading anchor in the specification.
- **Non-blocking implementation reminders from `AMR-R2`:**
  - `AMR-R2-m01`: in `scripts/check-automation-policy.ts`, validate every occurrence of `actions/checkout` across `ci.yml`, `action.yml`, `labels.yml`, and `release.yml` (reject conflicting SHAs rather than last-write-wins), and add `.github/workflows/release.yml` to `mkFixture` in `scripts/dx-checks.test.ts`.
  - `AMR-R2-m02`: include `changelogHasSection: boolean` on `lastTag` and `existingTags: string[]` on `plan(input)` in `scripts/release.ts`; scope post-release check 2(b) (`commit.verification.verified === true`) appropriately for Rule 3 (`lastTag.releaseExists === false`).
  - `AMR-R2-m03`: pass `<lastTag>..HEAD` or `--tag-pattern '^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$'` to `git-cliff` so its commit range matches `plan` even when unrelated non-`v*` tags exist.
  - `AMR-R2-m04`: resolve revert chains to the root target commit (`C3 -> C2 -> C1`) in Rule 7 and handle/test impure revert commits carrying unrelated `mirage/` edits.
  - `AMR-R2-m05`: document that Renovate bumps the `git-cliff` version string only (not the tarball SHA-256), so `git-cliff` bump PRs fail closed until a maintainer updates the digest.
  - `AMR-R2-m06`: prepend `$staging` to `PATH` (or invoke `"$staging/bun" check --no-script` directly for both tsconfigs) in `publish` step 5 so pinned Bun `1.5.0` runs `check:types`.
  - `AMR-R2-n01`: explicitly state the `{ prNumber: null, prLabels: [] }` fallback for merge commits without a merged PR to `main`; note `git diff-tree -M` without `-C` reports copies as `A`; tighten `releaseCommitsInRange` regex to strict SemVer; use multiline `/^- /m` and blank-line normalization in `updateChangelog`; optionally pass `permission-contents: write` / `permission-metadata: read` on `actions/create-github-app-token` as defense-in-depth. (Pre-existing unrelated drift noted outside scope: `scripts/check-automation-policy.ts:65` labels `actions/upload-artifact` as `"v7.0.0"` while `.github/actions/native-ci/action.yml:37` comments `# v7.0.2` for the same SHA.)

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `c63563a8aadf59aa901a55c071e08ae50b8cb432d7e8bcb6aaae4b5c9bde021a`
- Manifest SHA-256: `892fde94fa2301c8eb74ca22f45da71a7799d3724c05fdf2d37ed93c5ed6b296`

```text
docs/specs/2026/12/2026-12-29-automated-micro-releases.md body c63563a8aadf59aa901a55c071e08ae50b8cb432d7e8bcb6aaae4b5c9bde021a
docs/specs/2026/12/2026-12-19-release-mirage.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 be12e4187e17ac274edb955c1db73d92cd7f3005370ecb9e70868563c86c398f
docs/specs/2026/12/2026-12-18-changelog-git-cliff.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 75f1774bd41523721807796084e31ebbf3e3083d06da053cedfba199f0e40a78
docs/specs/2026/12/2026-12-21-changelog-config-redesign.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 6bd8e70f3ef6afdb0dec468d11b2396d9a8b70f0251739a43905dbb061342a64
docs/specs/2026/12/2026-12-19-github-automation-dx.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 e37e5032f16683420d4984aa6710bbde2a2409975c881ade3a9ac78f6fa34422
docs/specs/2026/12/2026-12-27-pr-workflow-improvements.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 c586479c4f65006e4f463040e3142b1684277cb307e46492555308f25f62b51e
docs/specs/2026/12/2026-12-18-setup-github-repo.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 b3805e0b6c24bc95057d1b9d63edf9abf4201e51019c841450fb1d51c44a61b8
docs/specs/2026/12/2026-12-26-mirage-2-dagger-ci.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 abedcd50d812096f9083e2a082a21b97c73367f0edc86650ed8494c38e123329
docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 d4f38740a7d53d2f3e612c4c6e593738741fcd3d67b6f4a2c3d9939364da3e6c
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32
docs/specs/2026/12/2026-12-29-native-typescript-and-ci-unification.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 2c5c51972edc7b5125e28ee1fe2f98643d48af4d364e976288c83c3420dd83ec
docs/specs/2026/12/2026-12-29-client-plugin-update.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 050eb7640c1cd04add969b164ee2210bcf6c616a9c70891f0dae26a1cf0a1a24
AGENTS.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 26738145496622e1e0600791e02c6ed22f3f8a3ceb63c11ce060c0c68f60dbc2
CHANGELOG.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 adece5fd01cf8af6b287e737314a002b25d5535f10796916e9dc761a2d29ae9b
cliff.toml 218e64b4da57ff08afa2033cdcf2e17de70600d1 1873baa678ec1123534750ab1db12f60bea567937e06f004d8cc012bc4e7ded2
package.json 218e64b4da57ff08afa2033cdcf2e17de70600d1 8819015a1e2602198f7947bde88556310ce7795050dad2f023eb0d97f7b92ee3
.github/workflows/ci.yml 218e64b4da57ff08afa2033cdcf2e17de70600d1 6088307e7b20045f19fec11a9fe0ec4a28e2947b08125152038c1edb271ea2d0
.github/workflows/labels.yml 218e64b4da57ff08afa2033cdcf2e17de70600d1 138e4435e108f0173bd068480ef13811c4b5d6ec0334bc0a1122ceba4c0f3020
.github/actions/native-ci/action.yml 218e64b4da57ff08afa2033cdcf2e17de70600d1 ae141ab2e5ef81bdd53c76748156459789e9460ed362abbd7badb8bcaa560dbe
.github/renovate.json 218e64b4da57ff08afa2033cdcf2e17de70600d1 5337638e3658c88e495dd819fbcd9c73e371f0f8b578331b3ef625bc4c967c2e
.dagger/src/images.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 fe2dfd3fbd5902665ed12043ed6e9fa2a7b8e2f00d58b2628bd9828390a14681
docs/07-contributing.md 218e64b4da57ff08afa2033cdcf2e17de70600d1 aed135be1c8b7ecdd76b97d10237f7672d879755a659068943c105da03de61de
scripts/validate-plugins.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 5af2286705214941ccf161bb1a0930fe521c8b075f978674011587a1f0fce93b
scripts/test-suite-inventory.json 218e64b4da57ff08afa2033cdcf2e17de70600d1 08ce2a8cbe7043e7b81473a905acbf40c262e2e5fea219d66b13a718e245d075
scripts/check-ci-native.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 3a09bcb3fa329d8bb3a60c2647a281aababd0a2be90d28540986ba4dcc49ef56
scripts/check-github-yaml.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 cf58664701a1f9b7e23696c01ac99725a4a447e4d67086ec350d472850e88457
scripts/check-automation-policy.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 cd53b5a4ed0e2363949acc370848540046828e4819a10b20cd5fa49963aa6022
scripts/check-cutover-v2.test.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 e11715152e8cf84f75ddc60c102716897ea5a008160ac170216ec4b260debfda
scripts/check-plugin-v2.test.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 5f9673d0622b9f53d0beb8c43dc1b4292bee80d3bf9cb41901f7bb0ce8cf69fe
scripts/check-docs-v2.test.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 6a73764dff2356f1b14550eeb687a1f6671f1dad0456ab471be9580fba4c38ff
scripts/dx-checks.test.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 1878a813f3475fe297852d7daeb26ee4f22756af793f32fa4ffa0b6b28db5489
scripts/release.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 absent
.github/workflows/release.yml 218e64b4da57ff08afa2033cdcf2e17de70600d1 absent
scripts/release.test.ts 218e64b4da57ff08afa2033cdcf2e17de70600d1 absent
```
