### Session pickup

Reconstruct where the prior session stopped. This playbook does not continue the work.

1. Use the [Claude Code history procedure](../../../docs/harness/claude-code.md#read-claude-code-history). Start with the transcript or handoff the user named. When no source can be confirmed within the authorized project, ask for a project-scoped transcript or handoff note.
2. Read the goal, decisions, pending work, and evidence pointers. Separate prior reports, direct evidence, and unknowns. A truncated tool result can support only what it shows.
3. Check live state in the intended repository and worktree. Read the current branch, dirty files, relevant commits, and diffs. Check PR or CI claims that affect the resume point with an authorized forge tool, if available. Name a checkout mismatch instead of switching worktrees, editing files, or replaying completed work.
4. Report what is already verified, what is pending, and the next concrete action. Keep unresolved approvals and constraints. Hand off to the matching playbook only when the user has authorized the next action.
