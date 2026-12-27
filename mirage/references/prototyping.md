# Disposable prototyping

## When to use

Load this reference during [Design](../procedures/design.md) when an empirical question or design fork is faster and safer to settle with a small disposable probe than by speculation.

## Rules

- Keep every pre-authorization probe strictly outside the repository and project tree (for example in an isolated temporary directory). Never modify tracked project files before specification approval and implementation authorization.
- State the exact hypothesis each probe tests and what result falsifies it before running the probe.
- Keep probes minimal, self-contained, and easy to discard. Clean up temporary probe directories when finished unless the user asks to retain them.
- Record observed commands, environments, and outcomes as design evidence, separating observed facts from remaining assumptions.

## Boundaries

- A result on a disposable prototype never proves the final published product behavior.
- Never promote prototype code directly into product files without full specification approval, implementation authorization, and independent verification.
