# Mirage — Wave 2: Spec/Identity Mechanical Helpers, Micro-Specification Profile, and Context Compression

**Base:** `cb02a81ef2211972d48753d03131fb1a1f741b40` (stacked on Wave 1 [PR #68](https://github.com/Acrazie/mirage/pull/68), branch `plugin_improvement_audit`). Implementation will run on a new branch stacked on `plugin_improvement_audit` and rebase onto `main` once PR #68 merges.

**Language:** Plain English per Mirage specification conventions and `.mirage/config.toml` (`[specs].language = "en"`). Interactive conversation and approval summary remain in French.

## Problem

1. **Error-prone manual shell choreography for immutable `Reviewer` batches:** [mirage/procedures/design.md](../../../../mirage/procedures/design.md), [mirage/skills/shape/SKILL.md](../../../../mirage/skills/shape/SKILL.md), and [mirage/roles/reviewer.md](../../../../mirage/roles/reviewer.md) require freezing `0o444` snapshots outside the repository, writing `MANIFEST.txt`, freezing a separate original body on reopened specs, and verifying zero hash drift before and after review. Today agents assemble ad-hoc shell commands each session.
2. **`Prior decisions` top-down walk does not scale manually:** [mirage/procedures/design.md](../../../../mirage/procedures/design.md) forbids blind recursive `rg`/`find` across unchecked paths and mandates a confined top-down non-following walk across all years and months. With 42 specifications already under `docs/specs/2026/12/`, performing that walk manually costs tokens and degrades recall.
3. **No portable `(dev, ino, nlink, sha256)` identity helper:** [mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md), [mirage/skills/shape/SKILL.md](../../../../mirage/skills/shape/SKILL.md) (`docs/domain.md`), and [mirage/skills/retro/SKILL.md](../../../../mirage/skills/retro/SKILL.md) require capturing and re-verifying file identity and SHA-256 before approved writes, forcing fragile macOS BSD `stat -f` vs Linux GNU `stat -c` shell invocations.
4. **Missing micro-specification profile for small `Reviewer`-exempted fixes:** [mirage/skills/mode/SKILL.md](../../../../mirage/skills/mode/SKILL.md) requires a versioned specification even for small fixes, yet neither [mirage/references/writing.md](../../../../mirage/references/writing.md) nor [mirage/procedures/design.md](../../../../mirage/procedures/design.md) defines a minimal 15–25 line blueprint compatible with [mirage/scripts/spec-integrity.mts](../../../../mirage/scripts/spec-integrity.mts).
5. **Duplicated manual FS/snapshot/identity prose:** The five files slated for tightening (`mirage/skills/{mode,shape,setup,retro}/SKILL.md` + `mirage/procedures/design.md`) total **`38,902` bytes** and carry verbose manual FS procedures that the new helpers replace.

## Prior decisions

| Specification | Relevant decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) | Single-source four-client plugin, zero external dependencies, read-only defaults, explicit human authority, and independent review/verification. | Preserved | Wave 2 keeps all global architecture, authority, and independence invariants intact. |
| [Plugin](2026-12-24-mirage-2-plugin.md) | Five explicit public skills, four executable CLI tools, portable 3-key frontmatter, package-relative links, and zero external URLs/dependencies. | Preserved | Zero new skills, zero new CLI tools, and zero new files under `mirage/` (remains 30 functional / 37 total files). |
| [Procedures](2026-12-24-mirage-2-procedures.md) | `Design` workflow, `Prior decisions` top-down search, and frozen review inputs. | Extended | `design.md` delegates `Prior decisions` scanning and review-batch freezing/verification to `spec-integrity.mts`, and references the micro-specification profile in `writing.md`. |
| [References and Roles](2026-12-24-mirage-2-references-roles.md) | Ten references (no code fences or HTML comments) and `reviewer.md` seven mandatory review triggers. | Extended | Add `## Micro-specification profile` in prose/list format (no code fences or HTML comments) inside `writing.md`; keep `reviewer.md` triggers untouched. |
| [Spec Integrity](2026-12-25-mirage-2-spec-integrity.md) | Zero-dependency `spec-integrity.mts` with `check-path`, `hash`, `verify-spec`, `verify-consent`, and `SI-D2` zero-writes rule. | Superseded | Partial supersession of `SI-D2`'s zero-writes clause: `freeze-batch` may write strictly to a newly created external `--batch-dir` outside `--root`. `check-path`, `hash`, `verify-spec`, `verify-consent`, `verify-batch`, and `scan-specs` remain strictly read-only. Keep `verify-consent` scoped to structured harnesses and audits (no chat-side JSON receipt ceremony). |
| [Repo Setup and Retro](2026-12-28-repo-setup-and-retro.md) | `mirage-config.mts`, single-repo `setup` and `retro`, and pre-write identity/SHA-256 checks. | Extended | Add `stat-identity` to `mirage-config.mts` and wire `setup` and `retro` to it (zero extra script coupling for those skills). |
| [Shape Skill](2026-12-28-shape-skill.md) | Two-stage interview, optional preview-gated `docs/domain.md`, direct drafting, and single fresh read-only `Reviewer`. | Extended | Wire `shape` to `scan-specs`, `stat-identity`, `freeze-batch`, and `verify-batch` while preserving every `SHP-02`–`SHP-06` invariant. |
| [Specification Language and Prior Decisions](2026-12-28-specification-language-and-prior-decisions.md) | Plain English specs, `PD-01`–`PD-09`, non-following walk, incomplete-access reporting, and separate frozen originals. | Preserved | `scan-specs` enforces `PD-04`/`PD-08` (distinguishing absent directory, zero matches, and unreadable/unsafe entries with `ok: true, complete: false`); `freeze-batch`/`verify-batch` preserve `PD-09` by accepting an external `--original-file` for in-place reopened specs and recording its original review heading. |
| [Native TypeScript and CI Unification](2026-12-29-native-typescript-and-ci-unification.md) | Four CLI tools in `sets.tools`, 2 Bun lockfiles, 6 exact pinned `devDependencies`, `git`-free `sets.repo`. | Preserved | Wave 2 adds subcommands only to existing CLI tools; lockfiles, dependencies, `tsconfig*.json`, and `git`-free `sets.repo` stay unchanged. |
| [Automated Micro-Releases](2026-12-29-automated-micro-releases.md) | Only `.github/workflows/release.yml` bumps manifest versions and updates `CHANGELOG.md`. | Preserved | Implementation PR does not edit manifest versions or `CHANGELOG.md`. |
| [Wave 1 Tool Reliability and Config Wiring](2026-12-30-tool-reliability-and-config-wiring.md) | Shared `mirage/scripts/_confined.mts`, 30 functional / 37 total files, sibling `./*.mts` imports, and fixed `verifyCommonJsAncestor()`. | Extended | Wave 2 adds `readRegularFileBuffer` to `_confined.mts` (backing `readRegularFileUtf8`) and reuses `checkConfinedPath`, `checkConfinedDir`, `readConfinedFileBuffer`, `readConfinedFileUtf8`, `validateRelativePathSyntax`, and `isInsideRoot` without changing the import graph. |

Search scope: all 42 specifications under `docs/specs/2026/12/` were enumerated at base `cb02a81ef2211972d48753d03131fb1a1f741b40`; the 31 remaining specs (historical 2026-12-17 through 2026-12-21 records plus `engineering`, `watch-pr`, `distribution`, `validators`, `dagger-ci`, `cutover-release`, `docs-migration`, `package-logo`, `pr-workflow-improvements`, `simplify-documentation`, `client-plugin-update`, and `mirage-repo-setup`) introduce no conflicting contracts for Wave 2.

## Scope and non-goals

This specification defines **Wave 2** of the three-wave improvement roadmap, stacked on Wave 1 ([PR #68](https://github.com/Acrazie/mirage/pull/68), `cb02a81ef2211972d48753d03131fb1a1f741b40`):

- **Wave 2 (this spec):** Mechanical helpers (`freeze-batch`, `verify-batch`, `scan-specs` in `spec-integrity.mts`; `stat-identity` in `mirage-config.mts`; `readRegularFileBuffer` in `_confined.mts`), micro-specification profile (`writing.md`, `design.md`), and surgical helper wiring + context compression across `mode`, `shape`, `setup`, `retro`, and `design`.
- **Wave 3 (separate future spec):** Live multi-client verification matrix and `Reviewer` isolation documentation (across locally installed `agy`, `codex`, `claude`, noting `cursor` as `Unverified`), portable Inverse Pyramid target-repo guardrails via `setup`, minimal honest degraded `gitlab` support, and optional marketplace intake metadata.

### Non-goals for Wave 2

- Zero new files under `mirage/` (inventory stays strictly **30 functional / 37 total files**, **5 skills**, **4 CLI tools**).
- No plugin manifest version bumps and no `CHANGELOG.md` edits.
- No new npm dependencies, no lockfile edits, and no `tsconfig*.json` edits.
- No `docs/domain.md` creation.
- No chat-side JSON receipt workflow for `verify-consent` (kept strictly for structured harnesses and audits).
- No changes to `mirage/skills/help/SKILL.md`, `mirage/roles/reviewer.md`, or `mirage/roles/verifier.md`.
- No Wave 3 scope.

## Contracts and exact changes

### Contract 1 — `readRegularFileBuffer` in [mirage/scripts/_confined.mts](../../../../mirage/scripts/_confined.mts) plus `freeze-batch` and `verify-batch` in [mirage/scripts/spec-integrity.mts](../../../../mirage/scripts/spec-integrity.mts)

1. **`readRegularFileBuffer(filePath, maxBytes?, hooks?)` in `_confined.mts`:**
   - Extract the existing `lstatSync` (rejecting symlinks, non-regular files, and `nlink !== 1`) plus `openAndReadCheckedFile` (`O_RDONLY | O_NOFOLLOW | O_NONBLOCK`, `fstatSync` `(dev, ino)` match, `nlink === 1`, bounded read) logic into exported `readRegularFileBuffer` returning raw `Buffer` and `Stats`.
   - Implement `readRegularFileUtf8` as a thin wrapper calling `readRegularFileBuffer` and decoding `buffer.toString("utf8")`.
2. **Reserved batch-metadata paths (`isReservedBatchPath(relPath)`):**
   - Reject with exit `1` whenever a relative path equals `MANIFEST.txt`, `ORIGINAL.json`, or `__original__`, or starts with `__original__/`.
   - Apply this check to `--spec`, `--source`, `--absent`, and `--original-spec` in `freeze-batch`, and to the manifest spec path, source/absent manifest entries, and `ORIGINAL.json.path` in `verify-batch`.
3. **`freeze-batch` CLI:**
   - Flags: `--root <repo>` (required), `--spec <spec-rel>` (required), `--rev <rev>` (required), `--batch-dir <abs-dir>` (required), `--source <rel>` (repeatable), `--absent <rel>` (repeatable), `--heading <h>`, `--original-file <abs-path>`, `--original-spec <repo-rel-path>`, `--original-rev <rev>`, `--original-heading <h>`.
   - Original-spec flag validation (usage error exit `2`):
     - If any of `--original-file`, `--original-spec`, `--original-rev`, or `--original-heading` is supplied, require `--original-file`, `--original-spec`, and `--original-rev` together.
     - `--original-file` must be a non-empty absolute path without NUL bytes.
     - `--original-rev` must be non-empty without whitespace.
     - `--original-heading`, if supplied, must start with `"## "`.
   - Validate `--rev` (non-empty, no whitespace; exit `2` or `1` consistently with `hashSpec` — exit `1` for consistency with `hashSpec`) and reject duplicate paths across `--spec`, `--source`, and `--absent` (exit `1`).
   - Validate `--batch-dir`:
     - Must be a non-empty absolute path without NUL bytes (exit `2` if missing/relative/NUL).
     - Normalize via `resolve(batchDir)`. Calling `lstatSync(normalizedBatchDir)` must fail with `ENOENT` (refuse with exit `1` if a directory, file, or symlink already exists — never overwrite or merge into an existing directory).
     - Verify `dirname(normalizedBatchDir)` exists and is a directory; canonicalize parent via `realpathSync`; compute `resolvedBatchDir = join(canonicalParent, basename(normalizedBatchDir))`.
     - Canonicalize `canonicalRoot` via `realpathSync(resolve(root))` (after verifying `root` is a non-symlink directory via `lstatSync`). Reject with exit `1` if `resolvedBatchDir === canonicalRoot`, `isInsideRoot(canonicalRoot, resolvedBatchDir)` (inside repo), or `isInsideRoot(resolvedBatchDir, canonicalRoot)` (ancestor of repo).
   - Validate every `--spec`, `--source`, `--absent`, and `--original-spec` via `validateRelativePathSyntax` and `isReservedBatchPath`.
   - Read and hash `--spec`, all `--source` entries, and confirm absence of all `--absent` entries via `readConfinedFileBuffer` and `checkConfinedPath` (rejecting symlinks, `nlink > 1`, non-regular files, and FIFOs without hanging).
   - If original-spec flags are provided:
     - Do **not** read `--original-spec` from `canonicalRoot` (it is a logical repository-relative path so in-place reopened specs work per `PD-09`).
     - Validate `--original-file` does not resolve inside or equal `resolvedBatchDir` (`isInsideRoot(resolvedBatchDir, realpathSync(resolve(originalFile)))` → exit `1` after symlink/regular checks via `readRegularFileBuffer`).
     - Read raw bytes from `--original-file` via `readRegularFileBuffer(resolve(originalFile))` (preserving raw bytes and detecting `\r`, rejecting symlinks, `nlink > 1`, non-regular files, and FIFOs).
     - Compute original body SHA-256 and resolved heading via `parseSpecBoundary(rawOriginal, originalHeading)` (defaulting to `## Review status` / `## État de la revue` when `--original-heading` is omitted).
   - Exclusive directory creation and rollback safety:
     - Create `resolvedBatchDir` with **non-recursive** `mkdirSync(resolvedBatchDir)` (strictly fails with `EEXIST` if created concurrently). Set `createdBatchDir = true` **only after** `mkdirSync(resolvedBatchDir)` succeeds.
     - Use `mkdirSync(..., { recursive: true })` **only** for nested child directories strictly inside `resolvedBatchDir`.
     - For every copied file (`--spec`, each `--source`, optional `__original__/<originalSpec>`), `MANIFEST.txt`, and optional `ORIGINAL.json`: write with `{ flag: "wx", mode: 0o444 }`, call `chmodSync(dst, 0o444)`, verify `(lstatSync(dst).mode & 0o222) === 0`, and **read back the written bytes from disk** to verify SHA-256 matches the expected buffer.
     - When original-spec flags were supplied, freeze the original separately under `resolvedBatchDir/__original__/<originalSpec>` (explicitly outside `MANIFEST.txt` per `PD-09`) and write `ORIGINAL.json` containing `{ path: originalSpec, rev: originalRev, heading: originalBoundary.heading, bodySha256: originalBoundary.bodySha256, frozenRelPath: "__original__/" + originalSpec }`.
     - On any error when `createdBatchDir === true`, recursively `chmod` files writable (`0o644`) and directories (`0o755`) and remove `resolvedBatchDir` on a best-effort basis, then return `{ ok: false, command: "freeze-batch", specPath, batchDir: resolvedBatchDir, reason }` with exit `1`. Never delete a pre-existing directory when `createdBatchDir === false`.
   - On success, return exit `0` with `{ ok: true, command: "freeze-batch", batchDir: resolvedBatchDir, specPath, heading, bodySha256, manifestSha256, entryCount, manifest, frozenFiles, absentPaths, original }` (`original` is `null` when unused).
4. **`verify-batch` CLI (strictly read-only):**
   - Flags: `--root <repo>` (required), `--spec <spec-rel>` (required), `--batch-dir <abs-dir>` (required), `--heading <h>`.
   - Validate `--batch-dir` is a non-empty absolute path without NUL bytes (exit `2` otherwise). Normalize via `resolve(batchDir)` **before** calling `lstatSync` (so trailing slashes on symlinks are rejected with `ELOOP`). Verify it is an existing non-symlink directory strictly outside `canonicalRoot` and not an ancestor of `canonicalRoot` (exit `1` otherwise).
   - Validate `--spec` via `validateRelativePathSyntax` and `isReservedBatchPath`.
   - Read `MANIFEST.txt` via `readConfinedFileBuffer(resolvedBatchDir, "MANIFEST.txt")` (no lossy UTF-8 decoding prior to hashing); verify `(res.stat.mode & 0o222) === 0` (reject writable manifests). Require no `\r` bytes, require trailing LF, and reject blank lines before the final LF. Compute `manifestSha256` from the exact raw buffer.
   - Parse every line of `MANIFEST.txt` with the same 3-field contract as `verifySpec`:
     - Line 1 (`<manifestSpec> body <bodySha>`): require `manifestSpec === specPath`, `!isReservedBatchPath(manifestSpec)`, and `SHA256_RE.test(bodySha)`. Verify BOTH frozen `<batchDir>/<specPath>` (via `readConfinedFileBuffer`, `(stat.mode & 0o222) === 0`, `parseSpecBoundary` body SHA-256 === `bodySha`) AND live `<root>/<specPath>` (via `readConfinedFileBuffer`, `parseSpecBoundary` body SHA-256 === `bodySha`).
     - Source lines (`<entryPath> <rev> <sha>`): require valid relative syntax, `!isReservedBatchPath(entryPath)`, no duplicates, and `SHA256_RE.test(sha)`. Verify BOTH frozen `<batchDir>/<entryPath>` (via `readConfinedFileBuffer`, `(stat.mode & 0o222) === 0`, SHA-256 === `sha`) AND live `<root>/<entryPath>` (via `readConfinedFileBuffer`, SHA-256 === `sha`).
     - Absent lines (`<entryPath> <rev> absent`): require valid relative syntax, `!isReservedBatchPath(entryPath)`, and no duplicates. Verify `<batchDir>/<entryPath>` does not exist (`checkConfinedPath(resolvedBatchDir, entryPath, "create")` → `ok && !exists`) AND live `<root>/<entryPath>` does not exist (`checkConfinedPath(canonicalRoot, entryPath, "create")` → `ok && !exists`).
   - Check `<batchDir>/ORIGINAL.json` via `lstatSync`:
     - On `ENOENT`: `originalVerified = null`.
     - On any other `lstatSync` error: push explicit error to `errors` and set `originalVerified = false`.
     - Otherwise: read via `readConfinedFileBuffer(resolvedBatchDir, "ORIGINAL.json")`, verify `(stat.mode & 0o222) === 0`, parse JSON as a plain object, and validate all 5 fields:
       - `path`: valid relative syntax via `validateRelativePathSyntax` and `!isReservedBatchPath(path)`.
       - `rev`: non-empty string without whitespace.
       - `heading`: non-empty string starting with `"## "`.
       - `bodySha256`: matches `SHA256_RE`.
       - `frozenRelPath`: strictly equals `"__original__/" + path`.
       Then read frozen original via `readConfinedFileBuffer(resolvedBatchDir, frozenRelPath)`, verify `(stat.mode & 0o222) === 0`, and verify `parseSpecBoundary(buf, heading)` yields `bodySha256 === ORIGINAL.json.bodySha256`. On any failure (writability, parse, schema, confinement, or digest mismatch), push explicit error to `errors` and set `originalVerified = false`. Set `originalVerified = true` only when every check passes.
   - Return `{ ok: errors.length === 0, command: "verify-batch", batchDir: resolvedBatchDir, specPath, bodySha256, manifestSha256, entriesChecked, originalVerified, errors }`, exit `0` when `ok`, `1` on any error, `2` on usage error.
   - Export `freezeBatch` and `verifyBatch` for unit tests in `scripts/check-spec-integrity-v2.test.ts`.
   - Update `runCli` missing-subcommand message to list `check-path, hash, verify-spec, verify-consent, freeze-batch, verify-batch, or scan-specs`.

### Contract 2 — `scan-specs` in [mirage/scripts/spec-integrity.mts](../../../../mirage/scripts/spec-integrity.mts)

- CLI: `scan-specs --root <repo> [--dir <rel-dir>] [--query <term>]... [--max-matches <n>]`.
- `--dir` defaults to `"docs/specs"` (keeps `spec-integrity.mts` decoupled from `mirage-config.mts`, preserving the acyclic DAG `spec-integrity.mts -> _confined.mts`). Callers with a custom `[specs].dir` pass `--dir <configured-dir>`.
- `--max-matches` defaults to `5`; validate strictly against `/^[1-9]\d*$/` and numeric range `1..50` (not `parseInt`; exit `2` otherwise).
- `--query` is repeatable non-empty string (exit `2` on empty string `""` or whitespace-only string); matching uses case-insensitive **OR** semantics so searching both former and current names returns specs matching either term.
- Validate `root` and top-level `dir` via `checkConfinedDir(root, dir)`:
  - If `!dirCheck.ok` (e.g., symlinked root, traversal `../`, or symlinked `docs/specs` itself) → return `{ ok: false, command: "scan-specs", dir, reason: dirCheck.reason }`, exit `1`.
  - If `!dirCheck.exists` → return `{ ok: true, command: "scan-specs", dir, directoryStatus: "absent", complete: true, totalScanned: 0, matchedCount: 0, specs: [], unsafeEntries: [] }`, exit `0` (distinguishes absent directory per `PD-04`).
- Top-down non-following walk starting at `dirCheck.resolvedPath`:
  - Wrap `readdirSync(current)`, `lstatSync(child)`, and `realpathSync(child)` in `try/catch`. On any error (e.g., `EACCES`/`EPERM`), append `{ path: relPosix, reason }` to `unsafeEntries` and continue scanning sibling entries so accessible specs remain visible (`PD-04`/`PD-08`).
  - Sort directory entries lexicographically (`entries.sort()`).
  - Run `lstatSync` on every child **before** opening or descending:
    - Symlink (file or directory): append `{ path: relPosix, reason: "symlink" }` to `unsafeEntries`; never follow or descend.
    - Directory: verify `isInsideRoot(dirCheck.canonicalRoot, realpathSync(child))`; if outside, append `{ path: relPosix, reason: "escapes-root" }` without descending; otherwise recurse.
    - Non-regular file (FIFO, socket, device) or `nlink !== 1`: append `{ path: relPosix, reason }` to `unsafeEntries`; never open.
    - Regular `.md` file with `nlink === 1`: read via `readConfinedFileUtf8(dirCheck.canonicalRoot, relPosix)` (on failure, append `{ path: relPosix, reason }` to `unsafeEntries` and continue).
    - Non-`.md` regular files are ignored silently.
- Line splitting uses `/\r?\n/` so CRLF consumer specs receive accurate line numbers and clean excerpts.
- Metadata extraction (skipping fenced code blocks ` ``` ` / `~~~`):
  - `path`: repo-relative POSIX path.
  - `title`: first ATX H1 (`/^# (.+)$/`) trimmed, or `null`.
  - `hasPriorDecisions`: `true` if a `## Prior decisions` or `## Décisions antérieures` heading appears outside code fences.
  - `linkedSpecs` and `escapingLinks`: inspect Markdown link targets `[...](target)` outside code fences. Skip URI schemes (`/^[a-zA-Z][a-zA-Z0-9+.-]*:/`, e.g., `http:`, `https:`, `mailto:`) and `#anchor`-only links. Strip `#fragment` and `?query`. Consider targets ending in `.md`; resolve lexically relative to the spec's parent directory without touching the filesystem or reading targets. Record deduplicated sorted targets strictly inside `dir` in `linkedSpecs`, and targets escaping `dir` (or resolving above root) in `escapingLinks`.
- Query filtering:
  - When `--query` is omitted: return all scanned specs (with `matchedTerms: []`, `matches: []`).
  - When `--query` is provided: match case-insensitively against `path`, `title`, and all body lines (including fenced code blocks so criterion IDs such as `PD-04` or `W2-01` are found); include a spec if at least one term matches; emit `matchedTerms: string[]` and up to `maxMatches` body excerpts `{ line: number, text: string }` (each truncated to 160 chars; `matches` is `[]` for path-only matches).
- Set `complete: unsafeEntries.length === 0` and `directoryStatus: "present"`. Return `ok: true` (exit `0`) even when `complete: false` so the Main Agent sees both accessible specs and exact blocked paths (`PD-04`/`PD-08`).
- Export `scanSpecs` for unit tests.

### Contract 3 — `stat-identity` in [mirage/scripts/mirage-config.mts](../../../../mirage/scripts/mirage-config.mts)

- CLI: `stat-identity --root <repo> --path <rel-path> [--expect-dev <int>] [--expect-ino <int>] [--expect-sha256 <64-hex>]`.
- Validate `--expect-dev` and `--expect-ino` strictly against `/^(?:0|[1-9]\d*)$/` + `Number.isSafeInteger`, and `--expect-sha256` strictly against `/^[0-9a-f]{64}$/` (exit `2` on invalid values).
- Call `checkConfinedPath(root, relPath, "create")`:
  - If `!check.ok` → return `{ ok: false, command: "stat-identity", path: relPath, reason: check.reason }`, exit `1`.
  - If `!check.exists`:
    - If any `--expect-*` flag was supplied → return `{ ok: false, command: "stat-identity", path: relPath, exists: false, dev: null, ino: null, nlink: null, size: null, sha256: null, mismatches: ["Target file does not exist while expected identity was provided"] }`, exit `1`.
    - Otherwise → return `{ ok: true, command: "stat-identity", path: relPath, exists: false, dev: null, ino: null, nlink: null, size: null, sha256: null, mismatches: [] }`, exit `0`.
  - If `check.exists`:
    - Read via `readConfinedFileBuffer(root, relPath)` (enforces `O_RDONLY | O_NOFOLLOW | O_NONBLOCK` + `fstatSync(fd)` `(dev, ino)` + `nlink === 1` + FIFO non-hang). If `!res.ok` (e.g., race between `checkConfinedPath` and open), return `{ ok: false, command: "stat-identity", path: relPath, reason: res.reason }`, exit `1`.
    - Convert `dev = Number(res.stat.dev)`, `ino = Number(res.stat.ino)`, `nlink = Number(res.stat.nlink)`, `size = Number(res.stat.size)` and verify all four satisfy `Number.isSafeInteger(...)` (if any exceeds safe-integer precision, return `{ ok: false, command: "stat-identity", path: relPath, reason: "File stat integer exceeds safe JS integer range" }`, exit `1`).
    - Compute `sha256 = sha256Buffer(res.buffer)`.
    - Collect exact mismatch messages for any supplied `--expect-dev`, `--expect-ino`, or `--expect-sha256` that differs.
    - Return `{ ok: mismatches.length === 0, command: "stat-identity", path: relPath, exists: true, dev, ino, nlink, size, sha256, mismatches }`, exit `0` when `ok`, `1` on any mismatch.
- Export `statIdentity` for unit tests.
- Update `runCli` missing-subcommand message to list `validate, inspect, state-read, state-update, or stat-identity`.

### Contract 4 — Micro-specification profile ([mirage/references/writing.md](../../../../mirage/references/writing.md) & [mirage/procedures/design.md](../../../../mirage/procedures/design.md))

1. Add `## Micro-specification profile` to `mirage/references/writing.md`:
   - **Formatting constraint:** strictly **zero** fenced code blocks (` ``` ` / `~~~`) and **zero** HTML comments (required by [scripts/check-plugin-v2.test.ts](../../../../scripts/check-plugin-v2.test.ts)).
   - **Strict eligibility:** allowed only when **none** of the seven mandatory independent review triggers in [mirage/roles/reviewer.md](../../../../mirage/roles/reviewer.md) applies (small, bounded, easily reversible local change; no structural/public-contract/security/data/shared-ownership risk; no explicit review request; no uncertain risk).
   - **Compact blueprint (15–25 lines, exact `parseReviewSection` contract):**
     - `# Title` (single H1).
     - `## Problem and scope` (2–4 plain sentences stating problem, exact target files, and non-goals).
     - `## Prior decisions` (one-sentence search scope and outcome when 0 matches, or compact table).
     - `## Acceptance criteria` (1–3 verifiable criteria, each with a distinguishing counterexample).
     - `## Review status` stating `Exempted` with the concrete reason none of the 7 triggers applies, followed by exact lines matching `parseReviewSection` (explained in prose with zero fences in `writing.md`): `- Body SHA-256: \`<64-hex>\``, `- Manifest SHA-256: \`<64-hex>\``, and one fenced block whose info string is `text` (three backticks or three tildes followed by `text`) containing the raw `manifest` text emitted by `spec-integrity.mts hash`.
2. Reference the micro-specification profile briefly from [mirage/procedures/design.md](../../../../mirage/procedures/design.md) without introducing backticked `/` paths or code fences.

### Contract 5 — Helper wiring and surgical context compression

Keep every `SKILL.md` autonomous, preserve **100%** of existing structural assertions in [scripts/check-plugin-v2.test.ts](../../../../scripts/check-plugin-v2.test.ts), and reduce combined byte size of `mirage/skills/{mode,shape,setup,retro}/SKILL.md` + `mirage/procedures/design.md` strictly below the Wave 1 baseline of **`38,902` bytes**:

- **[mirage/skills/shape/SKILL.md](../../../../mirage/skills/shape/SKILL.md):** replace verbose manual walk/snapshot/identity prose with direct references to `spec-integrity.mts scan-specs` (Phase 1 `Prior decisions`), `mirage-config.mts stat-identity` (Phase 4 `docs/domain.md` preview and pre-write identity re-verification), and `spec-integrity.mts freeze-batch` / `verify-batch` (Phase 5 immutable `Reviewer` batch). Preserve all `SHP-02`–`SHP-06` markers tested by `check-plugin-v2.test.ts`.
- **[mirage/skills/setup/SKILL.md](../../../../mirage/skills/setup/SKILL.md):** reference `mirage-config.mts stat-identity` for Phase 2 existing-file identity capture and Phase 3 pre-write identity + SHA-256 re-verification; trim redundant phrasing while preserving every `setupChecks` marker.
- **[mirage/skills/retro/SKILL.md](../../../../mirage/skills/retro/SKILL.md):** reference `mirage-config.mts stat-identity` for step 5/6 identity capture and pre-write re-verification; trim redundant phrasing while preserving every `RSR-08` marker.
- **[mirage/procedures/design.md](../../../../mirage/procedures/design.md):** delegate `Prior decisions` scanning to `scan-specs` and immutable batching to `freeze-batch` / `verify-batch` while preserving incoming anchors `#prior-decisions` and `#review-inputs`, the 4 required procedure headings (`When and inputs`, `Actions`, `Stop conditions`, `Result`), `PD-02`, `PD-04`, `PD-05`, `PD-08`, `two-block layout`, `W1-06` (unbackticked `.mirage/config.toml` + `confirm the language with the user before drafting`), and zero backticked `/` paths.
- **[mirage/skills/mode/SKILL.md](../../../../mirage/skills/mode/SKILL.md):** tighten repeated wording in core rules and resource-selection preamble while preserving every `AC-04.1`, `AC-05.1`, `AC-06.1`, `AC-09.1`, `PD-01`, `PD-02`, `PD-08`, `RSR-09`, `W1-06`, inline consultation link, fail-closed rule, and registry-table assertion.

### Contract 6 — Multi-runtime parity and docs

- **[scripts/test-suite-inventory.json](../../../../scripts/test-suite-inventory.json):**
  - Add `"scan-specs"`, `"freeze-batch"`, and `"verify-batch"` to `cliCases["mirage/scripts/spec-integrity.mts"]` (**6 cases total**).
  - Add `"stat-identity"` to `cliCases["mirage/scripts/mirage-config.mts"]` (**4 cases total**).
- **[scripts/check-tool-runtime.ts](../../../../scripts/check-tool-runtime.ts):**
  - Keep `CliScenario` single-command by splitting batch conformance into separate `"freeze-batch"` and `"verify-batch"` scenarios (ordered so `freeze-batch` creates `<dir>/review-batch` before `verify-batch` checks it), plus `"scan-specs"`.
  - Use isolated fixture files (`batch-spec.md`, `batch-source.txt`) inside `project` untouched by `tampered-source`'s mutation of `contract.txt`, freezing into `<dir>/review-batch` (inside the per-engine temp `dir`, strictly outside `project` and `installed`).
  - Recursively `chmod` files writable (`0o644`) / directories (`0o755`) and remove `<dir>/review-batch` in a `finally` block after the `spec-integrity.mts` scenarios finish.
  - Add `"stat-identity"` to `configCases`.
  - In `reconcileToolParity()`, exclude volatile OS/temp fields (`dev`, `ino`, `batchDir`) alongside `elapsedSeconds` so cross-engine parity compares exact deterministic outputs (`ok`, `exists`, `nlink`, `size`, `sha256`, `bodySha256`, `manifestSha256`, `entryCount`, `manifest`, `mismatches`, `complete`, `directoryStatus`, `totalScanned`, `matchedCount`, `originalVerified`) across `bun`, `node24`, and `node26`.
- **[docs/08-verification.md](../../../../docs/08-verification.md):** document the new subcommands (`freeze-batch`, `verify-batch`, `scan-specs`, and `stat-identity`) concisely.

## Alternatives considered

| Decision | Chosen option | Rejected alternative | Reason rejected |
| --- | --- | --- | --- |
| Where `stat-identity` lives | `mirage-config.mts` | `spec-integrity.mts`, or a new 5th CLI tool | `setup`, `retro`, and `shape` already load `mirage-config.mts`; a 5th CLI tool would needlessly expand `sets.tools`, `Mode` registry, and package inventory. |
| Reopened original input to `freeze-batch` | `--original-file <abs-path>` + logical `--original-spec` + `--original-rev` + optional `--original-heading` | Reading `--original-spec` from `--root`, or passing `--original-root` | Reading `--original-spec` from `--root` fails on in-place reopened specs (`PD-09`); `--original-file` matches extracted `git show <rev>:<path>` temp snapshots cleanly without requiring a full second worktree. |
| Micro-spec profile placement | Section in `mirage/references/writing.md` | New `mirage/references/micro-spec.md` | Adds an extra reference file and registry row for ~20 lines of guidance. |
| Context compression approach | Surgical in-place tightening + delegation to helpers | Extracting shared `references/interview-format.md` | Requires an extra file read on the first turn, neutralizing the context-window savings. |
| `scan-specs` behavior on inner unsafe/unreadable entries | Return `ok: true, complete: false` with exact `unsafeEntries` | Hard exit `1` hiding all accessible specs | `PD-04` and `PD-08` explicitly require reporting accessible records alongside exact blocked paths so unaffected decisions stay visible. |
| `scan-specs --query` semantics | Case-insensitive OR across repeated `--query` terms | AND semantics | `Prior decisions` searches combine old names, new names, and multilingual synonyms (e.g., `courier` OR `dispatch`). |
| Multi-runtime batch scenarios | Separate single-command `"freeze-batch"` and `"verify-batch"` cases | Extending `CliScenario` with multi-step execution | Keeps `check-tool-runtime.ts` minimal while testing both CLI invocations under `bun`, `node24`, and `node26`. |

## Acceptance criteria

| ID | Verification and concrete scenario | Distinguishing counterexample |
| --- | --- | --- |
| `W2-01` | Run `scripts/check-spec-integrity-v2.test.ts` testing `freeze-batch` and `verify-batch`: (a) freezes spec + sources + absent entry into a new external `0o444` directory with `MANIFEST.txt`, returning `manifest` text and verifying written bytes by disk read-back + `(mode & 0o222) === 0`; (b) freezes an in-place reopened spec's pre-edit body via external `--original-file` + `--original-spec` + `--original-rev` + French `## État de la revue` heading under `__original__/` + `ORIGINAL.json` outside `MANIFEST.txt`, and `verify-batch` returns `ok: true` and `originalVerified: true`; (c) negative controls fail exit `1`: existing `--batch-dir`, inside-repo `--batch-dir`, repo-ancestor `--batch-dir`, symlinked `--batch-dir` with trailing slash, reserved paths (`MANIFEST.txt`, `ORIGINAL.json`, `__original__/x.md`) in `--spec`/`--source`/`--absent`/`--original-spec`, duplicate paths across `--spec`/`--source`/`--absent`, `--original-file` inside `batchDir`, tampered frozen file, writable frozen file (`chmod 0o644`), writable/corrupted `MANIFEST.txt` (incl. `\r`, blank line, invalid digest), writable/corrupted `ORIGINAL.json` (bad `path`/`rev`/`heading`/`bodySha256`/`frozenRelPath` returning `originalVerified: false`), drifted **live spec body**, drifted live source, appeared absent file, tampered `__original__` copy, and FIFO/symlink/`nlink > 1` inputs (including `--original-file`); (d) rollback after mid-batch failure leaves zero leftover `batchDir`; (e) partial `--original-*` flags or invalid `--original-heading` exit `2`. | Overwrites existing `--batch-dir`, deletes a pre-existing dir on `EEXIST` race, reads reopened original from live `--root`, puts `__original__` inside `MANIFEST.txt`, accepts reserved paths, misses writable/corrupted `MANIFEST.txt` or `ORIGINAL.json`, misses live spec body drift, follows trailing-slash symlink, or hangs on a FIFO. |
| `W2-02` | Run `scripts/check-spec-integrity-v2.test.ts` testing `scan-specs`: (a) absent directory returns `ok: true, directoryStatus: "absent", complete: true`; (b) present directory with zero matches returns `directoryStatus: "present", matchedCount: 0, complete: true`; (c) repeated `--query` performs case-insensitive OR matching across path/title/body (including fenced criterion IDs; `matches: []` for path-only hits) with bounded excerpts (`<= maxMatches`, `<= 160` chars) and CRLF line splitting; (d) `title`, `hasPriorDecisions`, `linkedSpecs`, and `escapingLinks` ignore fenced code blocks, skip URI schemes (`http:`, `https:`, `mailto:`) and `#anchor`-only links, and never read link targets; (e) symlinked year dir, symlinked `.md` file, FIFO, `nlink > 1`, and unreadable subdirectory (skipped only if running as root UID `0`) are recorded in `unsafeEntries` with `ok: true, complete: false` (exit `0`) without following, hanging, or hiding safe specs; (f) symlinked top-level `--dir` or `--root` exits `1`; (g) invalid `--max-matches` (`"5abc"`, `"0"`, `"51"`) and empty `--query ""` exit `2`. | Conflates absent dir with 0 matches, follows a symlinked year dir, crashes on unreadable subdirectory hiding safe specs, hangs on a FIFO, parses fenced headings as metadata, treats `https:` links as `escapingLinks`, reads an escaping link target, uses AND semantics, or accepts `"5abc"` via `parseInt`. |
| `W2-03` | Run `scripts/check-mirage-config.test.ts` testing `stat-identity`: (a) absent path without `--expect-*` returns `ok: true, exists: false`; (b) absent path with `--expect-sha256` exits `1`; (c) existing file returns exact `(dev, ino, nlink, size, sha256)`; (d) matching `--expect-dev`/`--expect-ino`/`--expect-sha256` exits `0`; (e) rename-swap with **identical bytes** fails `--expect-ino` (exit `1`); (f) modified bytes fail `--expect-sha256` (exit `1`); (g) symlink, `nlink > 1`, FIFO, and escaping path fail exit `1` without hanging; (h) malformed `--expect-dev`/`--expect-sha256` exits `2`. | Accepts identical bytes under a new inode, returns `ok: true` when expected file vanished, hangs on FIFO, or exits `0`/`1` on malformed flag syntax. |
| `W2-04` | Run `scripts/check-plugin-v2.test.ts` and `scripts/check-spec-integrity-v2.test.ts`: `writing.md` includes `## Micro-specification profile` referencing all 5 required sections, exact `parseReviewSection` lines, and `reviewer.md`'s 7 triggers with zero code fences / HTML comments; `design.md` references the profile with zero backticked `/` paths; a real ~20-line micro-spec fixture passes `spec-integrity.mts hash` and `verify-spec` with `Exempted`. | `writing.md` contains a code fence or HTML comment, omits exact `parseReviewSection` syntax, `design.md` triggers `unsafe path`, or the micro-spec blueprint fails `verify-spec`. |
| `W2-05` | Run `scripts/check-plugin-v2.test.ts` and measure byte sizes: `shape`, `setup`, `retro`, and `design` explicitly reference the new helpers (`scan-specs`, `freeze-batch`, `verify-batch`, `stat-identity` as applicable); combined size of `mirage/skills/{mode,shape,setup,retro}/SKILL.md` + `mirage/procedures/design.md` is strictly **< 38,902 bytes** (Wave 1 baseline); `mirage/` remains strictly **30 functional / 37 total files**; all existing & new structural assertions (incl. `#prior-decisions`, `#review-inputs`, 4 procedure headings, `W1-06`, inline consultation link, fail-closed rule) pass. | Any skill omits its new helper reference, combined size stays `>= 38,902` bytes, file count changes, or an existing structural guard/anchor is dropped. |
| `W2-06` | Run `scripts/check-tool-runtime.ts` (and `scripts/check-matrix.test.ts`) across `bun`, `node24`, and `node26`: `scan-specs`, `freeze-batch`, `verify-batch`, and `stat-identity` execute and pass semantic parity across all 3 engines (with `dev`, `ino`, and `batchDir` normalized in `reconcileToolParity()`), clean up `<dir>/review-batch` in `finally`, and `verifyCommonJsAncestor()` remains green. | Any new CLI case is unregistered in `test-suite-inventory.json`, diverges across `bun`/`node24`/`node26`, collides with `tampered-source`, leaks `0o444` temp dirs, or fails parity due to unnormalized `dev`/`ino`/`batchDir`. |
| `W2-07` | Inspect `git diff --name-only cb02a81ef2211972d48753d03131fb1a1f741b40..HEAD`: zero edits to the 4 plugin manifests, `CHANGELOG.md`, `package.json`, `bun.lock`, `.dagger/bun.lock`, `tsconfig.json`, `tsconfig.mirage.json`, `mirage/skills/help/SKILL.md`, `mirage/roles/reviewer.md`, `mirage/roles/verifier.md`, or historical specs. | Any forbidden manifest, lockfile, changelog, role, or historical spec is modified. |
| `W2-08` | Run `bun run check:types`, `bun run check:docs` (`0 problems`), `bun run check` (without `.git` in `sets.repo`), and `dagger check` across all 4 lanes (plus uncached `dagger call ci-evidence`): zero failures, zero skipped suites. | Any type error, broken doc link/anchor, test failure, or Dagger lane failure. |

## Risks and rollback

- **Risk — Over-compressing `SKILL.md` / `design.md` breaks structural guards:** **Mitigation:** `scripts/check-plugin-v2.test.ts` enforces every contract marker verbatim; all edits are verified by the full suite before committing.
- **Risk — `chmod 0o444` cleanup in tests, `check-tool-runtime.ts`, and `freeze-batch` rollback:** **Mitigation:** `freeze-batch` tracks `createdBatchDir` strictly after non-recursive `mkdirSync` and, like test `finally` blocks, explicitly `chmod`s files writable (`0o644`) / directories (`0o755`) before `rmSync`.
- **Risk — Cross-engine parity noise from `dev`/`ino`/`batchDir`:** **Mitigation:** Normalize only those three OS/temp-dependent keys inside `reconcileToolParity()` while comparing every deterministic field verbatim.
- **Risk — Stacked PR rebase after PR #68 merges:** **Mitigation:** Keep Wave 2 cleanly isolated on its own branch stacked on `plugin_improvement_audit`; rebase onto `main` once PR #68 merges.
- **Rollback:** Revert the single Wave 2 PR cleanly without touching Wave 1, historical specs, manifest versions, or `CHANGELOG.md`.

## Review status

- Verdict: `Ready for approval (0 blockers)`
- Body SHA-256: `0ce998f2fe048e2cc39e70cc1a936450af65a544bd6b37538693baa449884363`
- Manifest SHA-256: `7284f7aa0192d734ab58c171235086d1aa1cbbab02616db811884533c35fe7d6`
- Base revision: `cb02a81ef2211972d48753d03131fb1a1f741b40`
- Coverage: `29/29` manifest entries `READ_FULL`, `0` omitted.
- Zero drift verified before and after `W2-R2` across all 29 live and frozen `0o444` snapshot entries.

### Review rounds

1. **`W2-R1` (`de39875f-7fe4-415c-816b-5fc07d5a2c39`):** `Not ready for approval (4 blockers)` (`W2-R1-H01`, `W2-R1-M01`, `W2-R1-M02`, `W2-R1-M03`, plus non-blocking `W2-R1-M04`, `W2-R1-M05`, `W2-R1-L01`–`L03`). All resolved in the `W2-R2` revision.
2. **`W2-R2` (`e694de20-e1d8-47b7-9a86-2e34a1dfa48d`, fresh session):** `Ready for approval (0 blockers)`, confirming resolution of all `W2-R1` blockers and non-blocking notes with zero new blocking findings.

### Non-blocking implementation reminders (`W2-R2`)

- **`W2-R2-L01`:** Clean up `--rev` exit-code wording (`1` matching `hashSpec`, vs `2` for `--original-rev` syntax).
- **`W2-R2-L02`:** In `scan-specs` lexical link classification, check leading `/` and `\` before `posix.join`, and enforce `resolved === dir || resolved.startsWith(dir + "/")`.
- **`W2-R2-L03`:** Pass `dir` into `specCases(project, dir)` in `scripts/check-tool-runtime.ts` with a small `docs/specs/...` fixture so `"scan-specs"` covers `directoryStatus: "present"`; optionally inject a test hook in `freezeBatch` to deterministically test the `EEXIST` race.
- **`W2-R2-L04`:** Keep the `# Title` example inline in backticks inside `mirage/references/writing.md` (not at column 0) to keep the single-H1 guard at `1`, and avoid forbidden placeholder words or `https?://` literals.
- **`W2-R2-L05`:** Keep `!Number.isSafeInteger(...)` check on non-bigint `fstatSync(fd)` values in `stat-identity`.
- **`W2-R2-L06`:** In `W2-04`, verify both `verify-spec` (`ok: true`) and an explicit assertion on the fixture's `Exempted` status and rationale.
- **`W2-R2-L07`:** Optionally reject `--dir ""` with exit `2` in `scan-specs` for parity with `--query ""`.

### Review limits and isolation

- Documentary review exclusively over the 29 frozen `0o444` snapshot entries at `cb02a81ef2211972d48753d03131fb1a1f741b40`; no tests, builds, `bun`, `node`, `dagger`, `git`, or live clients (`Codex`, `Claude Code`, `Cursor`, `Antigravity`) were executed during design review.
- Host isolation note: `research` subagent declares `run_command` and lazy MCP tools (not kernel-blocked by the host); effective read-only compliance was maintained using read-only commands scoped strictly to `/private/tmp/mirage-review-W2-R2/` with zero writes, zero repo reads, and zero network/MCP calls.

```text
docs/specs/2026/12/2026-12-30-spec-helpers-and-daily-ux.md body 0ce998f2fe048e2cc39e70cc1a936450af65a544bd6b37538693baa449884363
docs/specs/2026/12/2026-12-23-mirage-2.md cb02a81ef2211972d48753d03131fb1a1f741b40 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md cb02a81ef2211972d48753d03131fb1a1f741b40 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md cb02a81ef2211972d48753d03131fb1a1f741b40 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md cb02a81ef2211972d48753d03131fb1a1f741b40 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md cb02a81ef2211972d48753d03131fb1a1f741b40 8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md cb02a81ef2211972d48753d03131fb1a1f741b40 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
docs/specs/2026/12/2026-12-28-shape-skill.md cb02a81ef2211972d48753d03131fb1a1f741b40 1ea394f9edba41f013ce89a2506f18bc90e17dfe108b3df137fd0299586ae689
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md cb02a81ef2211972d48753d03131fb1a1f741b40 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
docs/specs/2026/12/2026-12-29-native-typescript-and-ci-unification.md cb02a81ef2211972d48753d03131fb1a1f741b40 2c5c51972edc7b5125e28ee1fe2f98643d48af4d364e976288c83c3420dd83ec
docs/specs/2026/12/2026-12-29-automated-micro-releases.md cb02a81ef2211972d48753d03131fb1a1f741b40 5648d9c173378a65c8236619efbd7abc5218565dbdac431cf2f913986cc8ac61
docs/specs/2026/12/2026-12-30-tool-reliability-and-config-wiring.md cb02a81ef2211972d48753d03131fb1a1f741b40 6fe3cd59c19e855c96f302d23b85db82fccd5807de8de743a4b811601e9ca393
mirage/scripts/_confined.mts cb02a81ef2211972d48753d03131fb1a1f741b40 099f8afe10600d6dff6141325bbd775a158e8c1902f19530bcb267b3ca022e8a
mirage/scripts/spec-integrity.mts cb02a81ef2211972d48753d03131fb1a1f741b40 72bf04bf4c0e5c3888663a66a66dc99c14090d784b06b82006969fb50f92672f
mirage/scripts/mirage-config.mts cb02a81ef2211972d48753d03131fb1a1f741b40 7597d7477c3aed0e89d296e2768c7259d2ae3bc1873174eabb78db15aa1d6ea5
mirage/references/writing.md cb02a81ef2211972d48753d03131fb1a1f741b40 cbf02e28a43f10e61191d3baab3fc3886c97cdfc81af308b21dacdbe8673d5fc
mirage/procedures/design.md cb02a81ef2211972d48753d03131fb1a1f741b40 ed5baccec8c9095ec4369783aa8d33a947ade4b7115d7839c483ff2811148f0d
mirage/roles/reviewer.md cb02a81ef2211972d48753d03131fb1a1f741b40 10e696c4a8e597ab7e810f4dc751775cf7c6d6ffc9b2c9188e2b3d1992df7151
mirage/skills/mode/SKILL.md cb02a81ef2211972d48753d03131fb1a1f741b40 bcc0470a4dbdf977f7028a2bdfb5b6e06226e60e21a758c1d185fcc403557b1a
mirage/skills/shape/SKILL.md cb02a81ef2211972d48753d03131fb1a1f741b40 2074d0162e7be90d14720906af6aed9dd61ecb030b5f466856663719da373291
mirage/skills/setup/SKILL.md cb02a81ef2211972d48753d03131fb1a1f741b40 fcf1cb0ae2c8d2e7945f9c214c266f6b1bb96ff95f8272eb29f3e52d738e9f79
mirage/skills/retro/SKILL.md cb02a81ef2211972d48753d03131fb1a1f741b40 66264af698b465a6d1083f43b72754ef7e4adee8776eca0255e76e8ddb38fc28
scripts/check-plugin-v2.test.ts cb02a81ef2211972d48753d03131fb1a1f741b40 6793921054d7ca8bca84d64ae8f785d6cab598b50929ad9fce6809f0dbae934c
scripts/check-spec-integrity-v2.test.ts cb02a81ef2211972d48753d03131fb1a1f741b40 d84d9f1b25282c4f107f097a1adefa8dedae5ff0731758b676bc6aeed2b8ab93
scripts/check-mirage-config.test.ts cb02a81ef2211972d48753d03131fb1a1f741b40 15044b8c5ec432f4f1fd4955845c4f5d39a29febd8060c6ce5043048d4de472f
scripts/check-tool-runtime.ts cb02a81ef2211972d48753d03131fb1a1f741b40 cf888e60f8a180c50a43b791cef72aa74aa4d6ceb96d0aa7edb1637007afbb69
scripts/test-suite-inventory.json cb02a81ef2211972d48753d03131fb1a1f741b40 092ccbd174b70f357fd129fbb97ea6227e18e540129f33441751326739d33bfe
scripts/check-docs-v2.test.ts cb02a81ef2211972d48753d03131fb1a1f741b40 1a8c727fb711885880b3f35a773b94df12a47bf9fdbee4ec3f1b6c672fd79f76
docs/08-verification.md cb02a81ef2211972d48753d03131fb1a1f741b40 e3dd7e82dbcfd0c7802151ac04dc4052ba902131e0e3297217a2982ce68d9b69
```
