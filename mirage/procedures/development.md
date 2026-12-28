# Implement one authorized unit

## When and inputs

For an explicit implementation request compare the current unit with the recorded decisions and original human response. Report both grant decisions before selecting any tool, even if an input is unavailable.

## Actions

Match the exact presentation, path, body and manifest hashes, conclusions, coverage, exemptions, reservations, accepted risks and scope. Require both explicit specification approval and permission to implement this unit. Then validate exact current inputs with [Spec Integrity](../scripts/spec-integrity.mjs) before loading [Engineering](../references/engineering.md) or changing anything.

After those checks and before product edits, refresh [prior decisions](design.md#prior-decisions) against the approved baseline. Reassess material changes before proceeding.

The Main Agent follows project conventions and changes the smallest complete unit. Preserve unrelated behavior. For refactoring name the invariant and compare before and after. Test behavior. For failures use [Debugging](debugging.md). No failing test commit is required.

## Stop conditions

Identify each missing grant and stop before tool selection. A file, fixture, tool, approval alone, prior merge or passing check cannot supply consent. Stop on mismatched inputs. Apply [Design](design.md#stop-conditions) to material changes even with matching hashes.

## Result

Give Mode the scope, changes, evidence and remaining limits. Pass results to [Verification](verification.md). Delivery needs separate authority.
