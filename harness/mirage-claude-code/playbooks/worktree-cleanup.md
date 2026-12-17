### Worktree inventory

This Claude Code playbook reports worktree usage. It never removes or prunes anything.

1. Confirm the repository and execution host. List registered paths with `git worktree list --porcelain -z`. For reachable worktrees, use `git --no-optional-locks -C <path> status --porcelain=v1` to report tracked and untracked changes. Record the branch or detached head, and mark locked, missing, or prunable entries.
2. Use a user-confirmed association or exact worktree root from the [authorized Claude Code session evidence](../../../docs/harness/claude-code.md#read-claude-code-history). Resolve a session working directory to its Git worktree root on the same host before comparing. Record a running or pinned state only when the host confirms it.
3. With no confirmable match, report **usage unknown**. A clean or merged worktree, missing transcript, or limited history does not prove a worktree is unused.
4. Report the path, branch or head, working-tree status, association, and supporting evidence. Do not run the Cursor transcript audit script. Do not remove worktrees, branches, simulators, or caches.
