# Visual verification

## When to use

Load this reference during [Verification](../procedures/verification.md) when changes affect rendered user interfaces, layout, styling, diagrams, or visual parity.

## Rules

- Inspect the real rendered interface in a live browser or viewer rather than inferring visual correctness from source files, CSS rules, or build logs.
- Check key layout states: primary viewport, narrow or mobile viewport, empty and populated data states, interactive focus or hover states, and error states when relevant.
- Record concrete before-and-after observations, exact viewports tested, and any visual regressions or alignment defects found.
- Explicitly declare any viewports, themes, or clients that could not be rendered or inspected.

## Boundaries

- Never mark a visual criterion as passed based solely on unit tests or compilation.
- Keep verification strictly within authorized scope and avoid modifying application state outside disposable test environments.
