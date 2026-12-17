# Install Mirage

Install Mirage directly from GitHub through your client's plugin catalog, then start a new session.

Keep any existing Pstack installation and settings separate. If you already installed Mirage from a local checkout (`mirage-local`), check [Existing installations](#existing-installations) before switching.

## Codex

Run these commands in your terminal to add the GitHub marketplace and install Mirage.

```sh
codex plugin marketplace add Acrazie/mirage
codex plugin add mirage@mirage
```

Start a new Codex session and verify the install with a read-only CLI check.

```sh
codex -a never exec --sandbox read-only '$mirage:mode Describe the smallest way to compare two names in memory. Answer only; do not write files, delegate, or make external changes.'
```

Optional project-local roles in `.codex/agents/` require a separate confirmation through `$mirage:setup`. See [Mirage in Codex](../harness/mirage/codex/docs/harness/codex.md) for role templates and limits.

## Claude Code

Run these commands inside Claude Code, one line at a time.

```text
/plugin marketplace add Acrazie/mirage
/plugin install mirage@mirage
```

Start a new session and run `/mirage:help` to confirm the plugin loads. Run `/mirage:setup` to preview project rules.

For a session-only test from a local checkout without marketplace installation, run `claude --plugin-dir ./harness/mirage/claude-code` from the checkout root. See [Mirage in Claude Code](../harness/mirage/claude-code/docs/harness/claude-code.md) for model rules and tool mapping.

## Antigravity

Check for an existing workspace or user copy first, and do not enable two copies. Install the Antigravity package from GitHub.

```sh
agy plugin install https://github.com/Acrazie/mirage/tree/main/harness/mirage/antigravity
```

Start a new chat or run a read-only CLI check after sign-in.

```sh
agy --sandbox --mode plan -p '/mirage-mode Explain how to count unique strings in a list. Allow the reads needed by the skill; no shell, edits, delegation, or external actions.'
```

Use `/setup-mirage` to check the installation. Antigravity inherits the session model and writes no settings. See [Mirage in Google Antigravity](../harness/mirage/antigravity/docs/harness/antigravity.md) for host limits.

## Cursor

In a Cursor CLI version that supports Git URLs, open plugin search.

1. Paste `https://github.com/Acrazie/mirage` and select **mirage**. If the plugin does not appear, stop rather than installing a different result.
2. Start a new chat and run `/mirage-mode Explain this project without editing files.`
3. Run `/setup-mirage` if you want to pick models, or `/mirage-help` to check commands.

See [Set up mirage](../mirage/docs/guide/01-setup.md) and [The mirage guide](../mirage/docs/guide/README.md) for Cursor setup and usage.

## Existing installations

The marketplace name changed from `mirage-local` to `mirage`. The plugin name and task commands did not change, and settings do not transfer automatically.

1. Check the source, scope, and enabled copies in your plugin manager, including local Cursor imports, Claude Code `--plugin-dir` sessions, and Antigravity workspace copies. Skip installation if `Acrazie/mirage` is already active, and stop if another repository owns `mirage`.
2. Record your current settings and confirm you can restore the old package at its original revision before switching.
3. Disable the old copy or close the temporary session, confirm it is inactive, then install the new copy while keeping the old source for rollback.
4. Verify in a fresh session that only the new copy supplies help and mode. If the switch fails, disable the new copy before reactivating the original.

---

[← Index](README.md) · **Next →** [02. Run your first task](02-first-task.md)
