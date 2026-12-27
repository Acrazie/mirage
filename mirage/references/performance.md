# Performance measurements and quantitative evaluations

## When to use

Load this reference **only** when the request involves performance measurements, benchmarking, latency or throughput analysis, or quantitative evaluations. Never load this reference for routine code questions, general design discussions, or non-performance changes.

## Rules

- Define the exact workload, input size, hardware and runtime environment, baseline revision, and candidate revision before measuring.
- Account for warm-up, cold versus warm caches, background load, and sample variance across repeated runs. Report distribution and run count rather than a single lucky timing.
- Identify what physically limits the measured number (CPU, memory, disk I/O, network, serialization, process startup, or lock contention).
- Rule out measuring the wrong work: verify that caching, dead-code elimination, mocked paths, or startup overhead did not distort the comparison.
- State every uncontrolled variable and measurement limit alongside the reported numbers.

## Boundaries

- Never claim a speedup, regression, or quantitative improvement without reproducible baseline and candidate measurements on the real workload.
- Do not invoke this measurement protocol when no quantitative evaluation or performance claim is requested.
