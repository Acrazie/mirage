# Reference and Complete v1-to-v2 Command Map

Mirage 2.0.0 exposes exactly three public entries (`mode`, `setup`, `help`) with zero legacy aliases. Every one of the 59 historical v1 skill directories is accounted for below.

![Four native clients loading one single-source plugin tree with zero generator.](diagrams/v2/clients.svg)

## Client Invocation and Host Limits

| Client | Invocation Prefix | Manifest | Host Notes |
| --- | --- | --- | --- |
| Codex | `$mirage:mode`, `$mirage:setup`, `$mirage:help` | `.codex-plugin/plugin.json` | Native plugin marketplace (`mirage@mirage`). |
| Claude Code | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | `.claude-plugin/plugin.json` | Native plugin marketplace (`mirage@mirage`). |
| Cursor | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | `.cursor-plugin/plugin.json` | Native plugin install from `Acrazie/mirage`. |
| Antigravity | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | `.antigravity-plugin/plugin.json` | Loads directly from the single plugin root (`mirage`). |

## Exhaustive 59-Skill v1-to-v2 Map

Partition of all **59** v1 skill directories from `mirage/skills/`: **3 Kept** + **42 Merged** (`18` commands + `24` principles) + **14 Retired** = **59**.

### Kept and Renamed (3)

| v1 Skill | Status | Mirage 2.0.0 Equivalent |
| --- | --- | --- |
| `mirage-mode` | Kept | `mode` (`$mirage:mode` / `/mirage:mode`) |
| `setup-mirage` | Kept | `setup` (`$mirage:setup` / `/mirage:setup`) |
| `mirage-help` | Kept | `help` (`$mirage:help` / `/mirage:help`) |

### Merged into Internal Procedures and References (42: 18 Commands + 24 Principles)

#### Merged Commands (18)

| v1 Skill | Status | Mirage 2.0.0 Equivalent |
| --- | --- | --- |
| `architect` | Merged | `mode` → Design procedure |
| `benchmark-checklist` | Merged | `mode` → Verification & testing reference |
| `blast-radius` | Merged | `mode` → Investigation & Design procedures |
| `create-verification-skill` | Merged | `mode` → Verification procedure & reference |
| `how` | Merged | `mode` → Investigation procedure |
| `in-your-own-words` | Merged | `mode` → Design procedure (only when material ambiguity exists) |
| `ketchup` | Merged | `mode` → Catch Up procedure |
| `maintain-verification-skill` | Merged | `mode` → Verification procedure & reference |
| `no-comments` | Merged | `mode` → Engineering reference (default no-comment rule) |
| `recall` | Merged | `mode` → Investigation & Catch Up procedures |
| `reframe` | Merged | `mode` → Design & Debugging procedures (2-failure premise check) |
| `sharpen` | Merged | `mode` → Design procedure |
| `tdd` | Merged | `mode` → Development & testing reference |
| `teach` | Merged | `mode` → Investigation procedure |
| `technical-writing` | Merged | `mode` → Writing reference |
| `typescript-best-practices` | Merged | `mode` → TypeScript reference |
| `unslop` | Merged | `mode` → Review & engineering references |
| `why` | Merged | `mode` → Investigation procedure |

#### Merged Principles (24)

All 24 standalone `principle-*` skills are embedded into Mirage 2.0.0 internal procedures and on-demand references and applied automatically without unprompted citation:

