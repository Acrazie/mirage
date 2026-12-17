---
name: setup-mirage
description: Check that mirage is installed and explain its model selection in Google Antigravity. This check is read-only. Invoke explicitly with /setup-mirage.
disable-model-invocation: true
---

In Antigravity, read [the Antigravity adapter](../../docs/harness/antigravity.md) once per session before following this skill.

# Check mirage in Antigravity

1. Report that this skill loaded. If the CLI is available, use `agy plugin list --json` to check whether `mirage` is installed and enabled. A workspace-local plugin can load in the app without appearing in the CLI's profile list. Do not infer agent availability from installation alone.
2. Explain that this plugin uses the session model and that packaged roles inherit it. Report only controls or model tiers the active surface exposes. There is no mirage role rule to write.
3. Give `/mirage-mode <task>` as the next step. For install and compatibility details, use the [Antigravity adapter](../../docs/harness/antigravity.md). Do not modify the workspace, account, profile, or plugin settings during setup.
