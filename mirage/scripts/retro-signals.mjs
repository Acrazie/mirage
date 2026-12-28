#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_CONFIG_PATH = ".mirage/config.toml";
const STATE_REL_PATH = ".mirage/state.json";
const MAX_SIGNALS = 200;
const DEFAULT_GIT_LIMIT = 30;
const DEFAULT_GH_LIMIT = 20;
const DEFAULT_SOURCES = ["git-history", "ci-failures", "session-transcripts"];
const DEFAULT_LAYERS = ["linter", "hooks", "skills", "agents-md"];
const LAYER_PRECEDENCE = {
  "redundant-tests": "linter",
  "escape-hatch-comments": "linter",
  "skipped-verification": "hooks",
  "ci-failure": "hooks",
  "ignored-repo-tool": "skills",
  "stale-verification-docs": "skills",
  "repeated-steering": "agents-md",
  "fix-commit": "skills",
  "revert-commit": "hooks",
};

class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

function sha256Text(text) {
  return createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isInsideRoot(canonicalRoot, candidateRealPath) {
  return candidateRealPath === canonicalRoot || candidateRealPath.startsWith(canonicalRoot + sep);
}

function validateRelativePathSyntax(relPath) {
  if (typeof relPath !== "string" || relPath.length === 0) return "Path must be a non-empty relative path";
  if (relPath.includes("\0") || relPath.includes("\\") || relPath.startsWith("/") || relPath.endsWith("/")) {
    return `Invalid relative path: ${relPath}`;
  }
  for (const seg of relPath.split("/")) {
    if (!seg || seg === "." || seg === "..") return `Invalid path segment in: ${relPath}`;
  }
  return null;
}

function checkConfinedPath(root, relPath, mode = "read") {
  const syntaxError = validateRelativePathSyntax(relPath);
  if (syntaxError) return { ok: false, reason: syntaxError };
  let canonicalRoot;
  try {
    const rootStat = lstatSync(root);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      return { ok: false, reason: "Repository root must be a non-symlink directory" };
    }
    canonicalRoot = realpathSync(root);
  } catch (err) {
    return { ok: false, reason: `Unreadable repository root: ${err.code || err.message}` };
  }
  const segments = relPath.split("/");
  const resolved = resolve(canonicalRoot, ...segments);
  if (!isInsideRoot(canonicalRoot, resolved)) return { ok: false, reason: `Path escapes root: ${relPath}` };
  let current = canonicalRoot;
  let allParentsExist = true;
  for (let i = 0; i < segments.length - 1; i++) {
    current = join(current, segments[i]);
    let st;
    try {
      st = lstatSync(current);
    } catch (err) {
      if (err?.code === "ENOENT" && mode === "create") {
        allParentsExist = false;
        break;
      }
      return { ok: false, reason: `Missing or unreadable parent: ${segments.slice(0, i + 1).join("/")}` };
    }
    if (st.isSymbolicLink() || !st.isDirectory()) {
      return { ok: false, reason: `Unsafe parent component: ${segments.slice(0, i + 1).join("/")}` };
    }
    if (!isInsideRoot(canonicalRoot, realpathSync(current))) {
      return { ok: false, reason: `Parent escapes root: ${segments.slice(0, i + 1).join("/")}` };
    }
  }
  if (!allParentsExist) return { ok: true, exists: false, resolvedPath: resolved, canonicalRoot };
  let st;
  try {
    st = lstatSync(resolved);
  } catch (err) {
    if (err?.code === "ENOENT" && mode === "create") {
      return { ok: true, exists: false, resolvedPath: resolved, canonicalRoot };
    }
    return { ok: false, reason: `Target missing or unreadable: ${relPath}` };
  }
  if (st.isSymbolicLink() || !st.isFile() || st.nlink > 1) {
    return { ok: false, reason: `Unsafe destination file: ${relPath}` };
  }
  if (!isInsideRoot(canonicalRoot, realpathSync(resolved))) {
    return { ok: false, reason: `Target escapes root: ${relPath}` };
  }
  return { ok: true, exists: true, resolvedPath: resolved, canonicalRoot };
}

