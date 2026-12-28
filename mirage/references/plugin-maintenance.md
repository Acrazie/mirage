# Plugin maintenance and provider safety

## When to use

Load this reference from [Setup](../skills/setup/SKILL.md) only when handling duplicate or homonymous `mirage` providers or performing explicitly requested provider maintenance, deactivation, or rollback.

## Pre-read confinement

1. Confirm the intended project root before inspecting project files.
2. Before reading any candidate configuration file (project-local or global), canonicalize the authorized root (confirmed project root or relevant global config root) and validate every path component from that root to the target.
3. Refuse without reading any symlink in any parent component or at the target, any path escaping the authorized root, any non-regular file (directory, FIFO, socket, device), or any file with multiple hard links (`nlink > 1`). Report every refused path explicitly.

## Explicit exclusions

Plugin maintenance never configures per-role model budgets, model tiers, or model panels; never downloads remote documentation or packages; and never globally purges client caches.

## On-request provider maintenance

Execute plugin provider maintenance only when the user explicitly requests it.

1. **Provider ownership and homonym protection.** Before any installation, deactivation, or rollback write, verify that the owning repository of every `mirage` provider in the targeted scope is `Acrazie/mirage`. If another repository owns a homonymous `mirage` provider or ownership is uncertain, stop immediately with zero writes, even if that copy appears recoverable. Never disable or replace a third-party homonym, and never globally purge caches.
2. **Duplicate-provider suspension and switchover safety.** Identify the active provider and its scope and preserve relevant settings. If duplicate `mirage` providers exist initially, suspend switchover until authorized and verified resolution; never activate two competing providers simultaneously. Before any deactivation, verify that a previous working source can be recovered without relying on cache retention. Prefer native atomic replacement; otherwise confirm the old copy is inactive before activating the new one. For rollback, confirm the new provider is inactive first. At the first uncertain state or recovery failure, preserve all other settings and suspend writes without blind reactivation.
3. **Pre-read and pre-write path confinement.** Canonicalize the authorized root and validate every path component leading to each target. Refuse and abort with zero writes on any symlink in any parent component or target, any path escaping the authorized root, any non-regular file, or any file with `nlink > 1`.
4. **Preview and explicit approval.** Present the exact absolute path, scope, impact, exact diff or full content of every candidate change or removal, and its observed identity (device, inode, and SHA-256). Require explicit human approval of that exact preview. Invoking `Setup` or giving a general maintenance request does not approve any write.
5. **Pre-write identity and hash re-verification.** Immediately after approval and before acting, re-verify root confinement, every path component, non-symlink, regular-file, and `nlink == 1` invariants, plus exact file identity and content SHA-256. If anything changed, disappeared, was substituted (even with identical content under a different identity), or confinement cannot be guaranteed throughout the operation, abort with zero writes and report the block.
6. **Preservation guarantee.** Leave user customizations, third-party files, user-owned formal verification assets, and unrecognized configurations untouched.
