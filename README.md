# Mirage

Mirage gives coding agents a workflow for planning changes, delegating work and checking results. In Codex, Claude Code and Antigravity, a change starts with a written specification. The agent waits for approval and permission to implement. Cursor keeps its own workflow.

## Install

Choose your client. If you already have Mirage or a marketplace named `mirage`, [check the existing installation](#existing-installations) first.

### Codex

Run in your terminal:

```sh
codex plugin marketplace add Acrazie/mirage
codex plugin add mirage@mirage
```

In a new chat, try `$mirage:mode Explain this project without editing files.` [Codex guide](harness/mirage/codex/docs/harness/codex.md)

### Claude Code

Run inside Claude Code, one line at a time:

```text
/plugin marketplace add Acrazie/mirage
/plugin install mirage@mirage
```

In a new session, try `/mirage:mode Explain this project without editing files.` [Claude Code guide](harness/mirage/claude-code/docs/harness/claude-code.md)

### Antigravity

```sh
agy plugin install https://github.com/Acrazie/mirage/tree/main/harness/mirage/antigravity
```

In a new chat, try `/mirage-mode Explain this project without editing files.` [Antigravity guide](harness/mirage/antigravity/docs/harness/antigravity.md)

### Cursor

In a Cursor CLI version that supports Git URLs, open plugin search. Paste `https://github.com/Acrazie/mirage` and select **mirage**. If the plugin does not appear, stop rather than installing a different result.

In a new chat, try `/mirage-mode Explain this project without editing files.` [Cursor guide](mirage/docs/guide/01-setup.md)

### Existing installations

The marketplace changed from `mirage-local` to `mirage`. The plugin name and task commands did not change. You can keep your working installation. Settings and permissions do not transfer automatically.

1. Check the source, scope and enabled copies in your plugin manager. Include local Cursor imports, Claude Code sessions using `--plugin-dir` and Antigravity workspace copies. If the intended plugin is already active from `Acrazie/mirage`, skip installation. Stop if the source is unclear or a different repository owns `mirage`.
2. Before switching, record the old settings and confirm you can restore the old package at its original revision. A checkout updated in place may no longer provide `mirage-local`. If you cannot restore it, stop.
3. Disable the old copy with your client's plugin controls or close the temporary session. Confirm it is inactive before installing the new one. Keep the old source. In a fresh session, check that only the new copy supplies help and mode.
4. If the switch fails, disable the new copy if active. Confirm it is inactive before reactivating the original. Verify the original in a new session. If any recovery step fails or the active copy is unclear, stop. Record what remains enabled or unknown. Do not remove either source.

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
