# Contribute to Mirage

Edit the source directories, regenerate the client packages, and run the repository checks before committing.

## Source layout

Do not edit generated files under `harness/mirage/` directly. The generator overwrites them from the source trees.

| Path | Role | Edit directly |
| --- | --- | --- |
| `mirage/` | Cursor plugin and shared skills, playbooks, and guide sources. | Yes |
| `harness/` | Host-specific adapters, scripts, and templates for Codex, Claude Code, and Antigravity. | Yes |
| `harness/mirage/` | Generated packages for Codex, Claude Code, and Antigravity. | No |
| `scripts/` | Package generator, plugin validator, doc checker, and test runners. | Yes |

## Prerequisites

Install these runtimes before generating packages or running checks.

- Node.js 22.18 or newer
- Python 3.11 or newer

## Generate packages and run checks

Run these commands from the repository root after editing sources under `mirage/` or `harness/`.

```sh
npm install --no-save ajv@8 ajv-formats@3 fast-check@4.5.3
node scripts/generate-mirage-harness-trees.mjs
bash scripts/check.sh
```

`bash scripts/check.sh` validates the plugin manifests, checks links and skill tables in `mirage/`, confirms the generated trees match their sources, and runs the Node.js and Python test suites.

Commit the regenerated files under `harness/mirage/` together with the source changes that produced them.

## Live client verification

Static checks cannot prove how each client loads adapters, enforces the design checkpoint, or handles delegation. Follow the [live client testing scenarios](../harness/mirage-design-testing.md) in a disposable test project when you change workflow rules or host adapters.

---

[← Previous](04-migration.md) · [Index](README.md)
