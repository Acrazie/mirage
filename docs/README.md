# Mirage Documentation

Mirage 2.0.0 is a single-source workflow plugin for Codex, Claude Code, Cursor, and Antigravity. It exposes three public entries (`mode`, `setup`, `help`) and enforces spec-gated changes, independent review, and independent verification.

![Mirage 2.0.0 overview: 3 public entries, 8 internal procedures, 2 independent roles, and 2 zero-dependency ESM tools.](diagrams/v2/overview.svg)

## Reading Paths

| Goal | Start here |
| --- | --- |
| New user installing Mirage | [Install](01-install.md) → [Your first task](02-first-task.md) → [Workflows](03-workflows.md) |
| Coordinating stacked or parallel PRs | [Multiple PRs](04-multiple-prs.md) → [Verification](09-verification.md) |
| Migrating from Mirage 1.x | [Migration from v1](07-migration.md) → [Reference & v1 map](06-reference.md) |
| Contributing to `Acrazie/mirage` | [Contributing](08-contributing.md) → [Verification](09-verification.md) |

## All Guides

| # | Guide | Summary |
| --- | --- | --- |
| 1 | [Install](01-install.md) | Install Mirage 2.0.0 natively on Codex, Claude Code, Cursor, and Antigravity. |
| 2 | [Your first task](02-first-task.md) | Run a read-only consultation, then a small spec-gated fix. |
| 3 | [Workflows](03-workflows.md) | Understand, design, plan, build, debug, verify, and catch up. |
| 4 | [Multiple PRs](04-multiple-prs.md) | Manage dependent stacks (`A–B` + `C`) with `watch-pr.mjs` and human merge authority. |
| 5 | [How Mirage works](05-how-mirage-works.md) | Architecture of the 3 entries, 8 procedures, 9 references, 2 roles, and 2 ESM tools. |
| 6 | [Reference](06-reference.md) | Client syntax, host limits, and the exhaustive 59-command v1-to-v2 map. |
| 7 | [Migration from v1](07-migration.md) | Safe v1→v2 switchover, homonym protection, confined `setup` cleanup, and rollback. |
| 8 | [Contributing](08-contributing.md) | Repository layout, Bun 1.5.0, Dagger CI, hooks, `git-cliff 2.14.2`, and Renovate. |
| 9 | [Verification](09-verification.md) | Local checks, CI suite inventory, `spec-integrity.mjs`, `watch-pr.mjs`, and `tests/scenarios.md`. |

## Client Entry Commands

| Client | Mode | Setup | Help |
| --- | --- | --- | --- |
| Codex | `$mirage:mode` | `$mirage:setup` | `$mirage:help` |
| Claude Code | `/mirage:mode` | `/mirage:setup` | `/mirage:help` |
| Cursor | `/mirage:mode` | `/mirage:setup` | `/mirage:help` |
| Antigravity | `/mirage:mode` | `/mirage:setup` | `/mirage:help` |

---

[Next: Install →](01-install.md)
