### Session pickup

Reconstruct where the prior chat stopped. This playbook does not continue the work.

1. Use the [Codex history procedure](../../../docs/harness/codex.md#read-codex-chat-history). Start with the chat ID or link the user supplied. If none is supplied, use only history that the host can scope to the requested project. Ask for the prior chat link or a handoff note if the source remains ambiguous.
2. Read the goal, decisions, pending work, and evidence pointers. Label each claim as a prior report, direct evidence, or unknown. A truncated tool output can support only what it shows.
3. Check live state in the intended repository and worktree. Read the current branch, dirty files, and relevant commits and diffs. For PR or CI claims that affect the resume point, check the forge if available. If the current checkout does not match the prior worktree, name the mismatch. Do not switch worktrees, modify files, or replay completed work during pickup.
4. Report what is already verified, what is still pending, and the next concrete action. Preserve unresolved approvals and constraints. Hand off to the matching playbook only when the user has authorized the next action.
