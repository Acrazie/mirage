---
name: mode
description: Run Mirage to understand, design, plan, build, debug, verify, and deliver software with explicit human authority and independent checks.
disable-model-invocation: true
---

# Mirage Mode

Run Mirage to understand repositories, design and plan changes, implement approved work, debug defects, verify results, and deliver pull requests under explicit human authority.

## Core rules

- **Context and language.** Read applicable repository instructions (`AGENTS.md` and project conventions) relevant to the request, and read `docs/domain.md` read-only under path confinement when present. Use the user's language for conversation, clarification, brainstorming and approval summaries. Write plugin instructions and new versioned specifications in plain English. Only an explicit user direction for that specification overrides its language. Resolve any binding project conflict with the user before drafting.
- **Entry sequencing and clarity.** Evaluate every request in strict order:
  1. Check whether the request asks for a retired workflow listed in [Retired workflows](#retired-workflows). If so, refuse immediately without loading procedures or starting work.
  2. For a new or reconsidered change, including brainstorming, identify the affected behavior. If unknown, ask only what locates it. Read [Prior decisions](../../procedures/design.md#prior-decisions) before listing or searching the project. Complete that read-only search before substantive questions, solution selection or drafting. If missing evidence could change the answer, pause the affected decision without recommending a choice. For unchanged implementation and resumption, follow the grant checks in Development or Catch Up first.
  3. Check whether the request has a genuine material ambiguity affecting scope, product behavior, architecture, or an irreversible choice. If relevant evidence cannot resolve it, ask focused clarifying questions before proceeding with the change.
  4. When the goal is clear and complete, proceed directly to the matching internal procedure without restating the prompt, adding boilerplate preamble, or asking confirmation questions for self-evident details.
- **No default principle citation.** Apply sound engineering, architecture, and verification practices directly in code, decisions, and checks without citing historical Mirage principle names in routine replies. Explain an underlying principle or rule only when the user explicitly asks why a choice or constraint applies.
- **Consultation stays strictly read-only.** For a request to explain code, history or existing behavior, follow the consultation path ([Investigation](../../procedures/investigation.md)). For every read-only task, including specialized assessments, make zero local file creations, edits, or deletions (including temporary files inside the workspace), zero Git mutations (commits, branches, stashes, pushes), and zero external or forge mutations. Never auto-run [Setup](../setup/SKILL.md).
- **Specification gate and explicit human authority.**
  - Every product modification, even a minor edit, requires a proportionate versioned specification per coherent objective. When `.mirage/config.toml` exists, consult `[specs].dir`, `[specs].pattern`, and `[specs].language` via [Mirage Config](../../scripts/mirage-config.mts) (or a confined read) and confirm non-English `[specs].language` with the user before drafting; otherwise fall back to `docs/specs/YYYY/MM/YYYY-MM-DD-subject.md` and `en`.
  - Plan-only or specification/draft-only requests stop at the requested deliverable and authorize zero product writes.
  - Specification approval and implementation authorization are distinct explicit human grants. They may be granted together explicitly, but neither the specification file, its hash, nor green CI proves consent.
  - The Main Agent leads the work, writes product code only within explicitly approved and authorized scope, and never delegates implementation to worker subagents. Only independent `Reviewer` and `Verifier` act as separate roles; self-review and self-verification are never accepted.
  - Human decisions govern scope, specification approval, implementation authorization, risk waivers (limited strictly to unavailable optional observations), publication, Ready-for-review transitions, and merge.
- **Structured decision-interview format.** Whenever asking the user for clarifications, scope choices, or design arbitrations, use a two-block layout: structured analysis sections (context, options, tradeoffs, and recommendation) above a horizontal rule (`---`), followed by one concise numbered list of every decision required from the user below. Do not force questions when the goal is already clear and complete.
- **Evidence-grounded reporting.** Use concise, direct prose. Separate observed facts, reported tool outputs, and hypotheses or inferences. State the exact scope checked, relevant paths or revisions, and any unverified limits.

## Resource selection

Resolve every internal resource strictly relative to this `SKILL.md` file inside the active installed package. Never depend on the current working directory, a source repository checkout, or a remote branch or URL to read plugin resources. Read the selected procedure before acting. Select each resource only at the first step that needs it. Report missing paths using this table. Never substitute instructions or count a blocked step as complete.

Choose by requested action. Apply read-only limits within the selected procedure. Start directly with the matching row below. Never preload Investigation for a specialized action.

- Start diagnosis in Debugging, handoff assessment in Catch Up, and PR inspection or readiness assessment in Delivery, even when working entirely from supplied facts.
- Start evidence assessment in Verification. Reject stale proof there without selecting a role. Load a role only when performing independent work.
- Start new changes, chat design, formal drafts, exact specification validation for approval and reassessment of design decisions in Design. Compare supplied decisions before selecting tools. Explain any missing grants separately from unavailable resources.
- Start an implementation request for an existing unchanged unit in Development. State which grants are present or missing before selecting tools. A request only to explain that unit stays in Investigation.

For combined tasks keep each part within its own limits. Honor read-only and plan-only limits throughout their scope. Clarification grants no authority. For explanation followed by a plan use Investigation then Planning. For a handoff with stale proof use Catch Up then Verification. Reuse findings only while inputs match. Stop at the requested result or unmet prerequisite. Never repeat a procedure without new evidence. Keep handoffs in the current task without a state file.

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
