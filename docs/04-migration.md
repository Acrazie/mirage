# Migrate from Pstack

Mirage builds on Pstack, but it uses its own plugin packages, commands, and configuration files.

## Command mapping

Three entry commands changed names between Pstack and Mirage.

| Pstack command | Codex and Claude Code | Antigravity and Cursor |
| --- | --- | --- |
| `poteto-mode` | `mirage:mode` | `mirage-mode` |
| `poteto-help` | `mirage:help` | `mirage-help` |
| `setup-pstack` | `mirage:setup` | `setup-mirage` |

All other skills keep their names with your client's prefix. For example, run `$mirage:architect` in Codex, `/mirage:architect` in Claude Code, or `/architect` in Antigravity and Cursor.

## No aliases or imported settings

Mirage provides no aliases for Pstack commands. Calling `poteto-mode`, `poteto-help`, or `setup-pstack` will not invoke Mirage.

Mirage does not import, read, or reuse Pstack settings or role configurations. Keep your existing Pstack installation and its configuration files separate from Mirage. Do not overwrite an existing Pstack marketplace or plugin directory when installing Mirage.

## How setup works per client

Run your client's setup command after installing Mirage. Each client handles configuration in its own way.

| Client | Setup command | What setup does |
| --- | --- | --- |
| Codex | `$mirage:setup` | Checks the install and plans opt-in project roles in `.codex/agents/`. Writes only after you confirm the plan. |
| Claude Code | `/mirage:setup` | Checks the install and previews a project rule at `<project>/.claude/rules/mirage-models.md`. Never writes Cursor rules. |
| Antigravity | `/setup-mirage` | Checks the install and previews a project rule at `<project>/.agents/rules/mirage-models.md` with Antigravity model tiers. Never writes Cursor rules. |
| Cursor | `/setup-mirage` | Detects available models and writes `~/.cursor/rules/mirage-models.mdc` for role overrides. |

---

[← Previous](03-workflows.md) · [Index](README.md) · **Next →** [05. Contribute to Mirage](05-contributing.md)
