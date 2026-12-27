# Mirage 2.0.0 — Package logo

## Problem

Plugin lists in Antigravity, Codex, Cursor and Claude Code show a placeholder for Mirage: a letter tile or a generic plug. The package declares no logo. The earlier logo specification `2026-12-17-logo-plugins.md` targets the removed `harness/` trees and stays untouched as history.

## Decision

Ship one 128 px PNG export of `docs/mirage.svg` inside the single package at `mirage/assets/logo.png`. Reference it from each native manifest. No install-time renderer, no network access, no link to the parent repository.

| Host | Manifest | Field |
| --- | --- | --- |
| Antigravity | `mirage/plugin.json` | `logo`: `./assets/logo.png` (already allowed by `schemas/plugin.schema.json`) |
| Cursor | `mirage/.cursor-plugin/plugin.json` | `logo`: `./assets/logo.png` |
| Codex | `mirage/.codex-plugin/plugin.json` | `interface.logo` and `interface.composerIcon`: `./assets/logo.png` |
| Claude Code | `mirage/.claude-plugin/plugin.json` | `icon`: `./assets/logo.png`, read by the Anthropic directory only |

Version, commands, skills, permissions and marketplace catalogs stay unchanged. `scripts/validate-plugins.mjs` gains the checks in AC-03. The logo is an asset, not a functional file: the functional count stays 24. The package file inventory in `AGENTS.md`, docs and tests adds `assets/logo.png`, and the total asserted by the tests moves from 30 to 31.

## Acceptance criteria

- **AC-01.** `mirage/assets/logo.png` is a 128 × 128 PNG with transparent corners, a black tile and the white symbol, visually equal to `docs/mirage.svg` on light and dark backgrounds.
- **AC-02.** The four manifests reference `./assets/logo.png` as in the table. The Cursor and portable manifests validate against `schemas/`.
- **AC-03.** `bun run validate:plugins` fails for a missing logo file, a path outside the package, a path that differs between manifests, or a missing field. It passes on the final tree.
- **AC-04.** `bun run check` passes with the updated inventory and totals, and `dagger check` passes or is reported as not run.
- **AC-05.** Rendering is checked in each host. Hosts not observed are reported as unverified. The Claude Code `icon` is never claimed to change local display.

## Exclusions and rollback

Excluded: directory publication, edits to local installations, new render dependencies, changes to the PR template. Rollback removes `mirage/assets/`, the four manifest fields, the validator checks and the count updates.

## Risks

| Risk | Mitigation |
| --- | --- |
| A host rejects an unknown manifest field | Validate against each published schema and keep the field names from the host documentation. Report any unobserved host as unverified. |
| Hard-coded inventories fail | Search for the inventory and totals before editing and update every occurrence. |
| PNG drifts from the SVG | AC-03 compares the committed PNG with a recorded SHA-256, and the spec records the export command. |

## Review status

**Exempted.** Human approval and implementation authorization are pending.

Exemption reason: optional, reversible visual metadata in the existing package, with no change to authority, execution, permissions or the portable contract. The human may require an independent Reviewer instead.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

~~~text
docs/specs/2026/12/2026-12-27-mirage-2-package-logo.md body 4197bc6ddbf1e9b4cdb7ea152e586f74c2e56169206cf974d35c25ebe536e3fb
docs/mirage.svg 8cffa546ac679ab12ff3d256a520ae740beecca5 6df39cde254579fcf50d6cbc39ff1a4cb19851ff8d08321801db49db53aac08b
mirage/plugin.json 8cffa546ac679ab12ff3d256a520ae740beecca5 f3b78830a0a45013130dfcebe4e0751618817ec9847653a6e2d1e956c5f36809
mirage/.claude-plugin/plugin.json 8cffa546ac679ab12ff3d256a520ae740beecca5 eb9347ef64b2ba26176f951ce1c28ce998ff1db26226a7d5fc656b515221f51b
mirage/.codex-plugin/plugin.json 8cffa546ac679ab12ff3d256a520ae740beecca5 dcfb03a13428863e1cfd06c7314c7aec12735733757162549ec2884d6cc32e7a
mirage/.cursor-plugin/plugin.json 8cffa546ac679ab12ff3d256a520ae740beecca5 00141bfe1a42ba6d2050e0c498bfd95d9ae95a52ec65d64b3ddfdce168a70df1
schemas/plugin.schema.json 8cffa546ac679ab12ff3d256a520ae740beecca5 31db124b1c7e43c22abb13ebf7e7c74556482e480fd492b80638d815c85b96b1
scripts/validate-plugins.mjs 8cffa546ac679ab12ff3d256a520ae740beecca5 733581eb195af8cac168cad504ffd0b93dcfbc76c3634fdc28f160af3c99a987
AGENTS.md 8cffa546ac679ab12ff3d256a520ae740beecca5 1fdcd9698db6ddff72f1a099147f0c4220263010f46c86f8e4646b7fd85671f4
mirage/assets/logo.png 8cffa546ac679ab12ff3d256a520ae740beecca5 absent
~~~

- Body SHA-256: `4197bc6ddbf1e9b4cdb7ea152e586f74c2e56169206cf974d35c25ebe536e3fb`
- Manifest SHA-256: `07921e88a0adcba743e69ff0c20681e6206dcae8634256deabf1ca61eecccfbb`
