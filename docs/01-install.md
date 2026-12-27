# Install Mirage

Mirage 2.0.0 installs directly from one plugin tree with native manifests for Codex, Claude Code, Cursor, and Antigravity. No project configuration file is required.

![Four native clients loading one single-source plugin tree with zero generator.](diagrams/v2/clients.svg)

## Before You Install

- Check whether a `mirage` plugin or marketplace already exists in your client.
- If a third-party plugin named `mirage` is installed, stop and read [Migration from v1](07-migration.md) before making changes. Never overwrite or deactivate a third-party homonym.
- Start a fresh session after installation to confirm the active plugin provenance, not just a cached version string.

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

In Mirage 2.0.0, Antigravity loads directly from the single plugin root (`mirage`) instead of the legacy `harness/mirage/antigravity` path. Add `Acrazie/mirage` in Antigravity Plugins Manager and enable **mirage**.

Start a new session and verify:

```text
/mirage:help
```

## Update and troubleshooting

- **Verify active provenance:** Always confirm in a fresh session that the active provider originates from `Acrazie/mirage` rather than an inactive cache copy.
- **Duplicate providers:** If two `mirage` entries appear, suspend migration or cleanup until the duplicate is explicitly resolved.
- **Legacy v1 settings:** Run `$mirage:setup` (Codex) or `/mirage:setup` (Claude Code, Cursor, Antigravity) to inspect legacy v1 remnants in read-only mode before authorizing any removal.
- **Rollback:** See [Migration from v1](07-migration.md) for atomic and sequential rollback procedures without relying on local caches.

---

[← Index](README.md) · [Next: Your first task →](02-first-task.md)
