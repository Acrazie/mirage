# How Mirage Works

Mirage is a single-source plugin of **30 functional files**, **4 native client manifests**, a logo asset, **4 zero-dependency Native TypeScript tools**, and **1 shared internal confinement module** (`_confined.mts`).

![Five public entries: mode, shape, setup, retro, and help.](diagrams/v2/entry.svg)

## Architecture at a Glance

| Layer | Count | Components |
| --- | --- | --- |
| Public entries (`skills/`) | 5 | `mode`, `shape`, `setup`, `retro`, `help` |
| Internal procedures (`procedures/`) | 8 | `investigation`, `design`, `planning`, `development`, `debugging`, `verification`, `delivery`, `catch-up` |
| On-demand references (`references/`) | 10 | `architecture`, `diagnostics`, `engineering`, `performance`, `plugin-maintenance`, `project-verification`, `prototyping`, `pull-request-template`, `visual-verification`, `writing` |
| Independent roles (`roles/`) | 2 | `reviewer`, `verifier` |
| Local Native TypeScript tools (`scripts/`) | 4 | `spec-integrity.mts`, `watch-pr.mts`, `mirage-config.mts`, `retro-signals.mts` |
| Shared internal helper (`scripts/`) | 1 | `_confined.mts` |

## Cryptographic Approval Gate

Every product change is bound to an approved [specification](03-workflows.md#designing-and-planning-a-change-design) before implementation.

![Spec integrity and human approval gate: hash, independent read-only review, human consent, and verify-consent.](diagrams/v2/approval.svg)

1. `spec-integrity.mts hash` computes the SHA-256 of the specification body (all bytes preceding `## Review status`) and the manifest of source inputs and expected absences.
2. When review is required, the independent **Reviewer** inspects a frozen read-only (`0o444`) snapshot in a fresh session with no parent history until 0 blockers remain.
3. The human approves the specification and explicitly authorizes implementation.
4. `spec-integrity.mts verify-spec` and `verify-consent` verify path confinement (rejecting symlinks and `nlink > 1` hard links), exact SHA-256 parity, and consent scope before the first product edit.

## Strict Read-Only and Consent Boundaries

- `help` and read-only `mode` questions never write files.
- `shape` stays read-only during interviews, writes `docs/domain.md` only after exact diff preview and explicit approval before hashing, and never edits product code.
- `setup` audits and configures a single Git repository, inspects the active installation, host capabilities, and project verification environment in read-only mode by default, and performs approved edits or provider maintenance only after explicit approval.
- `retro` harvests friction signals in read-only mode by default and proposes Inverse Pyramid hardening diffs for explicit approval.
- Principles are applied internally without unprompted citation, and no workers, subagent swarms, or autonomous background loops are spawned.

---

[← Multiple PRs](04-multiple-prs.md) · [Index](README.md) · [Next: Reference →](06-reference.md)
