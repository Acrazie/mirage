# Mirage

Mirage gives coding agents a workflow for planning changes, delegating work and checking results. In Codex, Claude Code and Antigravity, a change starts with a written specification. The agent waits for approval and permission to implement. Cursor keeps its own workflow.

## Try it

Run the installation commands from the root of this checkout. Use a fresh session after installation. Keep your existing Pstack installation and settings separate. Do not replace an existing marketplace or plugin directory.

### Codex

```sh
codex plugin marketplace add .
codex plugin add mirage@mirage-local
```

Try `$mirage:mode Explain the request path in this project. Do not edit files.` Use `$mirage:help` for the [available workflows](harness/mirage/codex/docs/harness/codex.md). Optional project roles require a separate confirmation in `$mirage:setup`.

### Claude Code

```sh
claude --plugin-dir ./harness/mirage/claude-code
```

Start with `/mirage:mode`. Use `/mirage:help` for usage and `/mirage:setup` to preview project rules. See the [Claude Code guide](harness/mirage/claude-code/docs/harness/claude-code.md) for a persistent install.

### Antigravity

```sh
agy plugin validate --strict "$PWD/harness/mirage/antigravity"
agy plugin install "$PWD/harness/mirage/antigravity"
```

Start with `/mirage-mode` or `/mirage-help`. The [Antigravity setup check](harness/mirage/antigravity/docs/harness/antigravity.md) uses `/setup-mirage`. It inherits the session model and writes no settings.

### Cursor

Copy [mirage/](mirage/) including its hidden files to a new `~/.cursor/plugins/local/mirage/` directory, then reload Cursor. Local imports must be allowed. Check **Customize** and run `/mirage-mode`, `/mirage-help` or `/setup-mirage`. See the [Cursor guide](mirage/docs/guide/README.md).

## Moving from Pstack

| Previous skill | Codex and Claude Code | Cursor and Antigravity |
| --- | --- | --- |
| `poteto-mode` | `mirage:mode` | `mirage-mode` |
| `poteto-help` | `mirage:help` | `mirage-help` |
| `setup-pstack` | `mirage:setup` | `setup-mirage` |

Other skills keep their names. Use the prefix for your client. For example, use `$mirage:architect` in Codex or `/mirage:architect` in Claude Code. Mirage does not import old role settings or provide aliases for the old commands.

## Development

Edit the Cursor sources in [mirage/](mirage/) and host overrides in [harness/](harness/). Do not edit [generated packages](harness/mirage/) directly. Use Node.js 22.18 or newer and Python 3.11 or newer.

```sh
npm install --no-save ajv@8 ajv-formats@3 fast-check@4.5.3
node scripts/generate-mirage-harness-trees.mjs
bash scripts/check.sh
```

Commit regenerated files with their sources. The [client scenarios](harness/mirage-design-testing.md) cover behavior that static checks cannot prove.

## Origin and license

Acrazie maintains Mirage independently. It builds on [Pstack by Lauren Tan and contributors](https://github.com/Acrazie/plugins/tree/2d2d527165d01ab8c727312dd3a73df8d7f09622/pstack). Historical statechart fixtures preserve their original paths. Mirage is not an official Cursor product.

[MIT license](LICENSE)
