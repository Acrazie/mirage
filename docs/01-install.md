# Install Mirage

Mirage installs directly from one plugin tree with native manifests for Codex, Claude Code, Cursor, and Antigravity. No project configuration file is required.

![Four native clients loading one single-source plugin tree with zero generator.](diagrams/v2/clients.svg)

## Update Mirage

Check that your installed plugin comes from `Acrazie/mirage` before updating. Choose your client or update multiple CLI installations from a local checkout.

- [Codex](#update-in-codex)
- [Claude Code](#update-in-claude-code)
- [Cursor](#update-in-cursor)
- [Antigravity](#update-in-antigravity)
- [Update all installed CLIs at once](#update-all-installed-clis-at-once)

### Update in Codex

Third-party Git marketplaces do not auto-update. Run:

```sh
codex plugin marketplace upgrade mirage && codex plugin add mirage@mirage
```

Open a new Codex session and verify with a read-only query:

```text
$mirage:help
```

### Update in Claude Code

To keep Mirage updated automatically (documented by Claude Code CLI `--help` and vendor docs):

1. Open `/plugin` -> **Marketplaces** -> `mirage` and enable **Auto-update** once.
2. Updates apply on the next session or after running `/reload-plugins`.

To update manually from your shell (pass `--scope user`, `project`, or `local` if needed):

```sh
claude plugin marketplace update mirage && claude plugin update mirage@mirage
```

Start a new session and verify:

```text
/mirage:help
```

### Update in Cursor

Documented update behavior (unverified locally): personal direct GitHub URL installs may remain pinned to the initial commit and require re-importing or refreshing from the repository. Automatic updates require Cursor Team Marketplace auto-refresh or an official Cursor Marketplace listing.

Start a new session and verify:

```text
/mirage:help
```

### Update in Antigravity

Run the install command again to replace the existing installation without creating a duplicate:

```sh
agy plugin install https://github.com/Acrazie/mirage/tree/main/mirage
```

Automatic updates apply only if Mirage is published to the official Antigravity Marketplace. Start a new session and run `/mirage:help` to verify.

### Update all installed CLIs at once

From a local checkout of this repository, update all already-installed `mirage` CLI providers (`agy`, `codex`, `claude`) in one command:

```sh
bun run update:clients
```

You can also invoke `node scripts/update-mirage.ts` directly. Supported flags:

- `--dry-run`: inspect ownership, duplicates, and planned commands with zero changes.
- `--client <antigravity|codex|claude>`: target one or more clients (repeatable or comma-separated).
- `--ref <git-ref>`: pin the Git ref used for Antigravity (`tree/<ref>/mirage`, default `main`).
- `--json`: emit a machine-readable JSON report.

The helper updates only already-installed Mirage providers, refuses foreign homonyms and duplicates, never runs inside the plugin itself, and reminds you to start a fresh session afterward.

## Before You Install

- Check whether a `mirage` plugin or marketplace already exists in your client.
- Always install or update from `Acrazie/mirage`. Never overwrite or deactivate a third-party plugin with the same name.
- Start a fresh session after installing or updating to confirm the active plugin.

## Codex

Add the `Acrazie/mirage` marketplace and install `mirage@mirage`:

```sh
codex plugin marketplace add https://github.com/Acrazie/mirage.git
codex plugin add mirage@mirage
```

You can also run `/plugins add Acrazie/mirage` and `/plugins install mirage@mirage` inside Codex.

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

Install Mirage directly from GitHub with one command (tested locally in an isolated `HOME`):

```sh
agy plugin install https://github.com/Acrazie/mirage/tree/main/mirage
```

Start a new session and verify:

```text
/mirage:help
```

## Troubleshooting

- **Duplicate providers:** If two `mirage` entries appear, resolve the duplicate before continuing.
- **Diagnostics and repository setup:** Run `$mirage:setup` (Codex) or `/mirage:setup` (Claude Code, Cursor, Antigravity) to inspect the active installation, host capabilities, and repository setup in read-only mode, and apply approved single-repository setup lots locally.
- **Shaping complex designs:** Run `$mirage:shape` (Codex) or `/mirage:shape` (Claude Code, Cursor, Antigravity) for large or high-stakes designs requiring deep human alignment before implementation.

---

[← Index](README.md) · [Next: Your first task →](02-first-task.md)
