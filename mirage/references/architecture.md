# Architecture and contracts

## When to use

Load this reference during [Design](../procedures/design.md) when shaping data models, module boundaries, state transitions, public interfaces, or shared contracts.

## Rules

- Define core data shapes, states, and transitions explicitly before writing control flow. Prefer structures that make invalid states unrepresentable over scattered conditionals.
- Validate untrusted external data at system boundaries and trust typed internal representations inside the boundary.
- Map affected callers, downstream consumers, and indirect effects before changing a shared interface, manifest, or file layout.
- Prefer simple, reversible designs with small mutable scope. Collapse unnecessary wrappers and avoid speculative abstractions that have only one caller.
- Separate shared mutable state before serializing access to it. Make lifecycle and migration operations idempotent when retries or partial failures can occur.
- Compare at least one concrete alternative and state rollback cost for structural choices.

## Boundaries

- Keep architectural analysis grounded in observed repository files and contracts. Do not invent unverified external client or runtime guarantees.
- Never load this reference for simple code explanations that require no design decision.
