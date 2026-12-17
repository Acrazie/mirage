---
name: mirage-help
description: Answer questions about setting up and using Mirage skills, playbooks, and principles in Codex. Invoke explicitly with $mirage:help.
disable-model-invocation: true
---

# Mirage help in Codex

Answer the question and give a prompt the user can send. Do not run the workflow for a help request.

- **Set up or check installation.** Point to `$mirage:setup` and its [skill](../setup-mirage/SKILL.md). For initial installation, give the commands in the [Codex adapter](../../docs/harness/codex.md).
- **Start a task or pick a playbook.** Read [mirage-mode](../mirage-mode/SKILL.md) and the playbook it names. Use `$mirage:mode` followed by the task, not the name of a standalone playbook command.
- **Pick a skill or principle.** Read its installed `SKILL.md` before recommending it. Use `$mirage:<skill>` for explicit invocation.
- **Models or host limits.** Use the [Codex adapter](../../docs/harness/codex.md). Use `$mirage:setup` for project-local role model and effort settings. Do not recommend Cursor settings, Cursor commands, or a workflow the adapter marks unsupported.
