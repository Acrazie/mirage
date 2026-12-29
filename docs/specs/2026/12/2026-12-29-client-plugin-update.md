# Mirage — Client Plugin Update Workflow and Helper

**Status:** Proposed for human approval. Implementation requires a separate explicit authorization.

**Base:** `main` at `a830502edabbcb15f390be8fead03b64775b3911` (Mirage 2.3.0 release).

## Problem

1. [docs/01-install.md](../../../01-install.md) gives only generic update wording and an inaccurate Antigravity section ("Add `Acrazie/mirage` in Antigravity Plugins Manager"; the only occurrence across `README.md`, `docs/`, and `mirage/`). Users need accurate install and update commands for each supported client.
2. Maintainers and users running multiple local CLIs (`agy`, `codex`, `claude`) have no single repository-owned command to update all installed Mirage providers safely with ownership/homonym checks, duplicate-provider refusal, and before/after version reporting.
3. Users need clear expectations on which channels support automatic updates (Claude Code opt-in marketplace auto-update; official Antigravity and Cursor marketplaces once listed) versus manual native CLI refresh.

## Prior decisions

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2 Distribution](2026-12-25-mirage-2-distribution.md) | Single-source `mirage/` package, ownership/homonym and duplicate-provider safety gates, and external hosted marketplace submission outside in-repo code. | Preserved | The update helper enforces `Acrazie/mirage` ownership and duplicate-provider refusal before mutating any client, and external marketplace submission remains a separate manual maintainer action. |
| [Cutover and release](2026-12-27-mirage-2-cutover-release.md) | Originally 30 files in `mirage/` at `2.0.0` (`AC-27.1`, now 36 files at `2.3.0`), 2-lockfile Bun steady state (`AC-30.8.1`), and zero new JS dependencies. | Preserved | Zero changes under `mirage/` (remains 36 files at `2.3.0`) and zero new dependencies or lockfiles; `scripts/update-mirage.mjs` uses Node built-ins only. |
| [Simplify and Update Documentation](2026-12-28-simplify-documentation.md) | 9-page `docs/` suite, 9 SVG diagrams, 4-client coverage, and version-neutral prose. | Extended | Preserves the 9-page layout, diagrams, and version-neutral prose while expanding [docs/01-install.md](../../../01-install.md) with accurate per-client update instructions and the optional single-command CLI helper. |
| [Repo Setup and Retro](2026-12-28-repo-setup-and-retro.md) | Keep [mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md) and [mirage/references/plugin-maintenance.md](../../../../mirage/references/plugin-maintenance.md) free of remote documentation or package downloads. | Preserved | The update helper lives outside `mirage/` as `scripts/update-mirage.mjs`, invoked explicitly by humans from a local checkout; `setup` continues to perform zero remote downloads. |
| [Specification language and prior decisions](2026-12-28-specification-language-and-prior-decisions.md) | Plain-English specifications with explicit prior-decision dispositions while keeping user dialogue in the user's language. | Preserved | This specification is written in plain English with explicit prior-decision dispositions; user dialogue stays in French. |

## Empirical design evidence

### Empirically executed locally

- **Disposable isolated-`HOME` Antigravity probe:** Using `HOME=$(mktemp -d /tmp/mirage-agy-probe.XXXXXX)` (outside the repository), running `agy plugin install https://github.com/Acrazie/mirage/tree/main/mirage` exited `0`, installed `mirage` `2.3.0` with all 5 skills (`help`, `mode`, `retro`, `setup`, `shape`) into `$HOME/.gemini/config/plugins/mirage`, and reported `"source": "antigravity"`. Immediately re-running the identical command exited `0` with `(replaced existing installation)` and `agy plugin list --json` showed one `mirage` entry at `2.3.0`.
- **Antigravity strict validation:** `agy plugin validate --strict --json mirage` exited `0` with `0` errors, `0` warnings, `skills: 5`, and one informational note about the Agent Plugins 1.0.0 `$schema`.
- **Observed CLI JSON entries:**
  - `agy plugin list --json`: JSON array of `{ name, enabled, version, source, path, skills }`; live `mirage` entry has `"source": "antigravity"`, `"version": "2.3.0"`, `"path": "/Users/acrazie/.gemini/config/plugins/mirage"`.
  - `codex plugin marketplace list --json`: `{ marketplaces: [{ name, root, marketplaceSource: { sourceType, source } }] }`; live `mirage` marketplace has `sourceType: "git"` and `source: "https://github.com/Acrazie/mirage.git"`.
  - `codex plugin list --json`: `{ installed: [{ pluginId, name, marketplaceName, version, installed, enabled, source, marketplaceSource, installPolicy, authPolicy }] }`; live `mirage` entry has `pluginId: "mirage@mirage"`, `marketplaceName: "mirage"`, `installed: true`, `version: "2.3.0"`, `marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" }`.
  - `claude plugin marketplace list --json`: JSON array of `{ name, source, repo, installLocation }`; live `mirage` entry has `source: "github"`, `repo: "Acrazie/mirage"`.
  - `claude plugin list --json`: JSON array of `{ id, version, scope, enabled, installPath }`; live `mirage@mirage` entry has `scope: "user"`, `version: "2.0.0"`.

