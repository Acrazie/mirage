# How Mirage works

Start with a goal and a way to check it. For example, ask Mirage to fix a CSV parser that crashes on empty input. The goal determines the workflow. Your client determines which tools the agent can use.

[Route a request](#route-a-request) · [Design](#approve-a-change) · [Agents](#divide-the-work) · [Development](#follow-a-bug-fix) · [Delivery](#verify-and-deliver) · [Autonomy](#pause-and-resume) · [Clients](#client-adaptations)

Read the left column down. Each branch on the right shows an alternative or a condition that changes the next step.

![Mode checks intent and permissions, selects a playbook and verifies the result. A question can end with an explanation.](diagrams/overview.svg)

## Route a request

A **skill** describes how to do a particular job. A **playbook** orders the steps of a task and defines where to stop. A **principle** guides a decision within those steps. The [visual reference](07-reference.md) connects each name to its instructions.

![Help recommends a command, a named skill handles a specific job, and mode chooses a workflow based on the requested outcome.](diagrams/routing.svg)

For example, `how` traces a call path. The investigation ends with an explanation. If you then ask for a fix, mode reassesses the request before editing. A plan alone grants no permission to implement. A spec-only request ends at presentation. An explicit draft stays unreviewed.

In Cursor, [mode](../mirage/skills/mirage-mode/SKILL.md) copies the chosen playbook into a task list. Codex, Claude Code and Antigravity apply the following checkpoint before routing a change to implementation. A direct skill invocation still depends on your client’s permissions.

## Approve a change

In Codex, Claude Code and Antigravity, the main agent owns the [design phase](../harness/mirage-design-phase.md). It inspects existing decisions, asks about unresolved choices that affect the outcome and records one dated spec per objective. Each acceptance criterion names an observable result and a way to check it.

![A change requires a specification, risk assessment, any required independent review, human approval and permission to implement.](diagrams/approval.svg)

A small local correction can skip independent review when its contract is clear. A structural decision, permission change or uncertain risk requires it. The reviewer gets a fresh context and read-only copies of the design and relevant sources. The agent checks that the reviewer read every required input and that the copies still match. If isolation is unavailable, the review remains incomplete.

The agent fingerprints the spec body separately from the review record. A manifest identifies the source revisions, exact file contents and planned new files. On resume or handoff, the agent compares the live inputs with the approved version and accounts for verified progress. A stale approval cannot cover an unexplained change.

## Divide the work

The lead identifies dependencies before assigning work. Two agents can investigate different paths at once. If both would edit the same parser, the lead separates their targets or orders the writes. A worker receives the goal, source paths, allowed files, acceptance checks and evidence of authorization.

![The lead assigns isolated work, integrates the results and reports after a verifier checks the outcome.](diagrams/agents.svg)

This example shows delegated verification of the result. The independent design reviewer has a different mandate and works before implementation. A role name alone cannot enforce read-only access.

Use [swarm](../mirage/skills/swarm/SKILL.md) to collect independent contributions. Use [arena](../mirage/skills/arena/SKILL.md) to compare competing answers to the same question. For a disputed design, [interrogate](../mirage/skills/interrogate/SKILL.md) tests objections against evidence. For example, one worker can trace parser callers while another inspects existing CSV fixtures. The lead compares their findings before assigning the parser edit to one writer. If the workers disagree on what empty input should return, the lead checks the contract and asks you if the decision remains open.

The lead keeps a short summary and pointers to the underlying output so it can check claims without copying entire transcripts.

## Follow a bug fix

For the [first-task example](02-first-task.md#run-your-first-code-change), keep the empty input and the original parser entry point fixed. An unrelated passing test tells you little about this crash.

![Reproduce the CSV crash, isolate the cause, add a regression test when practical, then rerun the original input after the fix.](diagrams/csv.svg)

The [bug-fix playbook](../mirage/skills/mirage-mode/playbooks/bug-fix.md) calls for runtime evidence. With [TDD](../mirage/skills/tdd/SKILL.md), the failing test precedes the correction. If the agreed behavior is an empty result, check the result itself. A process that merely exits without crashing could still return incorrect rows.

A feature starts by defining the new interface. A refactor preserves existing behavior. A prototype tests a specific uncertainty inside the allowed scope. For a slowdown, profile the bottleneck first. For sustained optimization, measure one change at a time and keep it only if the result supports it. See [implementation routes](07-reference.md#implementation-routes) and [experiments](07-reference.md#experiments-and-comparisons).

## Verify and deliver

![Each criterion needs evidence for the tested revision. Failed checks, new commits and missing merge authority change the next action.](diagrams/delivery.svg)

For the CSV example, one evidence row can record the input, the expected empty result, the actual output, the tested commit and a link to the regression test. If a later commit changes the parser, run the reproduction again. A green check for the previous commit cannot establish the new result.

The [PR workflow](../harness/mirage/codex/skills/mode/playbooks/opening-a-pr.md) separates publishing a draft, requesting review and merging. An explicitly accepted limitation can cover an unavailable observation only under the playbook’s waiver rules. A known failure or mandatory repository check still blocks readiness. Monitoring a PR alone authorizes no fixes.

## Pause and resume

![Autonomous execution stays within approved scope. A safe pause records progress and a resumed session checks live state before continuing.](diagrams/resume.svg)

An [autonomous run](../harness/mirage/codex/skills/mode/playbooks/autonomous-run.md) can finish when the exit condition holds. A pause is optional. On an explicit pause, stop nested work and preserve changes under repository rules. On pickup, check the branch, working tree and relevant evidence. Use only authorized history. If the evidence is unavailable, mark the claim unverified.

For multiple PRs, full autopilot assigns one owner per PR and requires independent verification before an authorized merge. Stack mode stops at a verified green handoff. Both depend on available execution tools. Codex limits worktree cleanup to inventory. See [session continuity](07-reference.md#session-continuity).

## Client adaptations

![Cursor uses the source directly. The generator combines shared files and host overrides for Codex, Claude Code and Antigravity.](diagrams/clients.svg)

The host selects a model for each role using its own settings. Role and model are separate decisions. For example, a verifier can run the same model as the lead in a fresh session. That gives it a separate conversation, without providing a second model’s perspective.

The [generator](../scripts/generate-mirage-harness-trees.mjs) combines shared skills with adapter files. The generated packages live under `harness/mirage/`. Each client resolves tools and models differently.

| Client | Model and role selection | Example limit |
| --- | --- | --- |
| [Cursor](../mirage/skills/mirage-mode/SKILL.md) | Mode reads per-role model settings when present and otherwise uses task defaults. | Check tool availability before using cloud workers or automation. |
| [Codex](../harness/mirage/codex/docs/harness/codex.md) | Project roles are optional. Unset role settings inherit the session. A generic worker lacks the named role’s configuration. | The package does not configure Cursor cloud workers or custom modes. |
| [Claude Code](../harness/mirage/claude-code/docs/harness/claude-code.md) | A project role takes precedence over a user rule, then the skill default. Inheritance omits the per-call model override. | A substituted Claude model cannot establish independent cross-vendor agreement. |
| [Antigravity](../harness/mirage/antigravity/docs/harness/antigravity.md) | Packaged roles inherit the client model. Use native delegation only when offered. | Without a fresh read-only reviewer, required design review stays incomplete. |

For a missing optional tool, report the skipped step. If a later decision needs its result, stop that part of the task. The [command table](02-first-task.md#command-syntax-by-client) shows the correct prefix for each host.

[Visual reference](07-reference.md) · [Documentation index](README.md)
