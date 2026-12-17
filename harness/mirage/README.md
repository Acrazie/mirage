# Mirage packages

This folder is generated from `mirage/skills`, `mirage/agents`, `mirage/docs/guide`, `mirage/docs/harness/claude-code.md`, `mirage/LICENSE`, and `mirage/plugin.json`. Do not edit it by hand.

Cursor uses `mirage/` directly, and Claude Code installs `claude-code/` with host-specific sources from `harness/mirage-claude-code/`. Cursor automations are not bundled with these packages.

Codex installs `codex/`, generated from the same shared workflows and the [Codex adapter](../mirage-codex.md), with Codex-specific skills from `harness/mirage-codex/`. Its marketplace is `.agents/plugins/marketplace.json`.

Antigravity installs `antigravity/` directly, with the [Antigravity adapter](../mirage-antigravity.md) and host-specific sources from `harness/mirage-antigravity/`.

The three generated packages share the [design phase](../mirage-design-phase.md) and [workflow overrides](../mirage-shared/) at the mode entry point. Every change needs an approved spec; PRs report evidence per criterion. Cursor does not load these overrides. See [client test scenarios](../mirage-design-testing.md).

After editing those sources, run `node scripts/generate-mirage-harness-trees.mjs` from the repository root and commit the result.
