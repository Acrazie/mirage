---
name: mirage-help
description: Help users install and use mirage skills and playbooks in Claude Code. Invoke with /mirage:help.
disable-model-invocation: true
---

# Mirage help in Claude Code

Answer the question and give a prompt the user can send. Do not start a workflow for a help request.

- **Install or configure mirage.** Use the installation commands in the [Claude Code adapter](../../docs/harness/claude-code.md). Point to [`/mirage:setup`](../setup-mirage/SKILL.md) to check installation or configure model choices for this project.
- **Start a task.** Read [mirage-mode](../mirage-mode/SKILL.md) and its matching playbook. Give `/mirage:mode` followed by the goal and a check that can pass or fail. Playbooks are not standalone commands.
- **Pick a skill or principle.** Read its installed `SKILL.md` before recommending it. Give the user `/mirage:<skill>`.
- **Models and tool limits.** Use the [Claude Code adapter](../../docs/harness/claude-code.md). Do not recommend Cursor's settings, custom modes, or model slugs as Claude Code capabilities.
