# Verify the current result

## When and inputs

Use the criteria, expected behavior, tested inputs, revision, environment, actor and observations to assess evidence.

## Actions

Map expectations to actual results. When asked only to assess an existing report, decide from the supplied evidence and stop. No role or project check is needed to reject stale proof. For project checks load [Project Verification](../references/project-verification.md) and for visual checks load [Visual Verification](../references/visual-verification.md). For independent proof require [Verifier](../roles/verifier.md) and a separate Verifier producing their own evidence on each PR and the integrated result.

For each target, the same Verifier handles risk-based diff inspection and behavioral checks under the existing mandate. Keep both in one session and report. Never add a design review or a new approval step for inspection alone.

## Stop conditions

Reject stale revisions, partial reports and the author acting as Verifier. Only a genuinely unavailable optional observation may receive a human waiver naming criterion, exact revision, limitation, risk and expiry. It expires on revision change. Never waive failures or required checks or count a waiver as a pass.

## Result

Report pass, fail, blocked, not run or explicit waiver per criterion to Mode with evidence and limits. Return failures to the Main Agent for authorized corrections and material changes to [Design](design.md).
