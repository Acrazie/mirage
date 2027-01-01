![Mirage — twin arches reflected across the horizon](docs/mirage-banner.png)

# Mirage

Mirage is a single-source workflow plugin for Codex, Claude Code, Cursor, and Antigravity. Read-only requests stay read-only; every non-trivial change starts with a hashed specification, passes independent read-only review, waits for human approval and implementation authorization, and is verified independently before delivery.

![Mirage overview: 5 public entries, 8 internal procedures, 2 independent roles, and 4 zero-dependency Native TypeScript tools.](docs/diagrams/v2/overview.svg)

[How Mirage works](docs/05-how-mirage-works.md) · [Reference](docs/06-reference.md)

## Try a read-only request

After installing Mirage, start a new session and run a read-only request that does not edit your project.

```text
$mirage:mode Explain the request path in this project. Do not edit files.
```

Use `/mirage:mode` in Claude Code, Cursor, and Antigravity.

## Choose your environment

[**Update Mirage**](docs/01-install.md#update-mirage)

| Environment | Install guide | Entry command |
| --- | --- | --- |
| Codex | [Install in Codex](docs/01-install.md#codex) | `$mirage:mode` |
| Claude Code | [Install in Claude Code](docs/01-install.md#claude-code) | `/mirage:mode` |
| Antigravity | [Install in Antigravity](docs/01-install.md#antigravity) | `/mirage:mode` |
| Cursor | [Install in Cursor](docs/01-install.md#cursor) | `/mirage:mode` |

## Documentation

Read the [documentation index](docs/README.md) for the 9-page Mirage guide covering installation, your first task, workflows, multiple PRs, architecture, reference, contributing, and verification.

## License

Released under the [MIT license](LICENSE).