function classifyCommitMessage(subject) {
  const lower = subject.toLowerCase();
  if (/^revert\b|\brevert\s+commit\b/.test(lower)) return "revert-commit";
  if (/^fix(?:\([^)]*\))?!?:|\bhotfix\b|\bregression\b/.test(lower)) return "fix-commit";
  if (/\b(?:stale|outdated)\b.*\b(?:doc|docs|skill|verify)\b/.test(lower)) return "stale-verification-docs";
  if (/\b(?:workaround|hack|suppress)\b/.test(lower)) return "escape-hatch-comments";
  return null;
}

export function parseGitLogOutput(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) return [];
  const signals = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split("\t");
    const sha = (parts[0] ?? "").trim();
    const date = (parts[1] ?? "").trim();
    const subject = parts.slice(2).join("\t").trim();
    if (!sha || !subject) continue;
    const category = classifyCommitMessage(subject);
    if (!category) continue;
    signals.push({
      source: "git-history",
      category,
      summary: subject.slice(0, 120),
      timestamp: date || null,
      ref: sha.slice(0, 12),
      critical: category === "revert-commit",
    });
  }
  return signals;
}

export function parseGhRunsJson(raw) {
  let runs;
  try {
    runs = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
  if (!Array.isArray(runs)) return [];
  const signals = [];
  for (const run of runs) {
    if (!isPlainObject(run)) continue;
    const conclusion = String(run.conclusion ?? "").toLowerCase();
    if (conclusion !== "failure" && conclusion !== "timed_out" && conclusion !== "cancelled") continue;
    const name = String(run.name ?? "CI workflow").trim();
    signals.push({
      source: "ci-failures",
      category: "ci-failure",
      summary: `${name} (${conclusion})`,
      timestamp: typeof run.createdAt === "string" ? run.createdAt : null,
      ref: String(run.databaseId ?? run.headSha ?? "unknown"),
      critical: conclusion === "failure",
    });
  }
  return signals;
}

export function parseTranscriptEntries(raw, ref = "transcript") {
  if (typeof raw !== "string" || raw.trim().length === 0) return [];
  const signals = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isPlainObject(entry)) continue;
    const text = String(entry.text ?? entry.message ?? entry.summary ?? "").trim();
    const isError = entry.is_error === true || entry.isError === true;
    const lower = text.toLowerCase();
    let category = null;
    if (isError && /\b(?:test|verify|check|lint|typecheck)\b/.test(lower)) {
      category = "skipped-verification";
    } else if (/\b(?:again|already asked|stop doing|repeat|correction)\b/.test(lower)) {
      category = "repeated-steering";
    } else if (/\b(?:stale|outdated)\b.*\b(?:skill|verify|doc)\b/.test(lower)) {
      category = "stale-verification-docs";
    } else if (/\b(?:ignored tool|instead of|generic search)\b/.test(lower)) {
      category = "ignored-repo-tool";
    } else if (/\b(?:redundant test|duplicate test)\b/.test(lower)) {
      category = "redundant-tests";
    } else if (/\b(?:workaround|escape hatch|suppress)\b/.test(lower)) {
      category = "escape-hatch-comments";
    }
    if (!category) continue;
    signals.push({
      source: "session-transcripts",
      category,
      summary: (text || category).slice(0, 120),
      timestamp: typeof entry.timestamp === "string" ? entry.timestamp : null,
      ref,
      critical: isError,
    });
  }
  return signals;
}

export function routeToInversePyramid(category, allowedLayers = DEFAULT_LAYERS) {
  const preferred = LAYER_PRECEDENCE[category] ?? "agents-md";
  if (allowedLayers.includes(preferred)) return preferred;
  const idx = DEFAULT_LAYERS.indexOf(preferred);
  for (let i = idx + 1; i < DEFAULT_LAYERS.length; i++) {
    if (allowedLayers.includes(DEFAULT_LAYERS[i])) return DEFAULT_LAYERS[i];
  }
  return allowedLayers[0] ?? "agents-md";
}

