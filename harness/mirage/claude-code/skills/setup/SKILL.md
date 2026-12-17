---
name: setup
description: Check mirage installation or configure its Claude Code model choices for the current project. Invoke with /mirage:setup.
disable-model-invocation: true
---

# Set up mirage in Claude Code

In Claude Code, read [the Claude Code adapter](../../docs/harness/claude-code.md) once per session before you follow this skill. It maps the Cursor names in mirage skills to Claude Code.

The plugin already provides its native agents. This skill changes only how mirage chooses models in the selected project. It does not install agents or change global settings.

1. Resolve the intended project root. For an installation check, report whether this skill loaded. If available, use `claude plugin list` to check a marketplace install. A session started with `--plugin-dir` can load the plugin without listing it as installed. Stop without writing if the user only wants an installation check.
2. Check the destination before reading it. Stop at a symlink in the project rule path or an existing target that is not a regular file. Read `<project>/.claude/rules/mirage-models.md` if present, with the [Claude Code adapter](../../docs/harness/claude-code.md#models) for precedence and defaults. Read the legacy user rule only as a fallback. Do not migrate it or copy unrelated settings.
3. Offer the session model or models the current account and `Agent` tool can use. Offer a reasoning effort only when the effective model supports it and the active `Agent` tool accepts an `effort` override. Otherwise keep the session setting and say why. On reruns, preserve entries the user did not ask to change. Support the existing mirage role keys: `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, `arena runners`, `arena cross-judge pool`, `swarm workers`, and `interrogate reviewers`.
4. Show the absolute target path, its scope, and the exact proposed text or diff. A rule is Markdown with lines such as `bug-fix: sonnet`, `swarm workers: inherit-parent`, or `arena runners: opus high, sonnet high` when the selected tool supports those values. New rules include the `# defaults: 3` marker. Ask for explicit approval of the preview. Invoking setup or selecting a model does not approve the write.
5. After approval, recheck the project root and the exact target. Again refuse symlinks, non-file targets, and hard-linked targets. If an existing rule changed since the preview, or you cannot verify the path and its contents, stop and show a new plan or give manual instructions. Edit only the approved lines in an existing rule; when creating one, do not overwrite a file that appears after approval. Do not write to the legacy user rule or elsewhere. Read back the project rule and report what changed. Start a new session before relying on the settings.