### Subcommand `--help` inspected (not re-executed on real profiles)

- `agy plugin`: `list`, `import`, `install`, `uninstall`, `enable`, `disable`, `validate`, `help` (no `update` subcommand).
- `codex plugin marketplace upgrade [OPTIONS] [MARKETPLACE_NAME]`: refreshes configured Git marketplace snapshots (positional `MARKETPLACE_NAME` optional; omitting upgrades all).
- `codex plugin add [OPTIONS] <PLUGIN[@MARKETPLACE]>`: accepts `PLUGIN@MARKETPLACE` (previously observed on this machine upgrading `mirage@mirage` from `2.1.0` to `2.3.0` during installation; idempotency across unrelated Codex versions not separately isolated in a disposable profile).
- `claude plugin marketplace update [options] [name]`: updates named marketplace from its source (positional `name` optional; omitting updates all).
- `claude plugin update [options] <plugin>`: updates plugin to latest version (supports `-s, --scope <scope>` with `user`, `project`, `local`, `managed`; default auto-detect).

### Unverified limits

- **Claude Code `marketplace update` + `plugin update --scope`:** Subcommand `--help` was inspected locally, but live execution against a disposable Claude profile has **not** been executed in this session. Mark as **subcommand-help verified / pending live execution** until tested.
- **Cursor:** Native update behavior (re-import/refresh on personal GitHub URLs and auto-refresh on Team/Official marketplaces) is documented by Cursor but **unverified locally** in this environment.
- **External marketplaces:** Live submission to the Antigravity Partner Marketplace and Cursor Official Marketplace is **outside this specification** and unverified.
- **Automated tests:** Repository tests run offline with POSIX fake executable shims (no `git` or network inside `repoChecks`).

## Scope and exact changes

### 1. Documentation: [docs/01-install.md](../../../01-install.md)

Keep the 9-page layout and concise tone. Update the four client sections and the update section, labeling commands accurately:

- **Codex:**
  - Install: `codex plugin marketplace add https://github.com/Acrazie/mirage.git` and `codex plugin add mirage@mirage` (or `/plugins add Acrazie/mirage` and `/plugins install mirage@mirage` inside Codex).
  - Update: `codex plugin marketplace upgrade mirage && codex plugin add mirage@mirage`, then start a fresh session (previously observed on this machine upgrading `mirage@mirage` from `2.1.0` to `2.3.0`; idempotency not separately isolated in a disposable profile). Note that third-party Git marketplaces do not auto-update.
- **Claude Code:**
  - Install: `/plugin marketplace add Acrazie/mirage` and `/plugin install mirage@mirage`.
  - Update (documented by Claude Code CLI `--help` / vendor docs): one-time opt-in auto-update via `/plugin` -> **Marketplaces** -> `mirage` -> enable **Auto-update** (applied on the next session or `/reload-plugins`), plus manual CLI update `claude plugin marketplace update mirage && claude plugin update mirage@mirage` (pass `--scope user`, `project`, or `local` if needed).
- **Antigravity:**
  - Replace the inaccurate "Add `Acrazie/mirage` in Antigravity Plugins Manager" text with the locally tested single-command CLI install and update: `agy plugin install https://github.com/Acrazie/mirage/tree/main/mirage`. Re-running replaces the existing installation cleanly; start a fresh session. Note that automatic updates apply only if Mirage is published to the official Antigravity Marketplace.
- **Cursor:**
  - Keep `https://github.com/Acrazie/mirage` install guidance and state documented update behavior plainly: personal direct GitHub installs may stay pinned to the initial commit and require re-importing or refreshing; automatic updates require Cursor Team Marketplace auto-refresh or an official Cursor Marketplace listing (unverified locally).
- **Update all installed CLIs at once:**
  - Add a short subsection documenting `bun run update:clients` (or `node scripts/update-mirage.mjs`) from a local repository checkout, with flags `--dry-run`, `--client <antigravity|codex|claude>`, `--ref <git-ref>` (Antigravity only), and `--json`. Note that it updates only already-installed Mirage providers, refuses foreign homonyms and duplicates, never runs inside the plugin itself, and requires a fresh session afterward.

### 2. Helper script: `scripts/update-mirage.mjs`

Create a zero-dependency executable ESM script (`#!/usr/bin/env node`, mode `0755`) outside `mirage/`, compatible with Node 24/26 and Bun 1.5.0.

Unlike agent-run maintenance in [mirage/references/plugin-maintenance.md](../../../../mirage/references/plugin-maintenance.md) (which requires a preview and second approval step), `scripts/update-mirage.mjs` is an explicit human-invoked CLI that relies on native client replacement; users wanting a read-only preview pass `--dry-run`.