export function clusterSignals(rawSignals, { nowIso, allowedLayers = DEFAULT_LAYERS } = {}) {
  const now = nowIso ?? new Date().toISOString();
  const buckets = new Map();
  for (const sig of rawSignals) {
    const key = `${sig.source}::${sig.category}::${sig.summary.toLowerCase().replace(/\s+/g, " ").trim()}`;
    const ts = sig.timestamp ?? now;
    if (!buckets.has(key)) {
      buckets.set(key, {
        id: `sig-${sha256Text(key).slice(0, 10)}`,
        source: sig.source,
        category: sig.category,
        layer: routeToInversePyramid(sig.category, allowedLayers),
        summary: sig.summary,
        count: 0,
        critical: false,
        firstSeenAt: ts,
        lastSeenAt: ts,
        refs: [],
      });
    }
    const item = buckets.get(key);
    item.count++;
    if (sig.critical) item.critical = true;
    if (ts < item.firstSeenAt) item.firstSeenAt = ts;
    if (ts > item.lastSeenAt) item.lastSeenAt = ts;
    if (sig.ref && !item.refs.includes(sig.ref) && item.refs.length < 10) {
      item.refs.push(sig.ref);
    }
  }
  return [...buckets.values()]
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .slice(0, MAX_SIGNALS);
}

function readMinimalRetroConfig(canonicalRoot, configPath) {
  const defaults = { sources: [...DEFAULT_SOURCES], layers: [...DEFAULT_LAYERS], excludePaths: [] };
  const check = checkConfinedPath(canonicalRoot, configPath, "read");
  if (!check.ok || !check.exists) return defaults;
  const text = readFileSync(check.resolvedPath, "utf8");
  let inRetro = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    if (line.startsWith("[")) {
      inRetro = line === "[retro]";
      continue;
    }
    if (!inRetro) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!val.startsWith("[") || !val.endsWith("]")) continue;
    try {
      const parsed = JSON.parse(val.replaceAll("'", '"'));
      if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) continue;
      if (key === "sources") defaults.sources = parsed.filter((s) => DEFAULT_SOURCES.includes(s));
      if (key === "layers") defaults.layers = parsed.filter((l) => DEFAULT_LAYERS.includes(l));
      if (key === "exclude_paths") defaults.excludePaths = parsed;
    } catch {
      continue;
    }
  }
  return defaults;
}

function hasGitHubRemote(canonicalRoot) {
  const cfgPath = join(canonicalRoot, ".git", "config");
  try {
    const st = lstatSync(cfgPath);
    if (st.isSymbolicLink() || !st.isFile()) return false;
    return /github\.com/i.test(readFileSync(cfgPath, "utf8"));
  } catch {
    return false;
  }
}

