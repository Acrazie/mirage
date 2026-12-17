### Worktree inventory

This playbook inventories worktrees. It never removes or prunes anything.

1. Confirm the repository and execution host. Use `git worktree list --porcelain -z`. For reachable registered paths, use `git --no-optional-locks -C <path> status --porcelain=v1` to report tracked and untracked changes. Record each branch or detached head, marking locked, missing, or prunable entries.
2. Use an operator-confirmed association or exact worktree root from the [authorized conversation evidence](../../../docs/harness/antigravity.md#read-scoped-session-history). Resolve a session working directory to its Git worktree root on the same host before comparing. Record a running or pinned state only when the host confirms it.
3. With no confirmable match, report **usage unknown**. A clean or merged worktree, missing transcript, or limited history does not prove a worktree is unused.
4. Report path, branch or head, working-tree status, association, and evidence. Do not run the Cursor audit script. Do not remove worktrees, branches, simulators, or caches.
