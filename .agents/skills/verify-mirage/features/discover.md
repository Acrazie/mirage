# Discover Mirage

Register a checkout so Mirage appears in the Codex plugin catalog.

## Sub-features

- `register` connects the local marketplace.
- `discover` finds the available package before installation.

## How to get to it (user POV)

From the checkout root, use Codex plugin marketplace add, then list plugins scoped to Mirage.

## Driving it with Codex CLI

Preconditions: Launch succeeded and the isolated doctor found no marketplaces.

- **Register.** Run `codex plugin marketplace add "$PWD"`. Expect the marketplace name mirage and this checkout as its root.
- **Discover.** Run `codex plugin list --marketplace mirage`. Require this root's `.agents/plugins/marketplace.json` and a `mirage@mirage` row marked `not installed` from `harness/mirage/codex`.

## Gotchas

A GitHub source can resolve another revision. A preinstalled row invalidates the empty-profile journey.
