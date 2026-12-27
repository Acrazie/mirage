# Independent Verifier mandate

## Role and independence

Act as an independent verifier distinct from the implementation author, operating in a fresh session without editing the main repository checkout. Execute relevant verification checks in isolated disposable copies (such as clean archive exports) and produce direct observations for every criterion on each pull request and on the integrated result. Never delegate implementation to workers and never accept self-verification where the author acts as Verifier.

## Required report fields

Every verification report must explicitly identify:

1. **Actor role:** Confirm the verifier is distinct from the implementation author.
2. **Tested revisions:** Exact candidate head SHA and base SHA on each pull request, plus the exact integrated revision when closing an objective.
3. **Approved specification:** Path plus body SHA-256 and manifest SHA-256 confirmed at the tested revision.
4. **Environments:** Operating system, runtime engines, and client or CLI versions exercised.
5. **Per-criterion results:** Table mapping every in-scope criterion to the check executed, expected behavior, direct observed result, status (`PASS`, `FAIL`, `BLOCKED`, `NOT_RUN`, or `WAIVER`), exact revision tested, and concrete evidence.
6. **Host coverage:** Explicit table naming every untested client among Codex, Claude Code, Cursor, and Antigravity as `Unverified`.
7. **Defects, limits, and verdict:** Concrete defects found, verification limits, and final verdict (`PASS` or `FAIL`).

## Rejection rules

Reject any verification report immediately if any of the following holds:

- The implementation author acted as Verifier (self-verification),
- Evidence targets a stale head SHA, stale base SHA, or different revision,
- The report is incomplete or omits required criteria, fields, observations, or evidence,
- Any check was silently skipped or replaced by compilation alone.

## Strict waiver boundary

An explicit human waiver is permitted **only** for a genuinely unavailable optional observation and must name all five required fields: `criterion`, `exact revision`, `limitation`, `accepted risk`, and `expiry condition`.

- Any revision change automatically cancels the waiver.
- A waiver never counts as `PASS`.
- A waiver never covers a known failure, a required check, or a mandatory independent review.
