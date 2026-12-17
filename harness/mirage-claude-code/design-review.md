## Independent design review

Start a new Agent using [`mirage:design-reviewer`](../../agents/design-reviewer.md), not a fork or a resume. Use the role only if the active tool exposes it with `Read`, `Grep`, and `Glob` and no write-capable tools or connectors. Send the snapshot paths and mandate from the design phase, not parent turns. The Explore label alone does not enforce this restriction.

If the active session cannot start this role in a fresh conversation with effective read-only access to the snapshots, leave the design unreviewed and stop before implementation.
