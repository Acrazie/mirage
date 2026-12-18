# Mirage verification map

Use the [isolated Codex drive](../SKILL.md#drive) after launch and doctor. Each row covers the local CLI entry points for one feature, in dependency order.

| Feature | Stage files (.txt) |
| --- | --- |
| [Discover Mirage](discover.md) | doctor, register, discover |
| [Install and enable](install.md) | install, enabled |
| [Remove and disconnect](remove.md) | remove, disabled, unregister, empty |

Keep the transcript with every result. Record each action ID and command. A missing prerequisite fails that journey. Mark downstream actions unverified and identify the blocker. Track additional entry points separately when extending the map.
