# Verification

Mirage treats verification as an independent proof stage backed by strict suite inventories, cryptographic spec checks, and explicit reporting of any unverified host.

![Independent verification: export clean snapshot, run mandatory suites, audit criteria, and report verdict.](diagrams/v2/verification.svg)

## Local and CI Verification Commands

| Command | Scope |
| --- | --- |
| `bun run check:docs` | Validates links, heading anchors, and historical link records (`scripts/documentation-link-context.json`). |
| `bun run check:repo` | Runs every suite in `scripts/test-suite-inventory.json` (`sets.repo`) under Node 26 with strict JUnit/event validation. |
| `bun check --no-script` | Root TypeScript typecheck (distinct from `bun run check`). |
| `dagger check` | Runs containerized ShellCheck, GitHub workflow lint, Python tests, repo checks, tool runtime checks, and transitional v1 checks. |

## Mandatory Suite Inventory and Zero-Skip Rules

- `scripts/test-suite-inventory.json` enumerates every required test suite per platform (`darwin-arm64`, `darwin-x64`, `linux-arm64`, `linux-x64`).
- `scripts/check-matrix.mjs` and `scripts/check-verification-evidence.mjs` fail closed on missing suites, empty test files, skipped-only suites, or missing JUnit/event artifacts.

## Built-In Verification Tools

- **`mirage-v2/scripts/spec-integrity.mjs`:** Verifies specification body SHA-256, manifest SHA-256, root path confinement (`check-path`), and consent evidence (`verify-consent`) across Node and Bun with zero dependencies.
- **`mirage-v2/scripts/watch-pr.mjs`:** Inspects PR status, required checks, stacked bases, and armed auto-merge state (`inspect`, `watch`, `assess-transition`).
- **`scripts/verify-plugin-v2-readonly.mjs`:** Observes filesystem operations continuously during read-only diagnostics and refusal windows, detecting transient writes and returning `NOT_VERIFIED` if observation is interrupted.

## Independent Verifier and Migration Matrix

Before any Draft PR is marked Ready or merged, a fresh **Verifier** session runs against an isolated export of the exact commit and reports per-criterion status (`Pass`, `Fail`, `Unverified`, or `Not executed`). Static CI never claims native client behavior; live client proofs and the 23 migration scenarios (`MIG-01` through `MIG-23`) are tracked in [tests/scenarios.md](../tests/scenarios.md).

---

[← Contributing](08-contributing.md) · [Index](README.md)
