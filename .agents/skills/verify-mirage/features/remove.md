# Remove Mirage

Uninstall the plugin while keeping the catalog available, then disconnect the catalog.

## Sub-features

- `remove` clears the installed version.
- `disabled` checks continued availability.
- `unregister` disconnects the local source.
- `empty` confirms the starting catalog state.

## How to get to it (user POV)

Use plugin remove for the qualified plugin name and marketplace remove for the catalog name.

## Driving it with Codex CLI

Preconditions: The isolated profile contains the verified enabled installation.

- **Remove.** Run `codex plugin remove mirage@mirage`. Require zero exit and absence of the previously verified cache directory.
- **Rediscover.** Run `codex plugin list --marketplace mirage`. Expect `mirage@mirage` marked `not installed`.
- **Disconnect.** Run `codex plugin marketplace remove mirage`. Expect successful removal.
- **Confirm.** Run `codex plugin marketplace list`. Expect `No plugin marketplaces in scope.`

## Gotchas

Keep the same temporary profile through the final listing. Deleting the profile early destroys the evidence of what the uninstall command did.
