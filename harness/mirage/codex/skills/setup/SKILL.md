---
name: setup
description: Guide Codex users through installing or updating project-local Mirage agent roles and choosing their model and reasoning settings. Invoke explicitly with $mirage:setup.
---

In Codex, read [the Codex adapter](../../docs/harness/codex.md) once per session before you follow this skill. It maps the Cursor names in mirage skills to the capabilities available in Codex.

# Set up Mirage in Codex

Keep this workflow in the selected project's `.codex/agents/` directory. Do not write to the user's Codex home, Cursor settings, or a parallel Mirage configuration file.

For an installation check only, report which setup file loaded. Use `codex plugin marketplace list` to identify sources. Check `codex plugin list --marketplace mirage` and, if registered, `codex plugin list --marketplace mirage-local`. Distinguish installed from enabled. A legacy copy alone does not confirm the new installation. Report conflicting providers, unexpected sources or unavailable evidence instead of guessing. Stop here without running role tools, asking configuration questions or changing settings.

1. For role configuration, identify the intended, trusted project root. Confirm it in the plan.
2. Run the [installer](scripts/setup-roles.py) without `--confirm` to read current settings. Use Python 3.11 or later on macOS or Linux with a filesystem that supports hard links. Pass the canonical project root with `--project`. On other hosts, show the [manual setup](../../docs/harness/codex.md#install-roles-manually). If the helper reports an unmanaged or edited role, a symlink, or another conflict, stop rather than replacing that path. Codex can discover roles through symlinks. The helper does not follow them and refuses setup if it cannot rule out a conflicting declaration.
3. Offer the session default for new roles. Offer a default reasoning effort, as a budget choice, only if the active account and effective models support it. Use a current account or runtime capability source. A bundled or cached list from `codex debug models` alone does not establish access. When you cannot verify a choice, offer inheritance instead. On a rerun, keep existing settings unless the user specifically asks to reset or change them.
4. Let the user override the model and effort for each of the [four Codex roles](../../docs/harness/codex.md#install-codex-agent-roles). Omit unchanged settings from the request. Use JSON `null` to clear a setting and inherit it. If the user picks a default effort for new roles, expand it to those roles only, unless the user explicitly includes an existing role. Validate each proposed model and effort for the effective role model. Do not promise another provider's model or a cross-vendor review.
5. Run the helper again with the final `--request` and no `--confirm`. Show the exact project, files to create or update, and old and new model and effort for every affected role. Name inheritance clearly. Ask for explicit approval of that plan after showing it. Do not treat the initial setup request, a budget selection, or a general approval as confirmation.
6. Only after approval, run the same command with the returned plan hash in `--confirm`. Do not edit project roles while apply is running. If apply fails, inspect a fresh plan before taking further action. Each role file is written atomically, not the group. If files changed or the plan hash no longer matches, show a fresh plan and ask again. Re-run the installer without confirmation to verify no further changes are planned. Report what changed and explain that role availability depends on the spawn tool in the next session.

## Installer request

Pass a JSON object in one argument to `--request`. It can contain:

- `roles`: An object keyed by role name. Each value contains only the requested `model` or `model_reasoning_effort` changes.
- `verified_models`: An object mapping models verified for this account or runtime to the effort values verified for each. An empty effort list verifies only access to the named model.
- `session_model`: The observed current model, only needed to validate a role effort when that role inherits its model.

Omit unverified models and effort levels from the request. The helper validates the plan against the evidence you supply. It does not contact a provider or prove that your evidence is current.