function loadExistingState(canonicalRoot) {
  const check = checkConfinedPath(canonicalRoot, STATE_REL_PATH, "create");
  if (!check.ok || !check.exists) return null;
  try {
    const parsed = JSON.parse(readFileSync(check.resolvedPath, "utf8"));
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStateAtomic(canonicalRoot, state) {
  const check = checkConfinedPath(canonicalRoot, STATE_REL_PATH, "create");
  if (!check.ok) return { ok: false, error: check.reason };
  const mirageDir = join(canonicalRoot, ".mirage");
  if (existsSync(mirageDir)) {
    const st = lstatSync(mirageDir);
    if (st.isSymbolicLink() || !st.isDirectory()) return { ok: false, error: ".mirage must be a non-symlink directory" };
  } else {
    mkdirSync(mirageDir, { recursive: true });
  }
  const tmpPath = join(mirageDir, `.state-${process.pid}-${randomBytes(6).toString("hex")}.tmp`);
  try {
    writeFileSync(tmpPath, JSON.stringify(state, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
    renameSync(tmpPath, check.resolvedPath);
    return { ok: true };
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      void 0;
    }
    return { ok: false, error: err.message };
  }
}

export function collectSignals({
  root,
  configPath = DEFAULT_CONFIG_PATH,
  sinceCommit = null,
  transcriptDir = null,
  nowIso = new Date().toISOString(),
  updateStateFlag = false,
  dryRun = false,
}) {
  let canonicalRoot;
  try {
    const st = lstatSync(root);
    if (st.isSymbolicLink() || !st.isDirectory()) {
      return { ok: false, command: "collect", error: "Repository root must be a non-symlink directory" };
    }
    canonicalRoot = realpathSync(root);
  } catch (err) {
    return { ok: false, command: "collect", error: `Unreadable repository root: ${err.code || err.message}` };
  }

  const retroConfig = readMinimalRetroConfig(canonicalRoot, configPath);
  const existingState = loadExistingState(canonicalRoot);
  const priorCursor = isPlainObject(existingState?.retroCursor) ? existingState.retroCursor : {};
  const effectiveSince = sinceCommit ?? (typeof priorCursor.lastCommitSha === "string" ? priorCursor.lastCommitSha : null);

  const detectedSources = {
    "git-history": { available: false, detail: "disabled" },
    "ci-failures": { available: false, detail: "disabled" },
    "session-transcripts": { available: false, detail: "not provided" },
  };
  const harvested = [];
  let newestCommitSha = effectiveSince;
  let newestCiRunId = typeof priorCursor.lastCiRunId === "string" ? priorCursor.lastCiRunId : null;
  let transcriptWatermark = typeof priorCursor.lastTranscriptWatermark === "string" ? priorCursor.lastTranscriptWatermark : null;

  const hasGit = existsSync(join(canonicalRoot, ".git"));
  if (retroConfig.sources.includes("git-history")) {
    if (!hasGit) {
      detectedSources["git-history"] = { available: false, detail: "not a git repository" };
    } else {
      const rangeArgs = effectiveSince ? [`${effectiveSince}..HEAD`] : [`-n`, String(DEFAULT_GIT_LIMIT)];
      const gitRes = spawnSync("git", ["log", ...rangeArgs, "--format=%H\t%cI\t%s"], {
        cwd: canonicalRoot,
        encoding: "utf8",
        timeout: 15_000,
      });
      if (gitRes.error) {
        detectedSources["git-history"] = { available: false, detail: "git unavailable" };
      } else if (gitRes.status !== 0) {
        detectedSources["git-history"] = { available: false, detail: "git log failed" };
      } else {
        const lines = (gitRes.stdout ?? "").trim().split(/\r?\n/).filter(Boolean);
        if (lines.length > 0) newestCommitSha = lines[0].split("\t")[0] ?? newestCommitSha;
        harvested.push(...parseGitLogOutput(gitRes.stdout ?? ""));
        detectedSources["git-history"] = { available: true, detail: `scanned ${lines.length} commits` };
      }
    }
  }

  if (retroConfig.sources.includes("ci-failures")) {
    if (!hasGit || !hasGitHubRemote(canonicalRoot)) {
      detectedSources["ci-failures"] = { available: false, detail: "no github remote" };
    } else {
      const ghBin = process.env.MIRAGE_GH_BIN || "gh";
      const ghRes = spawnSync(
        ghBin,
        ["run", "list", "--limit", String(DEFAULT_GH_LIMIT), "--json", "databaseId,name,conclusion,createdAt,headSha"],
        { cwd: canonicalRoot, encoding: "utf8", timeout: 15_000 },
      );
      if (ghRes.error) {
        detectedSources["ci-failures"] = { available: false, detail: "gh unavailable" };
      } else if (ghRes.status !== 0) {
        detectedSources["ci-failures"] = { available: false, detail: "gh run list failed" };
      } else {
        try {
          const runs = JSON.parse(ghRes.stdout ?? "[]");
          if (Array.isArray(runs) && runs.length > 0 && runs[0]?.databaseId !== undefined) {
            newestCiRunId = String(runs[0].databaseId);
          }
          harvested.push(...parseGhRunsJson(runs));
          detectedSources["ci-failures"] = { available: true, detail: `scanned ${Array.isArray(runs) ? runs.length : 0} runs` };
        } catch {
          detectedSources["ci-failures"] = { available: false, detail: "malformed gh output" };
        }
      }
    }
  }

  if (retroConfig.sources.includes("session-transcripts") && transcriptDir) {
    let dirStat;
    try {
      dirStat = lstatSync(transcriptDir);
    } catch {
      return { ok: false, command: "collect", error: "Transcript directory missing or unreadable" };
    }
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      return { ok: false, command: "collect", error: "Transcript directory must be a non-symlink directory" };
    }
    const entries = readdirSync(transcriptDir).filter((name) => name.endsWith(".jsonl")).sort().slice(0, 20);
    let scanned = 0;
    for (const name of entries) {
      const full = join(transcriptDir, name);
      const st = lstatSync(full);
      if (st.isSymbolicLink() || !st.isFile() || st.nlink > 1) {
        return { ok: false, command: "collect", error: `Unsafe transcript file: ${name}` };
      }
      harvested.push(...parseTranscriptEntries(readFileSync(full, "utf8"), name));
      transcriptWatermark = name;
      scanned++;
    }
    detectedSources["session-transcripts"] = { available: true, detail: `scanned ${scanned} transcript files` };
  }

  const clustered = clusterSignals(harvested, { nowIso, allowedLayers: retroConfig.layers });
  const actionable = clustered.filter((sig) => sig.count >= 2 || sig.critical);
  const nextState = {
    schemaVersion: 1,
    detectedSources,
    retroCursor: {
      lastRunAt: nowIso,
      lastCommitSha: newestCommitSha,
      lastCiRunId: newestCiRunId,
      lastTranscriptWatermark: transcriptWatermark,
    },
    signals: clustered,
  };

  let stateUpdated = false;
  if (updateStateFlag && !dryRun) {
    const writeRes = writeStateAtomic(canonicalRoot, nextState);
    if (!writeRes.ok) {
      return { ok: false, command: "collect", error: writeRes.error };
    }
    stateUpdated = true;
  }

  return {
    ok: true,
    command: "collect",
    dryRun,
    stateUpdated,
    statePath: STATE_REL_PATH,
    detectedSources,
    retroCursor: nextState.retroCursor,
    signalCount: clustered.length,
    actionableCount: actionable.length,
    excludePaths: retroConfig.excludePaths,
    signals: clustered,
  };
}

function parseFlags(args, spec) {
  const values = {};
  for (const [key, def] of Object.entries(spec)) values[key] = def.boolean ? false : null;
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (!Object.prototype.hasOwnProperty.call(spec, token)) {
      throw new UsageError(`Unknown flag: ${token}`);
    }
    if (spec[token].boolean) {
      values[token] = true;
      continue;
    }
    const val = args[i + 1];
    if (val === undefined || val.startsWith("--")) {
      throw new UsageError(`Missing value for flag: ${token}`);
    }
    if (values[token] !== null) {
      throw new UsageError(`Duplicate flag: ${token}`);
    }
    values[token] = val;
    i++;
  }
  for (const [key, def] of Object.entries(spec)) {
    if (def.required && !values[key]) throw new UsageError(`Missing required flag: ${key}`);
  }
  return values;
}

export function runCli(argv) {
  const [subcommand, ...rest] = argv;
  if (!subcommand) {
    return { exitCode: 2, result: { ok: false, command: null, error: "Missing subcommand (expected collect)" } };
  }
  try {
    if (subcommand === "collect") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--config": {},
        "--since-commit": {},
        "--transcript-dir": {},
        "--now": {},
        "--update-state": { boolean: true },
        "--dry-run": { boolean: true },
      });
      const result = collectSignals({
        root: flags["--root"],
        configPath: flags["--config"] ?? DEFAULT_CONFIG_PATH,
        sinceCommit: flags["--since-commit"],
        transcriptDir: flags["--transcript-dir"],
        nowIso: flags["--now"] ?? new Date().toISOString(),
        updateStateFlag: flags["--update-state"],
        dryRun: flags["--dry-run"],
      });
      return { exitCode: result.ok ? 0 : 1, result };
    }
    return { exitCode: 2, result: { ok: false, command: subcommand, error: `Unknown subcommand: ${subcommand}` } };
  } catch (err) {
    if (err instanceof UsageError) {
      return { exitCode: 2, result: { ok: false, command: subcommand, error: err.message } };
    }
    return { exitCode: 1, result: { ok: false, command: subcommand, error: err instanceof Error ? err.message : String(err) } };
  }
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  }
}

if (isDirectExecution()) {
  const { exitCode, result } = runCli(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exit(exitCode);
}
