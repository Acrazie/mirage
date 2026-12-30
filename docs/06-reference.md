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
- **Forge scope and degraded mode:** Specialized PR tracking (`watch-pr.mts`) targets GitHub.com via read-only `gh` without modifying authentication. When `[forge].provider` is `gitlab` or `none` (or inferred as GitLab from remote URLs), `inspect` defaults templates to `.gitlab/merge_request_templates/Default.md`, `retro-signals.mts` reports `ci-failures` unsupported while keeping local sources active, and `delivery` skips `gh`/`glab` mutations in favor of manual MR/pipeline evidence.

## Portable Target-Repo Guardrails (`setup` Lot C)

Mirage bundles zero runtime hooks inside the plugin itself. `setup` Lot C offers four optional, portable guardrails for target repositories only when absent (detected via `mirage-config.mts inspect` `dxGuardrails`) without overriding an existing hooks tool:

1. **Commit-message validation:** `commit-msg` hook or linter checking repository commit conventions.
2. **Verification gate:** `pre-push` or `pre-commit` check running `[verification].check`.
3. **Protected-branch push guard:** `pre-push` check blocking direct pushes to `[git].default_branch`.
4. **State-file staging guard:** `pre-commit` check rejecting accidental staging of `.mirage/state.json`.

## `Reviewer` 3-Channel Read-Only Isolation Reality

| Client | Direct Writes | External Connectors | Hooks / Shell | Status |
| --- | --- | --- | --- | --- |
| Codex | `--sandbox read-only` documented for CLI | Profile-dependent | Profile-dependent | Live LLM `Reviewer` session `Unverified` |
| Claude Code | Tool allowlist / permission mode | Host-configured | Not kernel-enforced unless sandboxed | Live LLM `Reviewer` session `Unverified` |
| Antigravity | Policy-only (`run_command` declared) | Policy-only (lazy MCP declared) | Not kernel-blocked by host | Host does **not** enforce 3-channel isolation; post-hoc `freeze-batch`/`verify-batch` hashes cannot detect transient writes or MCP/network mutations |
| Cursor | `Unverified` | `Unverified` | `Unverified` | `cursor` CLI absent locally |

---

[← How Mirage works](05-how-mirage-works.md) · [Index](README.md) · [Next: Contributing →](07-contributing.md)
