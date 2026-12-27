# Pull request template

## When to use

Load this reference during [Delivery](../procedures/delivery.md) when formatting a pull request description, per-criterion verification table, or risk summary.

## Template sections

Include all four sections in every pull request description, aligned with the repository template:

- **Why:** State the problem observed and the intended observable outcome.
- **What changed:** Summarize the exact scope, files changed, and relevant design tradeoffs.
- **Verification:** Reference the approved specification (`Spec: <approved-spec-link> · Body SHA-256: <body-sha256> · Manifest SHA-256: <manifest-sha256>`) and include a per-criterion table with columns `Criterion`, `Check`, `Expected`, `Observed`, `Status`, `Revision tested`, and `Evidence`.
- **Risks and limits:** List failures, unavailable or pending checks, unverified host clients (naming each untested client explicitly), deferred criteria with their single responsible PR, residual risks, and any explicit human waivers.

## Waiver recording rules

Record an explicit human waiver only for a genuinely unavailable optional observation. Every waiver entry must name all five required fields:

1. `criterion` — the exact criterion ID covered,
2. `exact revision` — the exact commit SHA to which the waiver applies,
3. `limitation` — why the optional observation is unavailable,
4. `accepted risk` — the concrete residual risk accepted by the human,
5. `expiry condition` — when the waiver expires (any revision change automatically cancels it).

## Boundaries

- Never record a waiver as `PASS`, and never apply a waiver to a known failure, a required check, or a mandatory design review.
- Keep pull requests in Draft by default until all Ready prerequisites and explicit human authorization are met.
