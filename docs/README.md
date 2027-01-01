<img src="mirage.svg" width="56" height="56" alt="">

# Mirage Documentation

Mirage is a single-source workflow plugin for Codex, Claude Code, Cursor, and Antigravity. It exposes five public entries (`mode`, `shape`, `setup`, `retro`, `help`) and enforces spec-gated changes, independent review, and independent verification.

![Mirage overview: 5 public entries, 8 internal procedures, 2 independent roles, and 4 zero-dependency Native TypeScript tools.](diagrams/v2/overview.svg)

## Reading Paths

| Goal | Start here |
| --- | --- |
| New user installing Mirage | [Install](01-install.md) → [Your first task](02-first-task.md) → [Workflows](03-workflows.md) |
| Updating an existing installation | [**Update Mirage**](01-install.md#update-mirage) |
| Coordinating stacked or parallel PRs | [Multiple PRs](04-multiple-prs.md) → [Verification](08-verification.md) |
| Contributing to `Acrazie/mirage` | [Contributing](07-contributing.md) → [Verification](08-verification.md) |

## All Guides

| # | Guide | Summary |
| --- | --- | --- |
| 1 | [Install](01-install.md) | Install and update Mirage natively on Codex, Claude Code, Cursor, and Antigravity. |
| 2 | [Your first task](02-first-task.md) | Run a read-only consultation, then a small spec-gated fix. |
| 3 | [Workflows](03-workflows.md) | Understand, design, plan, build, debug, verify, and catch up. |
| 4 | [Multiple PRs](04-multiple-prs.md) | Manage dependent stacks (`A–B` + `C`) with `watch-pr.mts` and human merge authority. |
| 5 | [How Mirage works](05-how-mirage-works.md) | Architecture of the 5 entries, 8 procedures, 10 references, 2 roles, and 4 Native TypeScript tools. |
| 6 | [Reference](06-reference.md) | Public entries, client invocation syntax, host limits, and core boundaries. |
| 7 | [Contributing](07-contributing.md) | Repository layout, Bun 1.5.0, Dagger CI, hooks, `git-cliff 2.14.2`, and Renovate. |
| 8 | [Verification](08-verification.md) | Local checks, CI suite inventory, `spec-integrity.mts`, `watch-pr.mts`, and `tests/scenarios.md`. |

## Client Entry Commands

| Client | Mode | Shape | Setup | Retro | Help |
| --- | --- | --- | --- | --- | --- |
| Codex | `$mirage:mode` | `$mirage:shape` | `$mirage:setup` | `$mirage:retro` | `$mirage:help` |
| Claude Code | `/mirage:mode` | `/mirage:shape` | `/mirage:setup` | `/mirage:retro` | `/mirage:help` |
| Cursor | `/mirage:mode` | `/mirage:shape` | `/mirage:setup` | `/mirage:retro` | `/mirage:help` |
| Antigravity | `/mirage:mode` | `/mirage:shape` | `/mirage:setup` | `/mirage:retro` | `/mirage:help` |

---

[Next: Install →](01-install.md)
