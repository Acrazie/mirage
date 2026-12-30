#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface DirectoryCompareResult {
  ok: boolean;
  filesChecked: number;
  mismatches: string[];
}

export interface ClientCheckResult {
  cli: string;
  version: string | null;
  packaging: "Verified" | "Unverified" | "Failed";
  liveLlmTurns: "Unverified";
  details: string;
  cacheDir?: string;
  filesChecked?: number;
}

const DEFAULT_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_MIRAGE_FILES = 37;

function sha256Buffer(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function collectRegularFiles(rootDir: string): { files: Map<string, string>; errors: string[] } {
  const files = new Map<string, string>();
  const errors: string[] = [];

  const visit = (current: string): void => {
    let entries: string[];
    try {
      entries = readdirSync(current).sort();
    } catch (err) {
      errors.push(`unreadable directory ${relative(rootDir, current) || "."}: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    for (const name of entries) {
      const full = join(current, name);
      const rel = relative(rootDir, full).replaceAll("\\", "/");
      let st;
      try {
        st = lstatSync(full);
      } catch (err) {
        errors.push(`unreadable entry ${rel}: ${err instanceof Error ? err.message : String(err)}`);
        continue;
      }
      if (st.isSymbolicLink()) {
        errors.push(`symlink forbidden: ${rel}`);
        continue;
      }
      if (st.isDirectory()) {
        visit(full);
      } else if (st.isFile()) {
        files.set(rel, sha256Buffer(readFileSync(full)));
      } else {
        errors.push(`non-regular file forbidden: ${rel}`);
      }
    }
  };

  visit(rootDir);
  return { files, errors };
}

export function compareDirectoryFiles(sourceDir: string, cacheDir: string): DirectoryCompareResult {
  const mismatches: string[] = [];
  if (!existsSync(sourceDir) || !lstatSync(sourceDir).isDirectory()) {
    return { ok: false, filesChecked: 0, mismatches: [`source directory missing: ${sourceDir}`] };
  }
  if (!existsSync(cacheDir) || !lstatSync(cacheDir).isDirectory()) {
    return { ok: false, filesChecked: 0, mismatches: [`cache directory missing: ${cacheDir}`] };
  }

  const src = collectRegularFiles(sourceDir);
  const dst = collectRegularFiles(cacheDir);
  mismatches.push(...src.errors.map((e) => `source: ${e}`));
  mismatches.push(...dst.errors.map((e) => `cache: ${e}`));

  const allKeys = [...new Set([...src.files.keys(), ...dst.files.keys()])].sort();
  let filesChecked = 0;
  for (const rel of allKeys) {
    const srcHash = src.files.get(rel);
    const dstHash = dst.files.get(rel);
    if (srcHash === undefined) {
      mismatches.push(`extra file in cache: ${rel}`);
    } else if (dstHash === undefined) {
      mismatches.push(`missing file in cache: ${rel}`);
    } else {
      filesChecked += 1;
      if (srcHash !== dstHash) {
        mismatches.push(`digest mismatch: ${rel}`);
      }
    }
  }

  return { ok: mismatches.length === 0, filesChecked, mismatches };
}

function commandVersion(bin: string, args: string[] = ["--version"]): string | null {
  const res = spawnSync(bin, args, { encoding: "utf8", timeout: 10_000 });
  if (res.error || res.status !== 0) return null;
  const line = (res.stdout || res.stderr).trim().split(/\r?\n/)[0] ?? "";
  return line.length > 0 ? line : null;
}

function hasBinary(bin: string): boolean {
  const res = spawnSync("which", [bin], { encoding: "utf8", timeout: 5_000 });
  return !res.error && res.status === 0 && res.stdout.trim().length > 0;
}

function withTempHome<T>(prefix: string, fn: (home: string) => T): T {
  const home = mkdtempSync(join(realpathSync(tmpdir()), prefix));
  try {
    return fn(home);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function checkAntigravity(repoRoot: string): ClientCheckResult {
  if (!hasBinary("agy")) {
    return { cli: "agy", version: null, packaging: "Unverified", liveLlmTurns: "Unverified", details: "agy CLI not installed locally" };
  }
  const version = commandVersion("agy");
  return withTempHome("mirage-agy-check-", (home) => {
    const res = spawnSync("agy", ["plugin", "validate", join(repoRoot, "mirage"), "--strict", "--json"], {
      cwd: repoRoot,
      env: { ...process.env, HOME: home },
      encoding: "utf8",
      timeout: 30_000,
    });
    if (res.error || res.status !== 0) {
      return {
        cli: "agy",
        version,
        packaging: "Failed",
        liveLlmTurns: "Unverified",
        details: `agy plugin validate failed (exit ${res.status}): ${(res.stderr || res.stdout).trim().slice(0, 300)}`,
      };
    }
    let parsed: { components?: { skills?: number }; findings?: Array<{ severity?: string; message?: string }> };
    try {
      parsed = JSON.parse(res.stdout) as typeof parsed;
    } catch (err) {
      return {
        cli: "agy",
        version,
        packaging: "Failed",
        liveLlmTurns: "Unverified",
        details: `malformed agy JSON output: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
    const badFindings = (parsed.findings ?? []).filter((f) => f.severity === "error" || f.severity === "warning");
    const skillCount = parsed.components?.skills ?? 0;
    if (badFindings.length > 0 || skillCount !== 5) {
      return {
        cli: "agy",
        version,
        packaging: "Failed",
        liveLlmTurns: "Unverified",
        details: `skills=${skillCount}, error/warning findings=${JSON.stringify(badFindings)}`,
      };
    }
    return {
      cli: "agy",
      version,
      packaging: "Verified",
      liveLlmTurns: "Unverified",
      details: "agy plugin validate mirage --strict --json passed (skills=5, 0 errors, 0 warnings)",
    };
  });
}

function checkClaudeCode(repoRoot: string): ClientCheckResult {
  if (!hasBinary("claude")) {
    return { cli: "claude", version: null, packaging: "Unverified", liveLlmTurns: "Unverified", details: "claude CLI not installed locally" };
  }
  const version = commandVersion("claude");
  return withTempHome("mirage-claude-check-", (home) => {
    const env = { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") };
    const pluginRes = spawnSync("claude", ["plugin", "validate", join(repoRoot, "mirage")], {
      cwd: repoRoot,
      env,
      encoding: "utf8",
      timeout: 30_000,
    });
    const marketRes = spawnSync("claude", ["plugin", "validate", repoRoot], {
      cwd: repoRoot,
      env,
      encoding: "utf8",
      timeout: 30_000,
    });
    const combined = `${pluginRes.stdout}\n${pluginRes.stderr}\n${marketRes.stdout}\n${marketRes.stderr}`;
    if (pluginRes.error || pluginRes.status !== 0 || marketRes.error || marketRes.status !== 0) {
      return {
        cli: "claude",
        version,
        packaging: "Failed",
        liveLlmTurns: "Unverified",
        details: `claude plugin validate failed (plugin=${pluginRes.status}, root=${marketRes.status})`,
      };
    }
    if (/has no line that installs/i.test(combined)) {
      return {
        cli: "claude",
        version,
        packaging: "Failed",
        liveLlmTurns: "Unverified",
        details: "claude plugin validate reported missing one-step marketplace install line advice",
      };
    }
    return {
      cli: "claude",
      version,
      packaging: "Verified",
      liveLlmTurns: "Unverified",
      details: "claude plugin validate mirage and root marketplace passed (0 errors, 0 missing-install-line advice)",
    };
  });
}

function checkCodex(repoRoot: string): ClientCheckResult {
  if (!hasBinary("codex")) {
    return { cli: "codex", version: null, packaging: "Unverified", liveLlmTurns: "Unverified", details: "codex CLI not installed locally" };
  }
  const version = commandVersion("codex");
  return withTempHome("mirage-codex-check-", (codexHome) => {
    const env = { ...process.env, CODEX_HOME: codexHome };
    const run = (args: string[]) =>
      spawnSync("codex", args, { cwd: repoRoot, env, encoding: "utf8", timeout: 30_000 });

    const doctor = run(["plugin", "marketplace", "list"]);
    if (doctor.status !== 0 || !doctor.stdout.includes("No plugin marketplaces in scope.")) {
      return { cli: "codex", version, packaging: "Failed", liveLlmTurns: "Unverified", details: `doctor failed: ${doctor.stdout} ${doctor.stderr}`.trim() };
    }
    const addMkt = run(["plugin", "marketplace", "add", repoRoot]);
    if (addMkt.status !== 0) {
      return { cli: "codex", version, packaging: "Failed", liveLlmTurns: "Unverified", details: `marketplace add failed: ${addMkt.stderr}`.trim() };
    }
    const listBefore = run(["plugin", "list", "--marketplace", "mirage"]);
    if (listBefore.status !== 0 || !listBefore.stdout.includes("mirage@mirage")) {
      return { cli: "codex", version, packaging: "Failed", liveLlmTurns: "Unverified", details: `discovery failed: ${listBefore.stdout}`.trim() };
    }
    const addPlugin = run(["plugin", "add", "mirage@mirage"]);
    if (addPlugin.status !== 0) {
      return { cli: "codex", version, packaging: "Failed", liveLlmTurns: "Unverified", details: `plugin add failed: ${addPlugin.stderr}`.trim() };
    }

    const cacheParent = join(codexHome, "plugins", "cache", "mirage", "mirage");
    if (!existsSync(cacheParent)) {
      return { cli: "codex", version, packaging: "Failed", liveLlmTurns: "Unverified", details: `cache parent missing: ${cacheParent}` };
    }
    const entries = readdirSync(cacheParent).sort();
    if (entries.length !== 1 || !entries[0]) {
      return { cli: "codex", version, packaging: "Failed", liveLlmTurns: "Unverified", details: `expected 1 cache entry, found ${entries.length}: ${entries.join(", ")}` };
    }
    const cacheKey = entries[0];
    const discoveredCacheDir = join(cacheParent, cacheKey);
    const cmp = compareDirectoryFiles(join(repoRoot, "mirage"), discoveredCacheDir);
    if (!cmp.ok || cmp.filesChecked !== EXPECTED_MIRAGE_FILES) {
      return {
        cli: "codex",
        version,
        packaging: "Failed",
        liveLlmTurns: "Unverified",
        cacheDir: cacheKey,
        filesChecked: cmp.filesChecked,
        details: `cache mismatch (filesChecked=${cmp.filesChecked}, expected=${EXPECTED_MIRAGE_FILES}): ${cmp.mismatches.join("; ")}`,
      };
    }

    const removePlugin = run(["plugin", "remove", "mirage@mirage"]);
    const removeMkt = run(["plugin", "marketplace", "remove", "mirage"]);
    const emptyCheck = run(["plugin", "marketplace", "list"]);
    if (
      removePlugin.status !== 0 ||
      existsSync(discoveredCacheDir) ||
      removeMkt.status !== 0 ||
      emptyCheck.status !== 0 ||
      !emptyCheck.stdout.includes("No plugin marketplaces in scope.")
    ) {
      return {
        cli: "codex",
        version,
        packaging: "Failed",
        liveLlmTurns: "Unverified",
        cacheDir: cacheKey,
        filesChecked: cmp.filesChecked,
        details: "cleanup/removal lifecycle verification failed",
      };
    }

    return {
      cli: "codex",
      version,
      packaging: "Verified",
      liveLlmTurns: "Unverified",
      cacheDir: cacheKey,
      filesChecked: cmp.filesChecked,
      details: `isolated lifecycle passed; cache key ${cacheKey} matched all ${cmp.filesChecked} files byte-for-byte`,
    };
  });
}

function checkCursor(): ClientCheckResult {
  if (!hasBinary("cursor")) {
    return {
      cli: "cursor",
      version: null,
      packaging: "Unverified",
      liveLlmTurns: "Unverified",
      details: "cursor CLI not installed locally",
    };
  }
  return {
    cli: "cursor",
    version: null,
    packaging: "Unverified",
    liveLlmTurns: "Unverified",
    details: "cursor GUI binary found; no headless plugin validator verified",
  };
}

export function verifyClientsLive(repoRoot: string = DEFAULT_REPO_ROOT): {
  ok: boolean;
  clients: Record<"antigravity" | "claudeCode" | "codex" | "cursor", ClientCheckResult>;
} {
  const clients = {
    antigravity: checkAntigravity(repoRoot),
    claudeCode: checkClaudeCode(repoRoot),
    codex: checkCodex(repoRoot),
    cursor: checkCursor(),
  };
  const ok = Object.values(clients).every((c) => c.packaging !== "Failed");
  return { ok, clients };
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  }
}

if (isDirectExecution()) {
  const asJson = process.argv.includes("--json");
  const report = verifyClientsLive(DEFAULT_REPO_ROOT);
  if (asJson) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    for (const [name, c] of Object.entries(report.clients)) {
      console.log(`${name}: packaging=${c.packaging} liveLlmTurns=${c.liveLlmTurns} version=${c.version ?? "n/a"} — ${c.details}`);
    }
  }
  process.exit(report.ok ? 0 : 1);
}
