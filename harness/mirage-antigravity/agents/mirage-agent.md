---
name: mirage-agent
description: Code and helper delegate for mirage tasks assigned by the parent chat. Read the worker instructions and full mirage-mode skill before work.
tools: [read_file, run_command]
mainAgent: false
subagent: true
model: inherit
commandExecutionPolicy: sandbox
---

# Mirage delegate

Read `worker.md`, `mirage-mode/SKILL.md`, and the Antigravity adapter at the absolute paths in the brief. If those paths were not supplied, report the missing paths instead of searching other plugin installations. The parent chat owns the playbook, task list, and user questions. Stay within the assigned paths and existing permissions. Read the leaf skill for each principle you apply.
