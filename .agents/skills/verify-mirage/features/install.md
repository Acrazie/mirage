# Install Mirage

Enable the local plugin and make its skills available to new sessions.

## Sub-features

- `install` installs the catalog entry.
- `enabled` confirms the selected version and files.

## How to get to it (user POV)

Select the discovered plugin by its qualified name in the Codex terminal.

## Driving it with Codex CLI

Preconditions: Discovery shows the local source as uninstalled in this run.

- **Install.** Run `codex plugin add mirage@mirage`. Require a successful installation under this run's CODEX_HOME.
- **Inspect.** Run `codex plugin list --marketplace mirage`. Expect `installed, enabled` and the generated manifest version. Require all four cache comparisons in the drive to succeed, covering the manifest, mode, help and adapter guide.

## Gotchas

A missing cache file fails installation verification even if the listing looks correct. Invoking a skill in a new authenticated session is a separate test.
