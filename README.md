![Mirage emblem rising above the clouds](docs/mirage-banner.png)

# Mirage

Mirage gives coding agents a workflow to plan changes, delegate work, and verify results. In Codex, Claude Code, and Antigravity, every change starts with a written specification and waits for human approval and implementation authorization. Cursor keeps its own workflow.

![Mode checks intent and permissions, selects a playbook and verifies the result. A question can end with an explanation.](docs/diagrams/overview.svg)

[How Mirage works](docs/06-how-mirage-works.md) · [Visual reference](docs/07-reference.md)

## Try a read-only request

After installing Mirage, start a new session and run a read-only request that does not edit your project.

```text
$mirage:mode Explain the request path in this project. Do not edit files.
```

Use `/mirage:mode` in Claude Code, or `/mirage-mode` in Antigravity and Cursor.

## Choose your environment

| Environment | Install guide | Entry command |
| --- | --- | --- |
| Codex | [Install in Codex](docs/01-install.md#codex) | `$mirage:mode` |
| Claude Code | [Install in Claude Code](docs/01-install.md#claude-code) | `/mirage:mode` |
| Antigravity | [Install in Antigravity](docs/01-install.md#antigravity) | `/mirage-mode` |
| Cursor | [Install in Cursor](docs/01-install.md#cursor) | `/mirage-mode` |

## Documentation

Read the [documentation index](docs/README.md) for task guides covering installation, your first task, workflows, and contributing. Moving from Pstack? Read the [migration guide](docs/04-migration.md).

## Origin and license

Acrazie maintains Mirage independently. It builds on [Pstack by Lauren Tan and contributors](https://github.com/Acrazie/plugins/tree/2d2d527165d01ab8c727312dd3a73df8d7f09622/pstack) at revision `2d2d527165d01ab8c727312dd3a73df8d7f09622`. Mirage is not an official Cursor product.

Released under the [MIT license](LICENSE).
