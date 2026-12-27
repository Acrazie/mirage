# Multiple PRs and Stacked Delivery

Mirage coordinates independent and dependent pull requests while keeping Ready-for-review and merge decisions strictly in human hands.

![Delivery opens Draft PRs, monitors checks and stacks with watch-pr.mjs, and leaves Ready and merge authority to the human.](diagrams/v2/delivery.svg)

## Stacked and Independent PR Groups

Mirage distinguishes two common multi-PR topologies:

- **Dependent stack (`A–B`):** PR `B` targets PR `A`'s branch (`baseRefName = head(A)`). `B` cannot merge safely until `A` is merged and `B` is rebased onto the updated integration branch.
- **Independent parallel PR (`C`):** PR `C` targets the integration branch directly and progresses independently of `A–B`.

When an integration branch is used (for example `integration/mirage-2`), every Draft PR targets that branch and never pushes directly to `main`.

## Monitoring with `watch-pr.mjs`

Mirage 2.0.0 bundles a zero-dependency ESM monitor (`scripts/watch-pr.mjs`) with three core modes:

| Mode | Command | Behavior |
| --- | --- | --- |
| One-shot inspect | `node mirage-v2/scripts/watch-pr.mjs inspect --pr <N>` | Queries PR state, draft status, required checks, and auto-merge state via `gh` GraphQL; exits immediately with structured JSON. |
| Bounded watch | `node mirage-v2/scripts/watch-pr.mjs watch --pr <N> --until checks\|ready\|merged --max-polls <K>` | Polls within explicit bounds until checks complete, PR is ready, or PR is merged, failing closed on missing/malformed `gh` output or timeout. |
| Transition assessment | `node mirage-v2/scripts/watch-pr.mjs assess-transition --root <DIR> --target-pr <N>` | Evaluates local worktree/branch alignment, stack bases, and armed auto-merge/queue state before authorizing a transition. |

## Human Authority Over Ready and Merge

- Mirage opens pull requests in **Draft** (`isDraft: true`) with `autoMergeRequest: null` and never enables GitHub auto-merge or merge queues.
- If `assess-transition` detects an armed auto-merge or merge queue during Catch Up or migration, Mirage blocks the transition until the human explicitly neutralizes it.
- Only the human marks a Draft PR Ready for review and merges it.

---

[← Workflows](03-workflows.md) · [Index](README.md) · [Next: How Mirage works →](05-how-mirage-works.md)
