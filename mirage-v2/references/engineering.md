# Engineering practices

## When to use

Load this reference during [Development](../procedures/development.md) when making implementation, refactoring, testing, or code-quality decisions inside approved scope.

## Rules

- Make the smallest complete change that satisfies the approved contract. Follow existing repository conventions, tooling, and naming rather than inventing parallel patterns.
- Fix root causes instead of masking failures with arbitrary sleeps, blind retries, guards for impossible states, or lint and type suppressions.
- Remove obsolete workarounds that your change directly replaces. Report unrelated workarounds without widening scope.
- Test observable behavior that callers rely on so tests fail when behavior breaks and stay green across internal refactors.
- Reproduce bugs with a cheap local test when practical, confirm the test fails for the expected reason, and keep the regression test with the fix. Do not force a failing-test commit.
- Write minimal comments by default. Keep comments to license headers, public API contracts, and external constraints that code alone cannot express.
- For refactoring, state the invariant preserved before editing and verify identical observable behavior before and after.

## Boundaries

- Do not cite historical principle names in routine replies unless the user explicitly asks why a rule applies.
- Do not expand implementation beyond explicitly approved and authorized scope.
