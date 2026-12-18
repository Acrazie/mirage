# Install Mirage

Install Mirage directly from GitHub through your client's plugin catalog, then start a new session.

Keep any existing Pstack installation and settings separate. Before updating or resolving duplicate copies, check [Update and troubleshooting](#update-and-troubleshooting).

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

Use `/setup-mirage` to check the installation or configure per-role model tiers in `<project>/.agents/rules/mirage-models.md`. Without a rule, packaged roles inherit the session model. See [Mirage in Google Antigravity](../harness/mirage/antigravity/docs/harness/antigravity.md) for host limits.

## Cursor

In a Cursor CLI version that supports Git URLs, open plugin search.

1. Paste `https://github.com/Acrazie/mirage` and select **mirage**. If the plugin does not appear, stop rather than installing a different result.
2. Start a new chat and run `/mirage-mode Explain this project without editing files.`
3. Run `/setup-mirage` if you want to pick models, or `/mirage-help` to check commands.

See [Set up mirage](../mirage/docs/guide/01-setup.md) and [The mirage guide](../mirage/docs/guide/README.md) for Cursor setup and usage.

## Update and troubleshooting

Check your active copy before updating or switching sources. Settings do not transfer automatically between copies.

### Update by host

- **Codex:** Refresh or reinstall `mirage@mirage` from `Acrazie/mirage`, then check `codex plugin marketplace list` and `codex plugin list --marketplace mirage`.
- **Claude Code:** Update or reinstall `mirage@mirage` from `Acrazie/mirage` in `/plugin`, close any `--plugin-dir` session, and check `claude plugin list` and `/mirage:help`.
- **Antigravity:** Reinstall with `agy plugin install https://github.com/Acrazie/mirage/tree/main/harness/mirage/antigravity`, then check `agy plugin list --json` and `/setup-mirage`.
- **Cursor:** Refresh or reinstall **mirage** from `https://github.com/Acrazie/mirage` in plugin search, then check `/mirage-help`.

Always start a fresh session after updating to verify the active copy.

### Duplicate copies, ownership, and rollback

1. Check the source, scope, and enabled copies in your plugin manager, including local Cursor imports, Claude Code `--plugin-dir` sessions, and Antigravity workspace copies. Resolve any skill-name collisions before relying on slash commands.
2. Skip installation if `Acrazie/mirage` is already active and up to date. Stop without writing if another repository owns `mirage`.
3. Record your current settings and confirm you can restore the previous package at its original revision before switching.
4. Disable the duplicate or old copy (or close the temporary `--plugin-dir` session) and confirm it is inactive before enabling the target copy, while keeping the previous source for rollback.
5. Verify in a fresh session that only the target copy supplies help and mode. If the switch fails, disable the new copy before reactivating the original.

---

[← Index](README.md) · **Next →** [02. Run your first task](02-first-task.md)
