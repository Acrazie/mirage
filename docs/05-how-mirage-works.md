# How Mirage Works

Mirage 2.0.0 replaces the v1 multi-tree generator and 59-skill catalog with a compact single-source plugin of **24 functional files**, **4 native client manifests**, a logo asset, and **2 zero-dependency ESM tools**.

![Three public entries: mode, setup, and help, with zero legacy aliases.](diagrams/v2/entry.svg)

## Architecture at a Glance

| Layer | Count | Components |
| --- | --- | --- |
| Public entries (`skills/`) | 3 | `mode`, `setup`, `help` |
| Internal procedures (`procedures/`) | 8 | `investigation`, `design`, `development`, `debugging`, `verification`, `delivery`, `catch-up`, `setup` |
| On-demand references (`references/`) | 9 | `engineering`, `typescript`, `testing`, `writing`, `review`, `verification`, `git`, `migration`, `host-limits` |
| Independent roles (`roles/`) | 2 | `reviewer`, `verifier` |
| Local ESM tools (`scripts/`) | 2 | `spec-integrity.mjs`, `watch-pr.mjs` |

## Cryptographic Approval Gate

Every product change is bound to an approved [specification](03-workflows.md#designing-and-planning-a-change-design) before implementation.

![Spec integrity and human approval gate: hash, independent read-only review, human consent, and verify-consent.](diagrams/v2/approval.svg)

1. `spec-integrity.mjs hash` computes the SHA-256 of the specification body (all bytes preceding `## Review status`) and the manifest of source inputs and expected absences.
2. When review is required, the independent **Reviewer** inspects a frozen read-only (`0o444`) snapshot in a fresh session with no parent history until 0 blockers remain.
3. The human approves the specification and explicitly authorizes implementation.
4. `spec-integrity.mjs verify-spec` and `verify-consent` verify path confinement (rejecting symlinks and `nlink > 1` hard links), exact SHA-256 parity, and consent scope before the first product edit.

## Strict Read-Only and Consent Boundaries

- `help` and read-only `mode` questions never write files.
- `setup` diagnoses legacy v1 remnants in read-only mode first and removes only explicitly approved, root-confined legacy files.
- Principles are applied internally without unprompted citation, and no workers, subagent swarms, or autonomous background loops are spawned.

---

[← Multiple PRs](04-multiple-prs.md) · [Index](README.md) · [Next: Reference →](06-reference.md)
