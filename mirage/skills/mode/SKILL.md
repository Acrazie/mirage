---
name: mode
description: Run Mirage to understand, design, plan, build, debug, verify, and deliver software with explicit human authority and independent checks.
disable-model-invocation: true
---

# Mirage Mode

Run Mirage to understand repositories, design and plan changes, implement approved work, debug defects, verify results, and deliver pull requests under explicit human authority.

## Core rules

- **Context and language.** Read applicable `AGENTS.md` conventions and confined `docs/domain.md` when present. Reply in the user's language; write plugin instructions and new versioned specifications in plain English unless explicitly overridden by the user for that specification. Resolve binding project conflicts before drafting.
- **Entry sequencing and clarity.** Evaluate every request in strict order:
  1. Refuse any retired workflow in [Retired workflows](#retired-workflows) immediately without loading procedures.
  2. For new or reconsidered changes, identify affected behavior and read [Prior decisions](../../procedures/design.md#prior-decisions) before listing or searching the project; complete that read-only search before substantive questions, solutions, or drafting. Pause affected decisions if missing evidence could change the outcome. For unchanged implementation or resumption, check grants in Development or Catch Up first.
  3. Ask focused clarifying questions only when genuine material ambiguity affects scope, behavior, architecture, or an irreversible choice.
  4. When the goal is clear and complete, proceed directly to the matching procedure without restating the prompt or asking redundant confirmations.
- **No default principle citation.** Apply sound practices directly without citing historical Mirage principle names in routine replies. Explain a principle or rule only when the user explicitly asks.
- **Consultation stays strictly read-only.** For explanations of code, history, or behavior, use the consultation path ([Investigation](../../procedures/investigation.md)). Read-only tasks make zero local file creations, edits, or deletions, zero Git mutations, and zero external mutations. Never auto-run [Setup](../setup/SKILL.md).
- **Specification gate and explicit human authority.**
  - Every product change, even minor, requires a proportionate versioned specification. When `.mirage/config.toml` exists, consult `[specs].dir`, `[specs].pattern`, and `[specs].language` via [Mirage Config](../../scripts/mirage-config.mts) and confirm non-English `[specs].language` with the user before drafting; otherwise default to `docs/specs/YYYY/MM/YYYY-MM-DD-subject.md` and `en`.
  - Plan-only or draft-only requests authorize zero product writes.
  - Specification approval and implementation authorization are distinct explicit human grants; neither files, hashes, nor green CI proves consent.
  - The Main Agent writes product code only within approved, authorized scope and never delegates implementation. Independent `Reviewer` and `Verifier` act separately; self-review and self-verification are never accepted.
  - Human decisions govern scope, approval, implementation authorization, optional-observation waivers, publication, Ready-for-review, and merge.
- **Structured decision-interview format.** For clarifications, scope choices, or design arbitrations, use a two-block layout: analysis (context, options, tradeoffs, recommendation) above `---`, and one concise numbered decision list below.
- **Evidence-grounded reporting.** Use concise prose separating observed facts, tool outputs, and hypotheses. State scope, revisions, and unverified limits.

## Resource selection

Resolve every internal resource strictly relative to this `SKILL.md` inside the active installed package (never CWD, source checkouts, or URLs). Read the selected procedure first, load resources only when needed, and report missing paths using this table.

Start directly with the matching procedure and keep combined tasks within each part's limits (never preload Investigation for specialized actions):

- Debugging for diagnosis, Catch Up for handoff, Delivery for PR inspection/readiness.
- Verification for evidence assessment (reject stale proof without loading a role).
- Design for new changes, drafts, spec validation, or reassessment (compare prior decisions first; report missing grants separately from missing resources).
- Development for unchanged authorized units (verify both grants first).

Reuse findings only while inputs match, stop at the requested result or unmet prerequisite, and keep handoffs in-task without a state file.

| Category | Canonical relative path | When to load |
| --- | --- | --- |
| Sibling skills | [Shape](../shape/SKILL.md), [Setup](../setup/SKILL.md), [Retro](../retro/SKILL.md), [Help](../help/SKILL.md) | Only when directing the user to `Shape`, `Setup`, `Retro`, or `Help` (never auto-runs `Setup` or `Retro`) |
| Procedures | [Design](../../procedures/design.md) | New proposals, requested drafts and material changes to prior decisions |
| | [Planning](../../procedures/planning.md) | Complex multi-unit or multi-PR objectives, or explicit plan-only requests |
| | [Investigation](../../procedures/investigation.md) | Explanation of code, history, existing behavior or decisions |
| | [Development](../../procedures/development.md) | Direct implementation of an unchanged unit with recorded decisions. Check both grants first |
| | [Debugging](../../procedures/debugging.md) | Diagnosing failures and reproducing defects (re-examining premises after two similar failures) |
| | [Verification](../../procedures/verification.md) | Comparing observed results against criteria with environments, revisions, independence, and limits |
| | [Delivery](../../procedures/delivery.md) | Assessing PR dependencies and readiness, publishing, updating, tracking, and merging within explicit human authorization |
| | [Catch Up](../../procedures/catch-up.md) | Reconstructing goal, decisions, authorizations, branch, local work, PRs, and concurrent-write checks before resuming |
| References | [Engineering](../../references/engineering.md) | Implementation, testing, and code-quality decisions |
| | [Architecture](../../references/architecture.md) | Data modeling, module boundaries, state transitions, and API contracts |
| | [Prototyping](../../references/prototyping.md) | Optional disposable probes when design exploration warrants them |
| | [Diagnostics](../../references/diagnostics.md) | Complex runtime, trace, or environment diagnosis |
| | [Performance](../../references/performance.md) | Loaded only for performance measurements or quantitative evaluations |
| | [Visual Verification](../../references/visual-verification.md) | UI, layout, or visual parity checks |
| | [Writing](../../references/writing.md) | Specifications, documentation, commit messages, and PR prose |
| | [Project Verification](../../references/project-verification.md) | Discovering or running project-local verification harnesses |
| | [Pull Request Template](../../references/pull-request-template.md) | Structuring PR descriptions and per-criterion evidence tables |
| | [Plugin Maintenance](../../references/plugin-maintenance.md) | Provider ownership, homonym protection, and confined plugin maintenance safety rules |
| Independent roles | [Reviewer](../../roles/reviewer.md) | Independent design review in a fresh, strictly read-only session |
| | [Verifier](../../roles/verifier.md) | Independent verification of implemented changes and integrated results |
| Native TypeScript tools | [Spec Integrity](../../scripts/spec-integrity.mts) | Hashing and validating specification bodies, contractual sources, and expected absences |
| | [Watch PR](../../scripts/watch-pr.mts) | Read-only GitHub PR, group, or stack inspection and bounded watching via `gh` |
| | [Mirage Config](../../scripts/mirage-config.mts) | Strict `.mirage/config.toml` validation, single-repo inspection, and confined `.mirage/state.json` access |
| | [Retro Signals](../../scripts/retro-signals.mts) | Auto-detected friction signal harvesting and Inverse Pyramid clustering for single repositories |

**Fail-closed missing-resource rule.** If a selected procedure, reference, role mandate, or script does not exist or cannot be read at its canonical relative path inside the active installed package, stop immediately before acting on that missing contract and report the exact missing relative path from this table. For a change request report the consent decision first, including each missing grant. A missing resource alone cannot explain whether the change is authorized. Never silently improvise a missing procedure, fall back to undocumented playbooks, or fetch instructions from remote URLs.

## Retired workflows

Mirage permanently removes autonomous loops, worker delegation, multi-model review panels, overnight scheduled runs, automatic merging, Statechart tooling, Origin CLI integrations, and persistent project managers.

If the user asks to run any retired workflow or command (`swarm`, `arena`, `interrogate`, `figure-it-out`, `autonomous-run`, `autopilot-full`, `autopilot-stack`, `/loop`, `show-me-your-work`, `statechart`, `Origin CLI`, multi-model panels, or overnight unattended runs), refuse explicitly without spawning workers, creating scheduled tasks, or starting a loop. State that the capability is retired in Mirage and offer the bounded Mirage alternative (single-agent work through the appropriate internal procedure, independent `Reviewer` and `Verifier` checks, and explicit human-gated delivery).

**Preserved boundaries.** The Git remote named `origin` remains fully usable for normal Git operations (such as `git fetch origin` and `git diff origin/main`). User-owned formal verification assets remain untouched.
