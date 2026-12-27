# Diagnostics and root-cause analysis

## When to use

Load this reference during [Debugging](../procedures/debugging.md) when investigating complex runtime failures, execution traces, environment mismatches, or flaky behavior.

## Rules

- Reproduce the failure safely within authorized scope and capture the exact command, inputs, environment versions, exit code, and raw error output.
- Separate direct observations from prior reports and hypotheses. Isolate one variable at a time and test a competing explanation before committing to a fix.
- Trace each symptom backward to the first boundary where system state diverged from the contract.
- After two similar failed attempts sharing the same premise, stop writing fixes, write down the shared assumption explicitly, and test that assumption directly before making a third attempt.
- Check environment boundaries explicitly: working directory, temporary directory symlinks, runtime engine identity, cached artifacts, permissions, and concurrent processes.

## Boundaries

- Diagnosis alone never authorizes product edits. Route any proposed fix through [Design](../procedures/design.md) and [Development](../procedures/development.md).
- Do not load [Performance](performance.md) unless the diagnosis involves performance measurements or quantitative evaluations.
