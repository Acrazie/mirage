# Repository instructions

## Source directories

Edit only the source directories:

- `mirage/`: Cursor plugin and shared skills, playbooks, agents, and guide sources.
- `harness/`: Host-specific adapters, overrides, scripts, and templates for Codex, Claude Code, and Antigravity.
- `scripts/`: Package generator, validators, and test runners.
- `docs/`: Repository guides and specifications.
- `.dagger/`: Dagger TypeScript CI module executed by `dagger check`.

Do not edit files under `harness/mirage/` directly. That tree is generated from `mirage/` and `harness/`.

## Specifications

Store versioned specifications under `docs/specs/YYYY/MM/`.

## Commands

Run these commands from the repository root after editing source files:

```sh
bun run generate
bun run check
dagger check
```

Commit regenerated files under `harness/mirage/` together with the source changes that produced them.

See [docs/05-contributing.md](docs/05-contributing.md) for prerequisites, optional Git hooks, and live client verification.
