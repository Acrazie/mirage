# Reference

Mirage exposes five public entries (`mode`, `shape`, `setup`, `retro`, `help`). All five require explicit invocation and never auto-activate on casual turns.

![Four native clients loading one single-source plugin tree with zero generator.](diagrams/v2/clients.svg)

## Public Entries

| Entry | Purpose | Boundary |
| --- | --- | --- |
| `mode` | Understand code, design and plan changes, implement approved work, debug, verify, and deliver PRs using internal procedures and references. | Read-only for consultations; spec-gated and human-authorized for changes; no workers or autonomous loops. |
| `shape` | Shape large or complex designs via a two-stage hybrid interview, domain terminology checks, direct specification drafting, and one fresh read-only `Reviewer` pass. | Read-only during interviews; optional preview-gated `docs/domain.md` before hashing; never edits product code or implies consent. |
| `setup` | Audit and configure a single Git repository (`.mirage/config.toml`, `AGENTS.md`, PR template, `verify-*` skill, DX hooks, optional GitHub forge rules); inspect installation and host capabilities. | Read-only by default; exact preview approval before writes; stops at local edits without auto-committing. |
| `retro` | Harvest recurring friction signals in a single repository and propose Inverse Pyramid hardening diffs. | Read-only harvesting by default; updates `.mirage/state.json` only with `--update-state`; explicit approval before edits. |
| `help` | Explain commands, invocation syntax, and host limits offline. | Strictly read-only, offline, never executes tasks. |

## Client Invocation and Host Limits

| Client | Commands | Manifest | Host Notes |
| --- | --- | --- | --- |
| Codex | `$mirage:mode`, `$mirage:shape`, `$mirage:setup`, `$mirage:retro`, `$mirage:help` | `.codex-plugin/plugin.json` | Native plugin marketplace (`mirage@mirage`). |
| Claude Code | `/mirage:mode`, `/mirage:shape`, `/mirage:setup`, `/mirage:retro`, `/mirage:help` | `.claude-plugin/plugin.json` | Native plugin marketplace (`mirage@mirage`). |
| Cursor | `/mirage:mode`, `/mirage:shape`, `/mirage:setup`, `/mirage:retro`, `/mirage:help` | `.cursor-plugin/plugin.json` | Native plugin install from `Acrazie/mirage`. May also expose `/mode`, `/shape`, `/setup`, `/retro`, `/help` depending on the client loader. |
| Antigravity | `/mirage:mode`, `/mirage:shape`, `/mirage:setup`, `/mirage:retro`, `/mirage:help` | `plugin.json` | Native plugin root (`mirage`). May also expose `/mode`, `/shape`, `/setup`, `/retro`, `/help` depending on the client loader. |

## Core Boundaries

- **Explicit invocation:** Mirage commands only run when explicitly invoked.
- **Read-only by default:** `help` and consultation requests in `mode` never write files; `shape` stays read-only during interviews; `setup` and `retro` stay read-only unless writes are explicitly requested and approved.
- **Single-repository scope:** `setup` and `retro` target one confirmed Git repository per invocation and use the two-block decision-interview format when requesting human choices.
- **Independent checks:** Required design review (`Reviewer`) and verification (`Verifier`) run in fresh sessions distinct from the implementation author.
- **Human authority:** Scope, specification approval, implementation authorization, Ready-for-review transitions, and merges remain strictly human decisions.
- **Forge scope:** Specialized PR tracking targets GitHub.com via read-only `gh` without modifying authentication; local workflows work with any Git host.

---

[← How Mirage works](05-how-mirage-works.md) · [Index](README.md) · [Next: Contributing →](07-contributing.md)
