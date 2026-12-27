---
name: help
description: Explain Mirage 2.0.0 commands, client invocation syntax, host limits, and v1-to-v2 command equivalences offline without running tasks or editing files.
disable-model-invocation: true
---

# Mirage Help

Answer questions about Mirage 2.0.0 offline from the installed package without starting workflows, executing tasks, running `Setup` writes, or editing files.

## Read-only and offline rules

- **Strictly read-only and non-executing.** Answer the user's question concisely and provide at most one example prompt the user can send. Never execute a task, start [Mode](../mode/SKILL.md) work, run [Setup](../setup/SKILL.md) cleanup, edit files, create configuration, or perform external mutations.
- **Work-request guard.** If the user sends a work request (such as `"fix this bug"`) while invoking `Help`, remain strictly read-only and return the exact `Mode` prompt the user can send to start that work.
- **100% offline.** Answer all core questions from this installed file and sibling local package files (`../mode/SKILL.md`, `../setup/SKILL.md`). Never download external documentation or rely on network access, the current working directory, or a source checkout.

## Public entries and explicit invocation

Mirage 2.0.0 exposes strictly three public commands. All three require explicit invocation (`disable-model-invocation: true`) and never auto-activate on casual turns:

| Command | Purpose | Boundary |
| --- | --- | --- |
| [Mode](../mode/SKILL.md) | Understand code, design and plan changes, implement approved work, debug, verify, and deliver PRs using internal procedures and references | No mandatory restatement, no default principle citations, no workers or autonomous loops, never auto-runs `Setup` |
| [Setup](../setup/SKILL.md) | Inspect active installation provenance, host capabilities, project verification tools, and legacy v1 remnants; perform confined maintenance only on explicit request | Read-only by default, zero mandatory config files, no model tiers or panels, no implicit downloads |
| `Help` | Explain commands, invocation syntax, host limits, and v1-to-v2 mappings | Strictly read-only, offline, never executes tasks |

## Client invocation syntax and host limits

| Client | Commands | Notes |
| --- | --- | --- |
| Codex | `$mirage:mode`, `$mirage:setup`, `$mirage:help` | Plugin-qualified names |
| Claude Code | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | Plugin-qualified names |
| Cursor | `/mode`, `/setup`, `/help` | Exact native display names and built-in command precedence depend on the client plugin loader |
| Antigravity | `/mode`, `/setup`, `/help` | Exact native display names and built-in command precedence depend on the client plugin loader |

**Host limits.** Independent `Reviewer` requires a fresh, strictly read-only session without author history. Specialized PR tracking targets GitHub.com via read-only `gh` without changing authentication, while local workflows work with any Git host. No client-specific model panels or Cursor-only features are required.

## Migrating from v1

Mirage 2.0.0 replaces the 59 v1 public skills with `mode`, `setup`, and `help` and does **not** reintroduce the 56 removed or merged commands as aliases.

- **Kept (3 public entries, renamed):** `mirage-mode` → `mode`, `setup-mirage` → `setup`, `mirage-help` → `help`.
- **Merged into internal `Mode` procedures and references (42 skills: 18 commands + 24 principles, no standalone commands):**
  - `how`, `why`, `teach` → `Investigation`
  - `architect`, `blast-radius`, `reframe`, `sharpen`, `in-your-own-words` → `Design` and `Architecture`
  - `tdd`, `typescript-best-practices`, `no-comments` → `Development` and `Engineering`
  - `unslop`, `technical-writing` → `Writing`
  - `recall`, `ketchup` → `Catch Up`
  - `benchmark-checklist` → `Performance` (loaded only for measurements or quantitative evaluations)
  - `create-verification-skill`, `maintain-verification-skill` → `project-verification`
  - All 24 `principle-*` skills → embedded in behavior, procedures, and checks without default citation
  - Playbooks `babysit`, `shipping`, `opening-a-pr` → `Delivery`; `bug-fix`, `runtime-forensics`, `trace-forensics` → `Debugging`; `multi-phase-plan` → `Planning`; `visual-parity` → `visual-verification`; `prototype` → `Prototyping`
- **Retired (14 v1 skill directories plus legacy playbooks and mechanisms removed, not aliased):** `swarm`, `arena`, `interrogate`, `figure-it-out`, `show-me-your-work`, `statechart`, `create-formal-verification-skill`, `maintain-formal-verification-skill`, `ketchup-video`, `bro`, `automate-me`, `reflect`, `correct`, `no-prose`, plus legacy playbooks/mechanisms `autonomous-run`, `autopilot-full`, `autopilot-stack`, `/loop` overnight runs, per-role model budgets and panels, automatic merging, Origin CLI integrations, and persistent project managers.

**Preserved boundaries.** The Git remote named `origin` remains usable, and existing user-owned formal verification assets remain untouched.

## Example prompt

```text
/mode Explain how authentication works in this repository without editing files.
```
