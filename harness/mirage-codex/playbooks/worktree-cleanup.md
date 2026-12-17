### Worktree inventory

This Codex playbook reports worktree usage. It never removes or prunes anything.

1. Confirm the repository and execution host. List registered paths with `git worktree list --porcelain -z`. Read the branch or detached head, lock, and prunable state from that output. For reachable worktrees, use `git --no-optional-locks -C <path> status --porcelain=v1` to report tracked and untracked changes.
2. Ask the host for worktree attachments or for chats within the authorized project. Use a matching attachment or an exact worktree root on the same host as evidence of association. A chat's working directory can be a subdirectory. Resolve it to its Git worktree root before comparing. Record pinned or running associations only when the host reports them.
3. Mark each worktree **associated** when the host confirms a match, or **usage unknown** otherwise. Missing results, limited pages, a clean Git status, or a merged branch never prove a worktree is unused. Mark missing or inaccessible paths separately and keep the Git and chat evidence distinct.
4. Return the path, branch or head, working-tree status, association, and evidence for each entry. Do not use the Cursor transcript audit script. Do not remove worktrees, branches, simulators, or caches.
