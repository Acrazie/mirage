# Configure Mirage

Run the setup command for your client after installing Mirage. Each client stores its settings separately.

| Client | Setup command | What setup does |
| --- | --- | --- |
| Codex | `$mirage:setup` | Checks the install and plans opt-in project roles in `.codex/agents/`. Writes only after you confirm the plan. |
| Claude Code | `/mirage:setup` | Checks the install and previews a project rule at `<project>/.claude/rules/mirage-models.md`. |
| Antigravity | `/setup-mirage` | Checks the install and previews a project rule at `<project>/.agents/rules/mirage-models.md` with Antigravity model tiers. |
| Cursor | `/setup-mirage` | Detects available models and writes `~/.cursor/rules/mirage-models.mdc` for role overrides. |

---

[← Previous](03-workflows.md) · [Index](README.md) · **Next →** [05. Contribute to Mirage](05-contributing.md)