| v1 Skill | Status | Mirage 2.0.0 Equivalent |
| --- | --- | --- |
| `principle-attack-the-premise` | Merged | Embedded in Design & Debugging procedures |
| `principle-boundary-discipline` | Merged | Embedded in Engineering & TypeScript references |
| `principle-build-the-lever` | Merged | Embedded in Engineering & Verification references |
| `principle-encode-lessons-in-structure` | Merged | Embedded in Engineering reference |
| `principle-exhaust-the-design-space` | Merged | Embedded in Design procedure |
| `principle-experience-first` | Merged | Embedded in Design & Writing references |
| `principle-explain-the-number` | Merged | Embedded in Verification & Engineering references |
| `principle-fix-root-causes` | Merged | Embedded in Development & Debugging procedures |
| `principle-foundational-thinking` | Merged | Embedded in Design & Engineering references |
| `principle-guard-the-context-window` | Merged | Embedded in `mode` on-demand loading |
| `principle-laziness-protocol` | Merged | Embedded in Investigation & Development procedures |
| `principle-make-operations-idempotent` | Merged | Embedded in Engineering & Migration references |
| `principle-migrate-callers-then-delete-legacy-apis` | Merged | Embedded in Engineering & Migration references |
| `principle-minimize-reader-load` | Merged | Embedded in Writing & Review references |
| `principle-model-the-domain` | Merged | Embedded in Design & TypeScript references |
| `principle-never-block-on-the-human` | Merged | Embedded in `mode` (ask only on material ambiguity or irreversible choices) |
| `principle-outcome-oriented-execution` | Merged | Embedded in Design & Verification procedures |
| `principle-prove-it-works` | Merged | Embedded in Verification procedure & `Verifier` role |
| `principle-redesign-from-first-principles` | Merged | Embedded in Design procedure |
| `principle-separate-before-serializing-shared-state` | Merged | Embedded in Engineering reference |
| `principle-sequence-verifiable-units` | Merged | Embedded in Design & Delivery procedures |
| `principle-subtract-before-you-add` | Merged | Embedded in Engineering & Review references |
| `principle-test-behavior-not-implementation` | Merged | Embedded in Testing & Verification references |
| `principle-type-system-discipline` | Merged | Embedded in TypeScript reference |

### Retired v1 Skill Directories (14)

These 14 v1 skill directories are removed and not aliased in Mirage 2.0.0:

| v1 Skill | Status | Reason / v2 Guidance |
| --- | --- | --- |
| `arena` | Retired | Competitive multi-agent runs removed; use sequential Design + independent `Reviewer`. |
| `automate-me` | Retired | Unsupervised automation loops removed; use explicit human-gated tasks. |
| `bro` | Retired | Persona/slang command removed; ask plain questions through `mode`. |
| `correct` | Retired | Standalone correction loop removed; fix directly in `mode` Development/Debugging. |
| `create-formal-verification-skill` | Retired | TLA+/Lean formal verification skills removed; use standard `Verification` procedures. |
| `figure-it-out` | Retired | Unbounded autonomous exploration removed; use `mode` Investigation or Design. |
| `interrogate` | Retired | Multi-turn interrogation ritual removed; `mode` asks only unresolved material questions. |
| `ketchup-video` | Retired | Video catch-up generator removed; use text Catch Up in `mode`. |
| `maintain-formal-verification-skill` | Retired | TLA+/Lean formal verification maintenance removed; existing user files are preserved untouched by `setup`. |
| `no-prose` | Retired | Terse-only mode removed; Mirage replies concisely by default. |
| `reflect` | Retired | Standalone reflection ritual removed; encode recurring fixes structurally in tests or linters. |
| `show-me-your-work` | Retired | Verbose narration ritual removed; `Verifier` reports concrete command evidence instead. |
| `statechart` | Retired | Bundled TLA+/Lean statechart tooling removed from Mirage 2.0.0. |
| `swarm` | Retired | Multi-worker agent swarms removed; Mirage 2.0.0 uses only Main Agent + `Reviewer` + `Verifier`. |

## Retired v1 Playbooks and Mechanisms (Outside the 59 Skills)

In addition to the 14 retired skill directories above, Mirage 2.0.0 removes these legacy v1 playbooks and mechanisms:

- **Autonomous playbooks & loops:** `autonomous-run`, `autopilot-full`, `autopilot-stack`, and `/loop` overnight runs.
- **Model-tier configuration:** per-role model budgets, `mirage-models.mdc`, `mirage-models.md`, and `.codex/agents/mirage-*.toml` (detectable and cleanly removable via `setup` with explicit consent).
- **Automated merge & external PM integrations:** automatic GitHub merging, Origin CLI integrations, and persistent project manager hooks.

---

[← How Mirage works](05-how-mirage-works.md) · [Index](README.md) · [Next: Migration from v1 →](07-migration.md)
