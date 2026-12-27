# Migration from Mirage v1 to v2

Mirage 2.0.0 preserves your existing `mirage@mirage` marketplace identity, protects third-party homonyms, keeps in-flight branches and PR stacks untouched, and supports both atomic and sequential rollback.

![Safe v1 to v2 migration: trace provenance, protect homonyms, run confined setup cleanup, and verify rollback.](diagrams/v2/migration.svg)

## Pre-Flight Checks

1. **Trace active provenance:** Confirm in a fresh session which provider is actually active — do not rely on a cached version string alone.
2. **Check for duplicate providers:** If two `mirage` providers exist simultaneously, suspend switchover until the duplicate is explicitly resolved.
3. **Protect third-party homonyms:** If a plugin named `mirage` belongs to a third party (or has an unknown owner), Mirage refuses migration, cleanup, and rollback with **zero writes** and zero global cache purges.
4. **Preserve in-flight work:** Active branches, worktrees, unattributed local deltas, historical specs/hashes, and open PR stacks remain untouched. If an active concurrent writer or armed auto-merge is detected, writes are suspended until resolved.

## Client Switchover Steps

- **Codex & Claude Code:** Keep the `mirage@mirage` identifier. Switch atomically when supported, or sequentially by confirming the old provider is inactive before activating v2, then verify provenance in a fresh session with `$mirage:help` or `/mirage:help`.
- **Cursor:** Verify the `Acrazie/mirage` repository source before updating the **mirage** plugin and verify in a fresh session with `/mirage:help`.
- **Antigravity:** Migrate from the legacy `harness/mirage/antigravity` path to the single plugin root (`mirage`) and verify provenance in a fresh session with `/mirage:help`.

## Confined Legacy Cleanup with `setup`

Run `$mirage:setup` (Codex) or `/mirage:setup` (Claude Code, Cursor, Antigravity):

1. **Read-only diagnostic first:** `setup` scans for legacy v1 remnants (`mirage-models.mdc`, `mirage-models.md`, `.codex/agents/mirage-*.toml`) with zero writes and presents an exact preview list.
2. **User customizations preserved:** Personal rules, non-Mirage agent configs, and any formal verification assets you created are never targeted.
3. **Consent-gated confinement:** Removal executes only after explicit approval and refuses if provider/scope drift occurs, if a symlink parent escapes the authorized root, if a target has `nlink > 1` hard links, or if the target file's inode/identity changed after approval (even with identical bytes).

## Atomic and Sequential Rollback

Rollback never depends on local client caches and requires a recoverable prior source:

1. **Confirm target identity:** Abort with zero writes if a third-party homonym is present or if the recovery source is unavailable.
2. **Deactivate v2 first (sequential):** Confirm the Mirage 2.0.0 provider is inactive before restoring the prior Mirage 1.x provider — never run two competing `mirage` providers simultaneously.
3. **Stop on uncertainty:** If deactivation status is uncertain, stop writes immediately without blind reactivation, preserving remaining user settings.
4. **Verify in a fresh session:** Open a new client session and confirm active provenance before resuming or retrying migration.

For the full 23-scenario migration matrix (`MIG-01` through `MIG-23`), see [tests/scenarios.md](../tests/scenarios.md).

---

[← Reference](06-reference.md) · [Index](README.md) · [Next: Contributing →](08-contributing.md)
