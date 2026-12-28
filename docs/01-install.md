# Install Mirage

Mirage installs directly from one plugin tree with native manifests for Codex, Claude Code, Cursor, and Antigravity. No project configuration file is required.

![Four native clients loading one single-source plugin tree with zero generator.](diagrams/v2/clients.svg)

## Before You Install

- Check whether a `mirage` plugin or marketplace already exists in your client.
- Always install or update from `Acrazie/mirage`. Never overwrite or deactivate a third-party plugin with the same name.
- Start a fresh session after installing or updating to confirm the active plugin.

## Codex

Add the `Acrazie/mirage` marketplace and install `mirage@mirage`:

```text
/plugins add Acrazie/mirage
/plugins install mirage@mirage
```

Open a new Codex session and verify with a read-only query:

```text
$mirage:help
```

## Claude Code

Add the marketplace and install `mirage@mirage` inside Claude Code:

```text
/plugin marketplace add Acrazie/mirage
/plugin install mirage@mirage
```

Start a new session and verify:

```text
/mirage:help
```

## Cursor

Open Cursor plugin search, enter `https://github.com/Acrazie/mirage`, and install **mirage** from the verified `Acrazie/mirage` repository. If the plugin does not appear, stop instead of selecting an unrelated result.

Start a new session and verify:

```text
/mirage:help
```

## Antigravity

Add `Acrazie/mirage` in Antigravity Plugins Manager and enable **mirage**.

Start a new session and verify:

```text
/mirage:help
```

## Update and troubleshooting

- **Update:** Update the `mirage` plugin from `Acrazie/mirage` in your client, then start a fresh session to confirm the active plugin.
- **Duplicate providers:** If two `mirage` entries appear, resolve the duplicate before continuing.
- **Diagnostics and repository setup:** Run `$mirage:setup` (Codex) or `/mirage:setup` (Claude Code, Cursor, Antigravity) to inspect the active installation, host capabilities, and repository setup in read-only mode, and apply approved single-repository setup lots locally.
- **Shaping complex designs:** Run `$mirage:shape` (Codex) or `/mirage:shape` (Claude Code, Cursor, Antigravity) for large or high-stakes designs requiring deep human alignment before implementation.

---

[← Index](README.md) · [Next: Your first task →](02-first-task.md)
