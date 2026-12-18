# Visual reference

Find a task in the black column. The branches group related instructions. Each leaf names a skill, principle or playbook and explains when to use it. The links below each figure open the instructions.

[Commands](#commands) · [Principles](#principles) · [Playbooks](#playbooks) · [How Mirage works](06-how-mirage-works.md)

## Commands

Use the [syntax for your client](02-first-task.md#command-syntax-by-client). The first figure shows the short and long names for the three commands that vary by client. You can ask for a skill directly. Mode also recommends supporting skills as the task changes. For example, mode recommends `architect` when a change crosses a function boundary. A recommendation does not launch a separate agent. Skills marked `disable-model-invocation: true` require explicit invocation. In Codex, ask for `$mirage:architect` directly to design an interface.

### Getting started

![Getting started includes help / mirage-help, setup / setup-mirage, mode / mirage-mode and figure-it-out.](diagrams/entry.svg)

[`mirage-help`](../mirage/skills/mirage-help/SKILL.md) · [`setup-mirage`](../mirage/skills/setup-mirage/SKILL.md) · [`mirage-mode`](../mirage/skills/mirage-mode/SKILL.md) · [`figure-it-out`](../mirage/skills/figure-it-out/SKILL.md)

### Understanding a project

![Understanding a project includes how, why, teach and recall.](diagrams/understand.svg)

[`how`](../mirage/skills/how/SKILL.md) · [`why`](../mirage/skills/why/SKILL.md) · [`teach`](../mirage/skills/teach/SKILL.md) · [`recall`](../mirage/skills/recall/SKILL.md)

### Clarifying a request

![Clarifying a request includes in-your-own-words, bro, reframe and sharpen.](diagrams/intent.svg)

[`in-your-own-words`](../mirage/skills/in-your-own-words/SKILL.md) · [`bro`](../mirage/skills/bro/SKILL.md) · [`reframe`](../mirage/skills/reframe/SKILL.md) · [`sharpen`](../mirage/skills/sharpen/SKILL.md)

### Design and parallel work

![Design and parallel work includes architect, arena, swarm, interrogate and blast-radius.](diagrams/team.svg)

[`architect`](../mirage/skills/architect/SKILL.md) · [`arena`](../mirage/skills/arena/SKILL.md) · [`swarm`](../mirage/skills/swarm/SKILL.md) · [`interrogate`](../mirage/skills/interrogate/SKILL.md) · [`blast-radius`](../mirage/skills/blast-radius/SKILL.md)

### Implementation and verification

![Implementation and verification includes tdd, typescript-best-practices, benchmark-checklist, statechart and show-me-your-work.](diagrams/quality.svg)

[`tdd`](../mirage/skills/tdd/SKILL.md) · [`typescript-best-practices`](../mirage/skills/typescript-best-practices/SKILL.md) · [`benchmark-checklist`](../mirage/skills/benchmark-checklist/SKILL.md) · [`statechart`](../mirage/skills/statechart/SKILL.md) · [`show-me-your-work`](../mirage/skills/show-me-your-work/SKILL.md)

### Project verification skills

![Project verification skills includes create-verification-skill, maintain-verification-skill, create-formal-verification-skill and maintain-formal-verification-skill.](diagrams/verification.svg)

[`create-verification-skill`](../mirage/skills/create-verification-skill/SKILL.md) · [`maintain-verification-skill`](../mirage/skills/maintain-verification-skill/SKILL.md) · [`create-formal-verification-skill`](../mirage/skills/create-formal-verification-skill/SKILL.md) · [`maintain-formal-verification-skill`](../mirage/skills/maintain-formal-verification-skill/SKILL.md)

### Writing and review

![Writing and review includes technical-writing, unslop, no-comments and no-prose.](diagrams/editing.svg)

[`technical-writing`](../mirage/skills/technical-writing/SKILL.md) · [`unslop`](../mirage/skills/unslop/SKILL.md) · [`no-comments`](../mirage/skills/no-comments/SKILL.md) · [`no-prose`](../mirage/skills/no-prose/SKILL.md)

### Session updates and recurring lessons

![Session updates and recurring lessons includes ketchup, ketchup-video, reflect, correct and automate-me.](diagrams/learning.svg)

[`ketchup`](../mirage/skills/ketchup/SKILL.md) · [`ketchup-video`](../mirage/skills/ketchup-video/SKILL.md) · [`reflect`](../mirage/skills/reflect/SKILL.md) · [`correct`](../mirage/skills/correct/SKILL.md) · [`automate-me`](../mirage/skills/automate-me/SKILL.md)

## Principles

A principle guides a decision inside a task. Each figure uses the source name without the shared `principle-` prefix. For example, when two proposed fixes fail the same check, **Attack the Premise** tells the agent to test the assumption they share.

### Scope and experience

![Scope and experience includes experience-first, laziness-protocol, subtract-before-you-add and minimize-reader-load.](diagrams/scope.svg)

[`experience-first`](../mirage/skills/principle-experience-first/SKILL.md) · [`laziness-protocol`](../mirage/skills/principle-laziness-protocol/SKILL.md) · [`subtract-before-you-add`](../mirage/skills/principle-subtract-before-you-add/SKILL.md) · [`minimize-reader-load`](../mirage/skills/principle-minimize-reader-load/SKILL.md)

### Design decisions

![Design decisions includes foundational-thinking, redesign-from-first-principles, exhaust-the-design-space and model-the-domain.](diagrams/design.svg)

[`foundational-thinking`](../mirage/skills/principle-foundational-thinking/SKILL.md) · [`redesign-from-first-principles`](../mirage/skills/principle-redesign-from-first-principles/SKILL.md) · [`exhaust-the-design-space`](../mirage/skills/principle-exhaust-the-design-space/SKILL.md) · [`model-the-domain`](../mirage/skills/principle-model-the-domain/SKILL.md)

### Contracts and shared state

![Contracts and shared state includes boundary-discipline, type-system-discipline, make-operations-idempotent and separate-before-serializing-shared-state.](diagrams/contracts.svg)

[`boundary-discipline`](../mirage/skills/principle-boundary-discipline/SKILL.md) · [`type-system-discipline`](../mirage/skills/principle-type-system-discipline/SKILL.md) · [`make-operations-idempotent`](../mirage/skills/principle-make-operations-idempotent/SKILL.md) · [`separate-before-serializing-shared-state`](../mirage/skills/principle-separate-before-serializing-shared-state/SKILL.md)

### Delivery and migration

![Delivery and migration includes outcome-oriented-execution, sequence-verifiable-units, migrate-callers-then-delete-legacy-apis and build-the-lever.](diagrams/migration.svg)

[`outcome-oriented-execution`](../mirage/skills/principle-outcome-oriented-execution/SKILL.md) · [`sequence-verifiable-units`](../mirage/skills/principle-sequence-verifiable-units/SKILL.md) · [`migrate-callers-then-delete-legacy-apis`](../mirage/skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) · [`build-the-lever`](../mirage/skills/principle-build-the-lever/SKILL.md)

### Evidence and measurement

![Evidence and measurement includes prove-it-works, test-behavior-not-implementation, explain-the-number and fix-root-causes.](diagrams/proof.svg)

[`prove-it-works`](../mirage/skills/principle-prove-it-works/SKILL.md) · [`test-behavior-not-implementation`](../mirage/skills/principle-test-behavior-not-implementation/SKILL.md) · [`explain-the-number`](../mirage/skills/principle-explain-the-number/SKILL.md) · [`fix-root-causes`](../mirage/skills/principle-fix-root-causes/SKILL.md)

### Judgment and delegation

![Judgment and delegation includes attack-the-premise, guard-the-context-window, never-block-on-the-human and encode-lessons-in-structure.](diagrams/judgment.svg)

[`attack-the-premise`](../mirage/skills/principle-attack-the-premise/SKILL.md) · [`guard-the-context-window`](../mirage/skills/principle-guard-the-context-window/SKILL.md) · [`never-block-on-the-human`](../mirage/skills/principle-never-block-on-the-human/SKILL.md) · [`encode-lessons-in-structure`](../mirage/skills/principle-encode-lessons-in-structure/SKILL.md)

## Playbooks

Mode selects a playbook for a task. A playbook sets the order of work and the stopping point. Some call others. For example, a bug fix can lead to opening a PR. The links open the shared source or the design checkpoint. [Client adaptations](06-how-mirage-works.md#client-adaptations) take precedence for tool access and permissions.

### Investigation and planning

![Investigation and planning includes investigation, runtime-forensics, trace-forensics, multi-phase-plan and design-phase.](diagrams/diagnose.svg)

[`investigation`](../mirage/skills/mirage-mode/playbooks/investigation.md) · [`runtime-forensics`](../mirage/skills/mirage-mode/playbooks/runtime-forensics.md) · [`trace-forensics`](../mirage/skills/mirage-mode/playbooks/trace-forensics.md) · [`multi-phase-plan`](../mirage/skills/mirage-mode/playbooks/multi-phase-plan.md) · [`design-phase`](../harness/mirage-design-phase.md)

### Implementation routes

![Implementation routes includes feature, bug-fix, refactoring, prototype and authoring-a-skill.](diagrams/build.svg)

[`feature`](../mirage/skills/mirage-mode/playbooks/feature.md) · [`bug-fix`](../mirage/skills/mirage-mode/playbooks/bug-fix.md) · [`refactoring`](../mirage/skills/mirage-mode/playbooks/refactoring.md) · [`prototype`](../mirage/skills/mirage-mode/playbooks/prototype.md) · [`authoring-a-skill`](../mirage/skills/mirage-mode/playbooks/authoring-a-skill.md)

### Experiments and comparisons

![Experiments and comparisons includes perf-issue, hillclimb, eval and visual-parity.](diagrams/experiments.svg)

[`perf-issue`](../mirage/skills/mirage-mode/playbooks/perf-issue.md) · [`hillclimb`](../mirage/skills/mirage-mode/playbooks/hillclimb.md) · [`eval`](../mirage/skills/mirage-mode/playbooks/eval.md) · [`visual-parity`](../mirage/skills/mirage-mode/playbooks/visual-parity.md)

### Pull requests and unattended delivery

![Pull requests and unattended delivery includes opening-a-pr, babysit, shipping, autopilot-full and autopilot-stack.](diagrams/release.svg)

[`opening-a-pr`](../mirage/skills/mirage-mode/playbooks/opening-a-pr.md) · [`babysit`](../mirage/skills/mirage-mode/playbooks/babysit.md) · [`shipping`](../mirage/skills/mirage-mode/playbooks/shipping.md) · [`autopilot-full`](../mirage/skills/mirage-mode/playbooks/autopilot-full.md) · [`autopilot-stack`](../mirage/skills/mirage-mode/playbooks/autopilot-stack.md)

### Session continuity

![Session continuity includes autonomous-run, pause-safely, session-pickup and worktree-cleanup.](diagrams/continuity.svg)

[`autonomous-run`](../mirage/skills/mirage-mode/playbooks/autonomous-run.md) · [`pause-safely`](../mirage/skills/mirage-mode/playbooks/pause-safely.md) · [`session-pickup`](../mirage/skills/mirage-mode/playbooks/session-pickup.md) · [`worktree-cleanup`](../mirage/skills/mirage-mode/playbooks/worktree-cleanup.md)

[How Mirage works](06-how-mirage-works.md) · [Documentation index](README.md)
