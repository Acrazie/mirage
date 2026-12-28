# Project verification harnesses

## When to use

Load this reference during [Verification](../procedures/verification.md) when discovering or executing project-local tests, linters, typecheckers, containerized checks, or project verification skills. [Setup](../skills/setup/SKILL.md) may also consult this contract read-only when inspecting project tooling.

## Rules

- Discover the repository's real verification entry points from its instructions, `.mirage/config.toml` (`[verification]` commands and `skills` entries when present), and build manifests (such as test suites, typecheckers, linters, containerized CI checks, and project-local verification skills).
- [Setup](../skills/setup/SKILL.md) may propose creating or updating project `verify-*` skills on explicit human approval when verification goes beyond a simple test or lint command, or when an existing skill has drifted.
- Run verification against the real candidate artifact and exact revision under test, not against a proxy or stale build.
- Record exact commands, exit codes, runtime versions, pass/fail/skip counts, and any environment constraints. Reject silently skipped tests or unverified compilation-only claims.
- Respect project isolation rules: run disposable checks in isolated temporary directories without leaving untracked artifacts in the repository checkout.

## Boundaries

- Preserve all user-owned formal verification assets and project-local verification skills untouched unless explicitly asked and authorized to edit them.
- Running project checks as the author never substitutes for independent proof by a separate [Verifier](../roles/verifier.md).
