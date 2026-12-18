# Run your first task

Start with a read-only request so you can observe Mirage without editing any project files.

## Command syntax by client

Each client uses its own prefix for Mirage commands. Start a new session after installation before running these commands.

| Client | Start a task | Get help | Check or configure setup |
| --- | --- | --- | --- |
| Codex | `$mirage:mode` | `$mirage:help` | `$mirage:setup` |
| Claude Code | `/mirage:mode` | `/mirage:help` | `/mirage:setup` |
| Antigravity | `/mirage-mode` | `/mirage-help` | `/setup-mirage` |
| Cursor | `/mirage-mode` | `/mirage-help` | `/setup-mirage` |

## How Mirage handles your request

In Codex, Claude Code, and Antigravity, compare asking how a request travels through your project with asking Mirage to fix a CSV parser crash.

![Mirage answers a read-only question with file references. For a fix, it waits for you to approve the spec and authorize implementation before editing and testing the code.](first-task.svg)

[Cursor follows its own workflow](#how-cursor-differs).

## Run a read-only request

Open a project and send a question that explicitly forbids edits. Replace the command prefix for your client.

```text
$mirage:mode Explain the request path in this project. Do not edit files.
```

Mirage treats a read-only question as an investigation. It inspects the relevant files, explains how the path works, and cites the files it read without modifying your repository.

If you want to verify which skill fits before starting a task, ask the help command instead.

```text
$mirage:help Which skill should I use to review this branch?
```

The help command suggests a prompt and names the matching skill. It does not start the work.

## Run your first code change

Describe the outcome you want and how to verify it. You do not need to name an internal playbook.

```text
$mirage:mode Fix the empty-input crash in the CSV parser. Reproduce it with a local test first, then fix and verify.
```

[Follow the CSV crash through diagnosis, correction and verification](06-how-mirage-works.md#follow-a-bug-fix).

### How Codex, Claude Code, and Antigravity gate changes

In Codex, Claude Code, and Antigravity, every code or file change passes through a design checkpoint before any project edit happens.

1. The agent writes one dated specification for the objective and clarifies open choices with you.
2. You review the specification and grant explicit approval.
3. You grant implementation authorization before the agent edits project files or delegates writers.

For higher-risk changes, the workflow also runs a fresh read-only design review before implementation.

### How Cursor differs

Cursor does not use the design checkpoint from Codex, Claude Code, and Antigravity. Cursor keeps its own workflow, where `/mirage-mode` matches your request to a playbook, opens a todo list, and routes to supporting skills as each step runs. See [The mirage guide](../mirage/docs/guide/README.md) for the Cursor flow.

---

[← Previous](01-install.md) · [Index](README.md) · **Next →** [03. Workflows](03-workflows.md)
