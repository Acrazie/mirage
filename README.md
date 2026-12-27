![Mirage emblem rising above the clouds](docs/mirage-banner.png)

# Mirage

Mirage 2.0.0 is a single-source workflow plugin for Codex, Claude Code, Cursor, and Antigravity. Read-only requests stay read-only; every non-trivial change starts with a hashed specification, passes independent read-only review, waits for human approval and implementation authorization, and is verified independently before delivery.

![Mirage 2.0.0 overview: 3 public entries, 8 internal procedures, 2 independent roles, and 2 zero-dependency ESM tools.](docs/diagrams/v2/overview.svg)

[How Mirage works](docs/05-how-mirage-works.md) · [Reference & v1 map](docs/06-reference.md) · [Migration from v1](docs/07-migration.md)

## Try a read-only request

After installing Mirage, start a new session and run a read-only request that does not edit your project.

```text
$mirage:mode Explain the request path in this project. Do not edit files.
```

Use `/mirage:mode` in Claude Code, Cursor, and Antigravity.

## Choose your environment

| Environment | Install guide | Entry command |
| --- | --- | --- |
| Codex | [Install in Codex](docs/01-install.md#codex) | `$mirage:mode` |
| Claude Code | [Install in Claude Code](docs/01-install.md#claude-code) | `/mirage:mode` |
| Antigravity | [Install in Antigravity](docs/01-install.md#antigravity) | `/mirage:mode` |
| Cursor | [Install in Cursor](docs/01-install.md#cursor) | `/mirage:mode` |

## Documentation

Read the [documentation index](docs/README.md) for the 10-page Mirage 2.0.0 guide covering installation, your first task, workflows, multiple PRs, migration, contributing, and verification.

## License

Released under the [MIT license](LICENSE).
