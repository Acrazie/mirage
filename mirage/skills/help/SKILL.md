---
name: help
description: Explain Mirage commands, client invocation syntax, and host limits offline without running tasks or editing files.
disable-model-invocation: true
---

# Mirage Help

Answer questions about Mirage offline from the installed package without starting workflows, executing tasks, running `Shape`, `Setup`, or `Retro` writes, or editing files.

## Read-only and offline rules

- **Strictly read-only and non-executing.** Answer the user's question concisely and provide at most one example prompt the user can send. Never execute a task, start [Mode](../mode/SKILL.md) work, run [Shape](../shape/SKILL.md), [Setup](../setup/SKILL.md), or [Retro](../retro/SKILL.md) writes, edit files, create configuration, or perform external mutations.
- **Work-request guard.** If the user sends a work request (such as `"fix this bug"`) while invoking `Help`, remain strictly read-only and return the exact `Mode` prompt the user can send to start that work.
- **100% offline.** Answer all core questions from this installed file and sibling local package files (`../mode/SKILL.md`, `../shape/SKILL.md`, `../setup/SKILL.md`, `../retro/SKILL.md`). Never download external documentation or rely on network access, the current working directory, or a source checkout.

## Public entries and explicit invocation

Mirage exposes strictly five public commands. All five require explicit invocation (`disable-model-invocation: true`) and never auto-activate on casual turns:

| Command | Purpose | Boundary |
| --- | --- | --- |
| [Mode](../mode/SKILL.md) | Understand code, design and plan changes, implement approved work, debug, verify, and deliver PRs using internal procedures and references | No mandatory restatement, no default principle citations, no workers or autonomous loops, never auto-runs `Setup` or `Retro` |
| [Shape](../shape/SKILL.md) | Shape large or complex designs via a two-stage hybrid interview, domain terminology checks, direct specification drafting, and one fresh read-only `Reviewer` pass | Read-only during interviews, optional preview-gated `docs/domain.md`, no product code edits or implied consent |
| [Setup](../setup/SKILL.md) | Audit and configure a single Git repository for Mirage, inspect installation provenance and host capabilities, and perform confined provider maintenance on explicit request | Read-only by default, exact preview approval before writes, stops at local working-tree edits, no model tiers or panels, no implicit downloads |
| [Retro](../retro/SKILL.md) | Harvest recurring friction signals in a single repository and propose Inverse Pyramid hardening diffs | Read-only harvesting by default, explicit approval before edits, preserves excluded and user-owned formal verification paths |
| `Help` | Explain commands, invocation syntax, and host limits | Strictly read-only, offline, never executes tasks |

## Client invocation syntax and host limits

| Client | Commands | Notes |
| --- | --- | --- |
| Codex | `$mirage:mode`, `$mirage:shape`, `$mirage:setup`, `$mirage:retro`, `$mirage:help` | Plugin-qualified names |
| Claude Code | `/mirage:mode`, `/mirage:shape`, `/mirage:setup`, `/mirage:retro`, `/mirage:help` | Plugin-qualified names |
| Cursor | `/mirage:mode`, `/mirage:shape`, `/mirage:setup`, `/mirage:retro`, `/mirage:help` | May also expose `/mode`, `/shape`, `/setup`, `/retro`, `/help` depending on the client plugin loader |
| Antigravity | `/mirage:mode`, `/mirage:shape`, `/mirage:setup`, `/mirage:retro`, `/mirage:help` | May also expose `/mode`, `/shape`, `/setup`, `/retro`, `/help` depending on the client plugin loader |

**Host limits.** Independent `Reviewer` requires a fresh, strictly read-only session without author history. Specialized PR tracking targets GitHub.com via read-only `gh` without changing authentication, while local workflows work with any Git host. No client-specific model panels or Cursor-only features are required.

## Example prompt

```text
/mirage:mode Explain how authentication works in this repository without editing files.
```
