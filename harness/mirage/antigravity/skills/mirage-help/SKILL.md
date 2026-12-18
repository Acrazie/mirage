---
name: mirage-help
description: Help users install and use mirage skills and playbooks in Google Antigravity. Invoke explicitly with /mirage-help.
disable-model-invocation: true
---

In Antigravity, read [the Antigravity adapter](../../docs/harness/antigravity.md) once per session before following this skill.

# Mirage help in Antigravity

Answer the question and provide a prompt the user can send. Do not run the workflow for a help request.

- **Install or configure mirage.** Use the [Antigravity adapter](../../docs/harness/antigravity.md) for installation and [`/setup-mirage`](../setup-mirage/SKILL.md) to check installation or configure model tiers for this project.
- **Start a task.** Read [mirage-mode](../mirage-mode/SKILL.md) and its matching playbook. Give `/mirage-mode` followed by the task, not a standalone playbook command.
- **Pick a skill or principle.** Read its installed `SKILL.md` before recommending `/<skill-name>`.
- **Models and limits.** Use the adapter. Do not suggest Cursor-specific settings, tools, or installation paths.
