# Match Latest Release Heading in release.test.ts

## Problem and scope

`scripts/release.test.ts` asserted a hardcoded `## [3.0.0] - 2026-12-29` heading when testing `updateChangelog` against the live `CHANGELOG.md`. After `chore(release): 3.1.0` (`4d82b7f`) landed on `main`, that assertion failed because the latest heading became `## [3.1.0] - 2026-12-30`.

Scope is strictly limited to `scripts/release.test.ts` and this micro-specification. No files under `mirage/` or `CHANGELOG.md` are modified, so merging this change will not trigger an automated release.

## Prior decisions

- The user explicitly authorized option `a`: fix this pre-existing test bug in a dedicated PR against `main` ahead of rebasing and merging PR #69 and PR #70.

## Acceptance criteria

- `AC-01`: `node --test scripts/release.test.ts` passes against `CHANGELOG.md` at `v3.1.0` and any subsequent SemVer release heading without hardcoding `3.0.0`.
- `AC-02`: `bun run check` and `dagger check` pass cleanly with zero edits under `mirage/`.

## Review status

- Verdict: Exempted — single-file test assertion fix that triggers none of the mandatory independent-review triggers (no security or authentication changes, no destructive data changes, no multi-module contract/schema/public API changes, no concurrency or retry logic, and no plugin runtime or rule changes).
- Body SHA-256: `99c692a30f49077bcf00d2828300d396538c83f0199a242576ed9bfb4e34fe16`
- Manifest SHA-256: `c0c9ea766f2eab78227b6b2f6409929283553cac7637cc17dfb992b827c8eb87`

```text
docs/specs/2026/12/2026-12-30-release-test-latest-heading.md body 99c692a30f49077bcf00d2828300d396538c83f0199a242576ed9bfb4e34fe16
scripts/release.test.ts 4d82b7fdc0d894f78b235b5ba19394bebc8b3ce3 613313083a130380ce032ee5365878710dd0079e7a38d3d0e781771497e03ba9
```
