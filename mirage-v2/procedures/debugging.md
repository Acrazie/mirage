# Diagnose a failure

## When and inputs

Use symptoms, expected behavior, traces and reproduction limits for a diagnosis.

## Actions

Reproduce safely within scope. Isolate the cause and test a competing explanation. After two similar failures revisit the shared assumption before another attempt. Use [Diagnostics](../references/diagnostics.md) for complex diagnosis and [Performance](../references/performance.md) for performance measurements or quantitative evaluations.

## Stop conditions

Stop before unsafe reproduction or unauthorized changes. Diagnosis grants no fix. Route a requested fix through [Design](design.md) and [Development](development.md).

## Result

Return the diagnosis, evidence, uncertainty and next permitted check to Mode. When practical observe a cheap regression test fail for the expected reason during authorized work and keep it with the fix.