- **CLI flags** (parsed strictly with `node:util` `parseArgs`, `allowPositionals: false`):
  - `--client <name>`: repeatable or comma-separated subset of `antigravity`, `codex`, `claude`; deduplicated in canonical order (`antigravity`, `codex`, `claude`). Reject empty string `""`, trailing/leading/consecutive commas (e.g., `--client codex,`), and unknown names. Default: all three.
  - `--dry-run`: run read-only inspection and ownership/duplicate checks only; report planned update commands with zero mutating calls.
  - `--ref <git-ref>`: **Antigravity-only** Git ref interpolated into `https://github.com/Acrazie/mirage/tree/<ref>/mirage`. Default: `main`. Parse with `multiple: true` and reject `length > 1` (Node's default `multiple: false` silently keeps only the last flag), empty string `""`, leading/trailing `/`, `//`, `..`, any segment starting with `.`, any segment ending with `.` or `.lock`, and require `/^[A-Za-z0-9._/-]+$/`. Syntax and multiplicity are always validated at parse time (exiting `2` on invalid values); when `antigravity` is not in the selected clients, applying `--ref` is skipped and JSON output sets `antigravityRef: null`.
  - `--json`: emit one structured JSON report on stdout instead of the human summary.
  - `--help`, `-h`: print concise usage text (noting `--ref` applies only to Antigravity) and exit `0`.
  - Any unknown flag, invalid `--client`, missing flag value, unexpected positional argument, or invalid `--ref` exits `2` with zero client invocations.
- **Executable discovery and safe subprocess execution:**
  - Resolve `agy`, `codex`, and `claude` from `PATH`, with deterministic test overrides via `MIRAGE_AGY_BIN`, `MIRAGE_CODEX_BIN`, and `MIRAGE_CLAUDE_BIN`.
  - Use `Object.hasOwn(process.env, envKey)`: when defined (even as an empty string `""`), use that exact path and never fall back to `PATH`. Require the resolved path to exist, be a regular file (`statSync(p).isFile()` — rejecting directories that pass `X_OK` on POSIX), and be executable (`accessSync(p, X_OK)`); otherwise treat that CLI as missing.
  - Execute every subprocess strictly with `execFileSync` using an argv array (`shell: false`, `stdio: ["ignore", "pipe", "pipe"]`, bounded timeout `120_000` ms, UTF-8 encoding). Never build shell command strings and never allow interactive prompts to hang.
- **Installed-only behavior, missing CLI, and continuation semantics:**
  - Never perform unsolicited installs when Mirage is absent on a client: report `skipped_not_installed`.
  - Note: native update/install/add commands may re-enable a previously disabled installed plugin; `scripts/update-mirage.mjs` targets all verified installed `mirage` providers regardless of `enabled`.
  - If a CLI binary is unavailable: in default auto-detect mode (no `--client` flag), report `skipped_missing_cli` (non-fatal, exit `0`); when explicitly selected via `--client <name>`, report `skipped_missing_cli` and exit `1`.
  - When targeting multiple clients, continue inspecting/updating remaining clients after one client returns `blocked_ownership`, `blocked_duplicate`, or `error`; return exit code `1` overall if any client failed or was blocked.
- **Shared strict validators:**
  - `isSafeMarketplaceName(name)`: require `typeof name === "string"`, `name !== "."`, `name !== ".."`, `/^[A-Za-z0-9._-]+$/`, and `!name.startsWith("-")`. This prevents child CLIs from parsing a marketplace name as a flag (e.g., `--all`, `--remove`). Fail closed with `blocked_ownership` and zero mutations on rejection.
  - `normalizeRepository(value)`: accept either `owner/repo` shorthand (`Acrazie/mirage`, case-insensitive) or an `https://` URL (`new URL(...)`) with exact lowercase hostname `github.com` (no trailing dot), empty `port`, empty `username`/`password`/`search`/`hash`, and pathname matching `/^\/acrazie\/mirage(?:\.git|\/)?$/i` (allowing optional `.git` or a single trailing `/`, rejecting `.git/`). Reject `http://`, non-default ports, SSH forms (`git@github.com:...`), credentials, queries, fragments, extra path segments, or non-string values (for object `{ url }`, read `url` string only). Return `"acrazie/mirage"` strictly on match, otherwise `null`.
  - `verifyConfinedPluginDir(authorizedRoot, entryPath)` and `readConfinedPluginManifest(authorizedRoot, entryPath)`:
    1. Validate `authorizedRoot` with `lstatSync` (must exist, be a directory, and not be a symlink), then compute `canonicalRoot = realpathSync(authorizedRoot)` and `lexicalRoot = path.resolve(authorizedRoot)`.
    2. Before any `path.join` normalization, validate raw `entryPath`: require `typeof entryPath === "string"`, `entryPath.length > 0`, `path.isAbsolute(entryPath)`, no raw `"."` or `".."` segments, and no interior empty segments (e.g., `<root>//mirage`) when split on `path.sep` after dropping the leading root separator and an optional single trailing separator. This rejects `..`-inside-`authorizedRoot` escapes such as `<root>/mirage/..` before normalization can erase them.
    3. Compute containment strictly via `path.relative(candidateRoot, entryPath)` (never string `.startsWith(candidateRoot)`) against `lexicalRoot` and `canonicalRoot` so sibling paths like `<root>-evil/mirage` cannot match and macOS symlinked ancestors strictly above `authorizedRoot` (such as `/var -> /private/var` or `/tmp -> /private/tmp`) do not cause false rejections, without calling `realpathSync` on `entryPath`. Require the resulting relative path to satisfy `rel.length > 0 && !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep)`.
    4. Walk every relative segment anchored at `canonicalRoot` with non-following `lstatSync`: each segment (including the final `entryPath` directory itself) must exist, be a directory, and not be a symlink.
    5. To read `plugin.json` inside that validated directory, open `path.join(canonicalEntryPath, "plugin.json")` with `fs.openSync(manifestPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | (fs.constants.O_NONBLOCK ?? 0))` (preventing indefinite hangs on POSIX FIFOs/named pipes) and verify via `fs.fstatSync(fd)` that it is a regular file (`isFile()`) with `nlink === 1` before reading UTF-8 content from the descriptor (eliminating the `lstatSync`-to-`readFileSync` TOCTOU window). Close the descriptor in `finally`. Any failure yields `blocked_ownership`.
- **Fail-closed ownership, homonym, and duplicate-provider gates (per client):**
  - **Antigravity (`agy`):**
    1. Run `agy plugin list --json` and require a valid JSON array. Unparseable or non-array output yields `error` with zero mutations.
    2. Filter entries where `entry?.name === "mirage"`.
    3. `0` matches -> `skipped_not_installed`.
    4. `> 1` matches -> `blocked_duplicate` (zero mutations).
    5. `1` match -> require `entry.source === "antigravity"` (any other or missing value yields `blocked_ownership`; note this verifies the installer channel as defense-in-depth, while `plugin.json` `repository` remains the primary ownership proof). Resolve `authorizedRoot`: if `Object.hasOwn(process.env, "MIRAGE_AGY_PLUGINS_ROOT")`, use that exact value (so an empty string fails closed with `blocked_ownership` instead of falling back); otherwise use `path.join(os.homedir(), ".gemini", "config", "plugins")`. Validate `entry.path` and read `plugin.json` with `readConfinedPluginManifest(authorizedRoot, entry.path)`. Parse `plugin.json` and require `repository` (string or `repository.url`) to normalize to `"acrazie/mirage"`. Any failure yields `blocked_ownership` (zero mutations).
    6. Record `beforeVersion` from `entry.version` (falling back to `plugin.json` `version`). If both exist and disagree, record the mismatch note in `message` without blocking the update once ownership is verified.
    7. Planned command: `agy plugin install https://github.com/Acrazie/mirage/tree/<ref>/mirage`.
    8. On `--dry-run`, return `dry_run` with planned command. Otherwise execute the planned command, re-run `agy plugin list --json`, and require a valid JSON array containing exactly one `mirage` entry with `entry.source === "antigravity"` (otherwise yield `error`, exit `1`). Record `afterVersion` and status `updated`.
  - **Codex (`codex`):**
    1. Run `codex plugin marketplace list --json` (require `{ marketplaces: Array }`) and `codex plugin list --json` (require `{ installed: Array }`). Invalid JSON or wrong shape yields `error` with zero mutations.
    2. For every entry in `installed`: if `entry?.pluginId !== undefined && typeof entry.pluginId !== "string"` or `entry?.name !== undefined && typeof entry.name !== "string"`, yield `error`. Identify candidate entries where `entry?.name === "mirage"` or `(typeof entry?.pluginId === "string" && entry.pluginId.startsWith("mirage@"))`. For each candidate entry, require `typeof entry.installed === "boolean"` (missing/`undefined` or non-boolean `installed` yields `error` with zero mutations — never fail open). Ignore candidates with `entry.installed === false`; keep candidates with `entry.installed === true` as `miragePlugins`.
    3. Identify `mirageMarketplaces`: marketplaces where `name === "mirage"` or whose `marketplaceSource?.source` normalizes to `"acrazie/mirage"`.
    4. For every marketplace named `"mirage"`, require `marketplaceSource?.sourceType === "git"`, `normalizeRepository(marketplaceSource?.source) === "acrazie/mirage"`, and `isSafeMarketplaceName(name)`; otherwise yield `blocked_ownership` (even when `miragePlugins.length === 0`, refusing hijacked homonym marketplaces).
    5. For every entry in `miragePlugins`, require `isSafeMarketplaceName(entry.marketplaceName)`, (when `entry.pluginId` is present) `entry.pluginId === \`mirage@\${entry.marketplaceName}\``, a matching marketplace in `mirageMarketplaces` whose `name === entry.marketplaceName` and whose `marketplaceSource` passes step 4, and (when `entry.marketplaceSource` is present on the plugin entry) `entry.marketplaceSource.sourceType === "git"` and `normalizeRepository(entry.marketplaceSource.source) === "acrazie/mirage"`; otherwise yield `blocked_ownership`.
    6. If `miragePlugins.length > 1` or more than one marketplace normalizes to `"acrazie/mirage"` -> `blocked_duplicate` (zero mutations).
    7. If `miragePlugins.length === 0` -> `skipped_not_installed`.
    8. Target `marketplaceName` is `miragePlugins[0].marketplaceName` (verified in step 5). Record `beforeVersion` from `miragePlugins[0].version`.
    9. Planned commands: `codex plugin marketplace upgrade <marketplaceName>`, then `codex plugin add mirage@<marketplaceName>`.
    10. On `--dry-run`, return `dry_run` with planned commands. Otherwise execute both commands sequentially, re-run `codex plugin list --json`, and reuse step 2's strict candidate validation (rejecting non-string `pluginId`/`name` and missing/non-boolean `installed`) to require a valid shape containing exactly one installed `mirage` entry for `<marketplaceName>` with `installed === true` (otherwise yield `error`, exit `1`). Record `afterVersion` and status `updated`.
  - **Claude Code (`claude`):**
    1. Run `claude plugin marketplace list --json` (require JSON array) and `claude plugin list --json` (require JSON array). Invalid JSON or wrong shape yields `error` with zero mutations.
    2. For every entry in `claude plugin list --json`: if `entry?.id !== undefined && typeof entry.id !== "string"`, yield `error`. Identify `miragePlugins`: entries where `entry?.id === "mirage"` or `(typeof entry?.id === "string" && entry.id.startsWith("mirage@"))`.
    3. Identify `mirageMarketplaces`: marketplaces where `name === "mirage"` or whose `repo` normalizes to `"acrazie/mirage"`.
    4. For every marketplace named `"mirage"`, require `source === "github"`, `normalizeRepository(repo) === "acrazie/mirage"`, and `isSafeMarketplaceName(name)`; otherwise yield `blocked_ownership`.
    5. For every entry in `miragePlugins`, extract the marketplace segment after `@`, require `isSafeMarketplaceName(marketplaceName)`, require a matching marketplace in `mirageMarketplaces` with `source === "github"` and `normalizeRepository(repo) === "acrazie/mirage"`, and require `entry.scope` to be `"user"`, `"project"`, or `"local"` (refuse `"managed"` or unknown scope with `blocked_ownership`). Otherwise yield `blocked_ownership`. (Note: `project` and `local` scopes are cwd-dependent.)
    6. If `miragePlugins.length > 1` or more than one marketplace normalizes to `"acrazie/mirage"` -> `blocked_duplicate` (zero mutations).
    7. If `miragePlugins.length === 0` -> `skipped_not_installed`.
    8. Target `marketplaceName` and `scope` come from the verified `miragePlugins[0]` entry. Record `beforeVersion` from `miragePlugins[0].version`.
    9. Planned commands: `claude plugin marketplace update <marketplaceName>`, then `claude plugin update --scope <scope> mirage@<marketplaceName>`.
    10. On `--dry-run`, return `dry_run` with planned commands. Otherwise execute both commands sequentially, re-run `claude plugin list --json`, and require a valid JSON array containing exactly one matching `mirage@<marketplaceName>` entry with `entry.scope === scope` (otherwise yield `error`, exit `1`). Record `afterVersion` and status `updated`.
- **Unrelated entries:** Unrelated plugins and marketplaces (such as `openai-curated`, `claude-plugins-official`, `context7`) are ignored completely.
- **Exit codes:**
  - `0`: every targeted client ended in `updated`, `dry_run`, `skipped_not_installed`, or (in auto-detect mode only) `skipped_missing_cli`.
  - `1`: any client ended in `blocked_ownership`, `blocked_duplicate`, `error`, or (when explicitly requested via `--client`) `skipped_missing_cli`.
  - `2`: invalid CLI arguments.
- **Output format:**
  - Human mode: one compact status line per client showing client name, status, `beforeVersion -> afterVersion` (or reason / planned commands in `--dry-run`), plus a final reminder to open a fresh session in updated clients.
  - `--json` mode: `{ ok, dryRun, antigravityRef, results: [{ client, status, beforeVersion, afterVersion, plannedCommands, message }] }` where `antigravityRef` is the validated `<ref>` when `antigravity` is targeted and `null` otherwise.

### 3. [package.json](../../../../package.json)

Add one script entry without changing `engines`, `devDependencies`, or any lockfile:

- `"update:clients": "node scripts/update-mirage.mjs"`

### 4. Tests and suite inventory

- Create `scripts/check-update-mirage.test.mjs` using `node:test`, `node:assert/strict`, `node:fs`, `node:os`, `node:path`, and `node:child_process`. Keep it 100% offline, independent of `git`, and independent of real user profiles using temp directories and portable POSIX `#!/bin/sh` (or `process.execPath` wrapper) fake shims with mode `0o755` injected via `MIRAGE_AGY_BIN`, `MIRAGE_CODEX_BIN`, `MIRAGE_CLAUDE_BIN`, and `MIRAGE_AGY_PLUGINS_ROOT`.
- Register `scripts/check-update-mirage.test.mjs` in [scripts/test-suite-inventory.json](../../../../scripts/test-suite-inventory.json) under `sets.repo`.
- Update [scripts/check-docs-v2.test.mjs](../../../../scripts/check-docs-v2.test.mjs) to assert that [docs/01-install.md](../../../01-install.md) documents:
  - Codex update command (`codex plugin marketplace upgrade mirage` and `codex plugin add mirage@mirage`),
  - Claude Code Auto-update and manual commands (`claude plugin marketplace update mirage` and `claude plugin update mirage@mirage`),
  - Antigravity single-command install/update (`agy plugin install https://github.com/Acrazie/mirage/tree/main/mirage`) and absence of the inaccurate `"Antigravity Plugins Manager"` wording,
  - Cursor update behavior note (pinned personal GitHub install vs Team/Official auto-update),
  - Local helper invocation (`bun run update:clients`).

## Exclusions and external marketplace follow-up

- **Zero edits under `mirage/`:** All 36 files under `mirage/`, version `2.3.0`, [mirage/plugin.json](../../../../mirage/plugin.json), [mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md), and [mirage/references/plugin-maintenance.md](../../../../mirage/references/plugin-maintenance.md) remain untouched.
- **No GitHub Release `.zip` workflow:** Unnecessary because `agy plugin install https://github.com/Acrazie/mirage/tree/main/mirage` works natively and cleanly replaces an existing installation.
- **No `setup` remote package downloads or version check:** `setup` continues to perform zero remote downloads or version checks.
- **External Marketplace submissions (manual maintainer track):**
  - Antigravity Partner Marketplace and Cursor Official Marketplace are the only channels that give external users fully automatic updates on those clients.
  - Current readiness: `agy plugin validate --strict mirage` passes with `0` errors and `0` warnings. Adding optional intake metadata (such as `displayName` or `suggestedPrompts` in [mirage/plugin.json](../../../../mirage/plugin.json)) would require a separate specification and plugin release if requested during submission review.

## Acceptance criteria

| ID | Verification and distinguishing scenario | Counterexample |
| --- | --- | --- |
| `CPU-01` | Run `scripts/update-mirage.mjs` (both human and `--json` modes) against fake `agy`, `codex`, and `claude` shims starting at `2.1.0` and updating to `2.3.0`: (a) exits `0`, runs each client's exact read-only then update then post-check argv sequence (including Claude `--scope user`), reports `updated` and `2.1.0 -> 2.3.0` for all 3 clients; (b) `--client codex` filters to Codex only and emits `antigravityRef: null`; (c) `--ref v2.3.0` interpolates `tree/v2.3.0/mirage` for Antigravity only; (d) custom marketplace name backed by `Acrazie/mirage` works while unrelated providers are ignored; (e) Codex entries with `installed: false` are ignored; (f) post-update `list --json` failure, malformed JSON, `0` matches, or `> 1` matches yields `error` and exit `1`; (g) Antigravity `entry.version` vs `plugin.json` mismatch records a note without blocking when ownership passes. | Wrong argv order, missing `--scope`, leaked `ref` for non-Antigravity target, skipped post-update check, or failed `error` propagation. |
| `CPU-02` | Run with `--dry-run` against fake shims reporting `2.1.0`: exits `0`, invokes only read-only `list` commands (zero `install`, `upgrade`, `add`, or `update` calls), and reports `dry_run` with planned commands. | Any mutating CLI subcommand is executed during `--dry-run`. |
| `CPU-03` | Inject ownership, path confinement, and flag-safety fixtures across all 3 clients: (a) Antigravity foreign `repository`, missing/malformed `repository`, foreign `entry.source`, symlinked `entry.path`, symlinked intermediate parent directory, symlinked `plugin.json`, `plugin.json` with `nlink > 1`, non-regular `plugin.json` including a FIFO (`mkfifo`) that must reject immediately without hanging, `entry.path` with `..` escaping inside `MIRAGE_AGY_PLUGINS_ROOT` (e.g., `<root>/mirage/..`), `entry.path` with interior `//`, sibling-prefix escape (`<root>-evil/mirage`), `entry.path` escaping `MIRAGE_AGY_PLUGINS_ROOT`, empty `MIRAGE_AGY_PLUGINS_ROOT=""`, and a portable symlinked-ancestor temp-root positive test (`parentLink -> realParent`, `authorizedRoot = parentLink/plugins`) so it runs cleanly on both macOS and Linux; (b) Codex hijacked `mirage` marketplace with foreign `marketplaceSource` (with both `0` and `1` installed plugins), plugin `marketplaceName` mismatch, `pluginId` vs `marketplaceName` mismatch, and marketplace name starting with `-` (e.g., `--all`) or `.` / `..`; (c) Claude Code hijacked `mirage` marketplace with foreign `repo` (with `0` and `1` installed plugins), non-`github` `source` paired with spoofed `repo`, `managed` or unknown `scope`, and marketplace name starting with `-` or `.` / `..`; (d) rejected `normalizeRepository` forms (`http://`, non-default port `https://github.com:8443/Acrazie/mirage`, `.git/`, SSH `git@github.com:...`, credentials, query string, fragment, trailing-dot host `github.com.`, extra path segments). Each negative case exits `1`, reports `blocked_ownership`, and records zero mutating calls. | Script mutates a foreign homonym, follows a symlink, hangs on a FIFO, accepts `..` or interior `//` inside `authorizedRoot`, accepts a sibling-prefix escape, rejects a valid symlinked ancestor above `authorizedRoot`, passes a flag-like marketplace name, accepts an unsafe URL, or exits `0` on negative fixtures. |
| `CPU-04` | Inject duplicate-provider fixtures across all 3 clients (two `mirage` entries in Antigravity, two installed `mirage@*` entries or two `Acrazie/mirage` marketplaces in Codex and Claude Code): each exits `1`, reports `blocked_duplicate`, and records zero mutating calls. | Script picks a winner and mutates when duplicates exist. |
| `CPU-05` | Verify missing CLI, uninstalled, malformed/wrong-shape JSON, continuation, and invalid argument handling: (a) auto-detect with missing CLI skips with `skipped_missing_cli` and exits `0`; (b) explicit `--client codex` with missing CLI reports `skipped_missing_cli` and exits `1`; (c) empty `MIRAGE_AGY_BIN=""` or directory path `MIRAGE_AGY_BIN=<tmpDir>` treats CLI as missing without falling back to `PATH`; (d) uninstalled `mirage` reports `skipped_not_installed` with zero mutations and exits `0`; (e) malformed JSON or valid-JSON wrong shape (`{}` for array; `{ marketplaces: "bad" }` for Codex; non-boolean or **omitted** `installed` on a Codex candidate `mirage` entry; non-string `pluginId`/`id`) reports `error` with zero mutations, still processes remaining clients, and exits `1`; (f) invalid `--ref` (`""`, `../evil`, `/main`, `main/`, `main//x`, `main.`, `main.lock`, `a/b.lock/c`, `a/.hidden`, repeated `--ref`), `--client ""`, `--client codex,`, `--client codex,unknown`, unknown flag, missing flag value, or positional arg exits `2` with zero CLI invocations. | Script installs Mirage when absent, falls back to `PATH` on empty override, treats a directory as executable, fails open on missing `installed`, stops before checking remaining clients, mutates on wrong JSON shape, or accepts invalid arguments. |
| `CPU-06` | Verify [docs/01-install.md](../../../01-install.md) assertions in [scripts/check-docs-v2.test.mjs](../../../../scripts/check-docs-v2.test.mjs), `bun run check:docs` (`0 problems`), `mirage/` 36-file count, zero edits under `mirage/`, and `AC-30.8.1` 2-lockfile / 6-dependency invariant. | Missing client update command in `docs/01-install.md`, inaccurate `"Antigravity Plugins Manager"` wording remaining, broken doc link/anchor, modified file under `mirage/`, or added dependency/lockfile. |
| `CPU-07` | Run `bun run check`, `bun check --no-script`, and `dagger check` with `scripts/check-update-mirage.test.mjs` registered in [scripts/test-suite-inventory.json](../../../../scripts/test-suite-inventory.json): all suites pass with zero failures or skipped suites. | New test file missing from inventory, relies on `git` or network inside container, or any CI/Dagger lane fails. |

## Risks and rollback

- **Risk — Future CLI JSON schema drift:** Client upgrades (`agy`, `codex`, `claude`) may alter `--json` output fields. **Mitigation:** Strict shape validation fails closed with status `error` and zero mutations rather than running destructive commands on misunderstood state.
- **Risk — Antigravity `plugin.json` absent or altered in future native install layouts:** Future `agy` builds might omit `repository` or change `source` in the staged copy. **Mitigation:** Refusing unverified ownership fails closed safely (`blocked_ownership`) so users can inspect manually instead of overwriting a homonym.
- **Risk — Remote Git branch ref mismatch:** `--ref` targets `main` by default on `Acrazie/mirage` (Antigravity only). **Mitigation:** Strict ref validation blocks malformed URL segments; users needing a pinned tag can pass `--ref v2.3.0`.
- **Rollback:** Revert the implementation commit cleanly in one commit to restore [docs/01-install.md](../../../01-install.md), [package.json](../../../../package.json), [scripts/check-docs-v2.test.mjs](../../../../scripts/check-docs-v2.test.mjs), and [scripts/test-suite-inventory.json](../../../../scripts/test-suite-inventory.json), and remove `scripts/update-mirage.mjs` and `scripts/check-update-mirage.test.mjs`. Zero impact on `mirage/`.

## Review status

**Ready for approval (0 blockers).** Human approval and implementation authorization are pending.

- **`CPU-R1`** — Fresh strictly read-only `Independent Reviewer` (`research` subagent, session `4a172d05-5d0d-476b-990a-fb7dabe90f07`). 14/14 entries `READ_FULL`. Reported 3 blockers (`CPU-R1-M01` incomplete Antigravity path confinement and missing `entry.source` check; `CPU-R1-M02` unverified Codex/Claude Code command claims without `--help`/scope evidence; `CPU-R1-M03` unvalidated `<marketplaceName>` argv and Codex `marketplaceName`/`installed` binding) plus 4 minor notes. All resolved in `CPU-R2`.
- **`CPU-R2`** — Fresh strictly read-only `Independent Reviewer` (`research` subagent, session `dcac70e5-74e4-463c-89fe-22469a86fc6e`). 14/14 entries `READ_FULL`. Confirmed `CPU-R1-M02` resolved; reported 2 blockers (`CPU-R2-M01` Codex step 2 failing open on omitted `entry.installed`; `CPU-R2-M02` macOS symlinked-ancestor prefix check and directory vs file / `path.join` normalization) plus 6 minor notes. All resolved in `CPU-R3`.
- **`CPU-R3`** — Fresh strictly read-only `Independent Reviewer` (`research` subagent, session `2035381c-d39e-4eed-81a8-de2090a10ade`). 14/14 entries `READ_FULL`. Confirmed `CPU-R2-M01` and `CPU-R2-M02` resolved; reported 1 blocker (`CPU-R3-M01` add `fs.constants.O_NONBLOCK` to `openSync` to prevent indefinite hangs on POSIX FIFOs) plus 4 minor precisions. All resolved in `CPU-R4`.
- **`CPU-R4`** — Fresh strictly read-only `Independent Reviewer` (`research` subagent, session `5133aa72-6b99-425f-a6a8-89bb8c3438f7`). 14/14 entries `READ_FULL`, zero omissions, zero hash drift verified before and after review. Verdict: **Ready for approval (0 blockers)**.
- **Non-blocking implementation reminders from `CPU-R4`:**
  - `CPU-R4-m01`: implement `verifyConfinedPluginDir` step 3 as logical `OR` (contained under `lexicalRoot` OR `canonicalRoot`), then walk relative segments anchored at `canonicalRoot` with non-following `lstatSync`.
  - `CPU-R4-m02`: in Claude Code step 10 post-update check, reuse step 2 strict string `id` validation and verify total `mirage` candidate count matches `1`.
  - `CPU-R4-m03`: test both `parentLink/plugins/mirage` and `realParent/plugins/mirage` in `CPU-03(a)`, and `--client codex --ref ../evil` in `CPU-05(f)`.
  - `CPU-R4-n02`: close numeric `fd` in `finally` after `fs.readFileSync(fd, "utf8")`.
- **Limits:** Documentary design review strictly against the 14 frozen `CPU-R4` snapshot entries at base `a830502edabbcb15f390be8fead03b64775b3911`. No implementation code exists yet, and live Claude Code update execution, Cursor update behavior, and external marketplace submissions remain unverified.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `e0982d7e7f21bceb7ad36d02612a38b6e29dc3274385ec8c6232585d772bfe22`
- Manifest SHA-256: `cb0409636afe4b86d71dc31ab89643e58267a1a84474477333fd48fc7aea180d`

```text
docs/specs/2026/12/2026-12-29-client-plugin-update.md body e0982d7e7f21bceb7ad36d02612a38b6e29dc3274385ec8c6232585d772bfe22
docs/specs/2026/12/2026-12-25-mirage-2-distribution.md a830502edabbcb15f390be8fead03b64775b3911 1384ee26affdab0e4d18927c92a914e9f04ae0e557c89f0441ac499bda85f03f
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md a830502edabbcb15f390be8fead03b64775b3911 499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32
docs/specs/2026/12/2026-12-28-simplify-documentation.md a830502edabbcb15f390be8fead03b64775b3911 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md a830502edabbcb15f390be8fead03b64775b3911 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md a830502edabbcb15f390be8fead03b64775b3911 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
docs/01-install.md a830502edabbcb15f390be8fead03b64775b3911 d5aec6bfbd71128061265091b736151198ea53e15640c864be57b19475f3dba2
mirage/references/plugin-maintenance.md a830502edabbcb15f390be8fead03b64775b3911 09d29f299ad49c0d92ac8931d8eb96ab1dfbb04e5a950398967d5c3f850c5e24
mirage/plugin.json a830502edabbcb15f390be8fead03b64775b3911 3f1a376b81fa57dacd982e0a778680e791b96aabd5f1f533ad3866bd1bc9e000
package.json a830502edabbcb15f390be8fead03b64775b3911 6c6d1234cb858856b371ea32fb8cbd813679603db5b6e7152c00931d6a1771cf
scripts/check-docs-v2.test.mjs a830502edabbcb15f390be8fead03b64775b3911 8473df103fd0e0de5c4d3792964b1502dd74287c433fd3f101414c02c38686ff
scripts/test-suite-inventory.json a830502edabbcb15f390be8fead03b64775b3911 ab0a28f5c50f1055594e7f173170a736ae0a8c131142b7757004139605c2009b
scripts/update-mirage.mjs a830502edabbcb15f390be8fead03b64775b3911 absent
scripts/check-update-mirage.test.mjs a830502edabbcb15f390be8fead03b64775b3911 absent
```
