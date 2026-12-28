# Reference

Mirage exposes three public entries (`mode`, `setup`, `help`). All three require explicit invocation and never auto-activate on casual turns.

![Four native clients loading one single-source plugin tree with zero generator.](diagrams/v2/clients.svg)

## Public Entries

| Entry | Purpose | Boundary |
| --- | --- | --- |
| `mode` | Understand code, design and plan changes, implement approved work, debug, verify, and deliver PRs using internal procedures and references. | Read-only for consultations; spec-gated and human-authorized for changes; no workers or autonomous loops. |
| `setup` | Inspect the active installation, host capabilities, and project verification tools; perform confined maintenance only on explicit request. | Read-only by default; zero mandatory config files; never edits or removes files without approval. |
| `help` | Explain commands, invocation syntax, and host limits offline. | Strictly read-only, offline, never executes tasks. |

## Client Invocation and Host Limits

| Client | Commands | Manifest | Host Notes |
| --- | --- | --- | --- |
| Codex | `$mirage:mode`, `$mirage:setup`, `$mirage:help` | `.codex-plugin/plugin.json` | Native plugin marketplace (`mirage@mirage`). |
| Claude Code | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | `.claude-plugin/plugin.json` | Native plugin marketplace (`mirage@mirage`). |
| Cursor | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | `.cursor-plugin/plugin.json` | Native plugin install from `Acrazie/mirage`. May also expose `/mode`, `/setup`, `/help` depending on the client loader. |
| Antigravity | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | `plugin.json` | Native plugin root (`mirage`). May also expose `/mode`, `/setup`, `/help` depending on the client loader. |

## Core Boundaries

- **Explicit invocation:** Mirage commands only run when explicitly invoked.
- **Read-only by default:** `help` and consultation requests in `mode` never write files; `setup` stays read-only unless maintenance is explicitly requested and approved.
- **Independent checks:** Required design review (`Reviewer`) and verification (`Verifier`) run in fresh sessions distinct from the implementation author.
- **Human authority:** Scope, specification approval, implementation authorization, Ready-for-review transitions, and merges remain strictly human decisions.
- **Forge scope:** Specialized PR tracking targets GitHub.com via read-only `gh` without modifying authentication; local workflows work with any Git host.

---

[← How Mirage works](05-how-mirage-works.md) · [Index](README.md) · [Next: Contributing →](07-contributing.md)
