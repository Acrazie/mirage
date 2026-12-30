#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import type { Stats } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkConfinedPath,
  isInsideRoot,
  readConfinedFileUtf8,
  readRegularFileUtf8,
} from "./_confined.mts";
import { parseStrictToml, validateConfigObject } from "./mirage-config.mts";

export interface RawSignal {
  source: string;
  category: string;
  summary: string;
  timestamp: string | null;
  ref: string;
  critical: boolean;
}

export interface ClusteredSignal {
  id: string;
  source: string;
  category: string;
  layer: string;
  summary: string;
  count: number;
  critical: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  refs: string[];
}

export interface GitLogRecord {
  sha: string;
  date: string;
  subject: string;
  paths: string[] | null;
}

interface FlagDef {
  required?: boolean;
  boolean?: boolean;
}

interface RetroConfig {
  autoDetectSources: boolean;
  explicitSources: boolean;
  sources: string[];
  layers: string[];
  excludePaths: string[];
}

interface SourceStatus {
  available: boolean;
  detail: string;
}

interface RetroCursor {
  lastRunAt: string;
  lastCommitSha: string | null;
  lastCiRunId: string | null;
  lastTranscriptWatermark: string | null;
}

interface CollectOptions {
  root: string;
  configPath?: string;
  sinceCommit?: string | null;
  transcriptDir?: string | null;
  nowIso?: string;
  updateStateFlag?: boolean;
  dryRun?: boolean;
}

type CollectResult =
  | { ok: false; command: "collect"; error: string }
  | {
      ok: true;
      command: "collect";
      dryRun: boolean;
      stateUpdated: boolean;
      statePath: string;
      detectedSources: Record<string, SourceStatus>;
      retroCursor: RetroCursor;
      signalCount: number;
      actionableCount: number;
      excludePaths: string[];
      signals: ClusteredSignal[];
    };

const DEFAULT_CONFIG_PATH = ".mirage/config.toml";
const STATE_REL_PATH = ".mirage/state.json";
const MAX_SIGNALS = 200;
const MAX_REFS = 10;
const MAX_GIT_META_BYTES = 1024 * 1024;
const MAX_GIT_LOG_BUFFER = 8 * 1024 * 1024;
const DEFAULT_GIT_LIMIT = 30;
const DEFAULT_GH_LIMIT = 20;
const DEFAULT_SOURCES = ["git-history", "ci-failures", "session-transcripts"];
const DEFAULT_LAYERS = ["linter", "hooks", "skills", "agents-md"];
const SHA40_RE = /^[0-9a-f]{40}$/i;
const STRICT_POS_INT_RE = /^[1-9]\d*$/;
const SCOPED_COMMIT_RE = /^(?:fix|revert)\(([a-z0-9][a-z0-9._/-]*)\)!?:/i;
const LAYER_PRECEDENCE: Record<string, string> = {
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
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

function errCode(err: unknown): string | undefined {
  return err !== null && typeof err === "object" && "code" in err && typeof err.code === "string"
    ? err.code
    : undefined;
}

function errCodeOrMessage(err: unknown): string {
  const code = errCode(err);
  if (code !== undefined) return code;
  if (err !== null && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return String(err);
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function sha256Text(text: string): string {
  return createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeExcludePrefix(raw: string): string {
  return raw.replaceAll("\\", "/").replace(/\/+$/u, "");
}

function matchesExcludePaths(relPosixPath: string, excludePaths: readonly string[]): boolean {
  const normalized = normalizeExcludePrefix(relPosixPath);
  for (const rawExcl of excludePaths) {
    const excl = normalizeExcludePrefix(rawExcl);
    if (!excl) continue;
    if (normalized === excl || normalized.startsWith(excl + "/")) return true;
  }
  return false;
}

function parseStrictPositiveInt(value: unknown): number | null {
  const raw = typeof value === "number"
    ? (Number.isSafeInteger(value) && value > 0 ? String(value) : "")
    : typeof value === "string"
      ? value.trim()
      : "";
  if (!STRICT_POS_INT_RE.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function classifyCommitMessage(subject: string): string | null {
  const lower = subject.toLowerCase();
  if (/^revert\b|\brevert\s+commit\b/.test(lower)) return "revert-commit";
  if (/^fix(?:\([^)]*\))?!?:|\bhotfix\b|\bregression\b/.test(lower)) return "fix-commit";
  if (/\b(?:stale|outdated)\b.*\b(?:doc|docs|skill|verify)\b/.test(lower)) return "stale-verification-docs";
  if (/\b(?:workaround|hack|suppress)\b/.test(lower)) return "escape-hatch-comments";
  return null;
}

export function parseGitLogRecords(raw: unknown): GitLogRecord[] {
  if (typeof raw !== "string" || raw.length === 0) return [];
  const records: GitLogRecord[] = [];
  if (raw.includes("\x1e")) {
    for (const chunk of raw.split("\x1e")) {
      if (!chunk) continue;
      const lines = chunk.split(/\r?\n/);
      let headerIdx = -1;
      for (let i = 0; i < lines.length; i++) {
        if ((lines[i] ?? "").length > 0) {
          headerIdx = i;
          break;
        }
      }
      if (headerIdx === -1) continue;
      const header = lines[headerIdx] ?? "";
      const parts = header.split("\t");
      const sha = (parts[0] ?? "").trim();
      const date = (parts[1] ?? "").trim();
      const subject = parts.slice(2).join("\t").trim();
      if (!sha || !subject) continue;
      const paths: string[] = [];
      for (let i = headerIdx + 1; i < lines.length; i++) {
        const line = (lines[i] ?? "").trim();
        if (line) paths.push(line);
      }
      records.push({ sha, date, subject, paths });
    }
    return records;
  }
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split("\t");
    const sha = (parts[0] ?? "").trim();
    const date = (parts[1] ?? "").trim();
    const subject = parts.slice(2).join("\t").trim();
    if (!sha || !subject) continue;
    records.push({ sha, date, subject, paths: null });
  }
  return records;
}

export function parseGitLogOutput(raw: unknown, excludePaths: readonly string[] = []): RawSignal[] {
  const records = parseGitLogRecords(raw);
  const signals: RawSignal[] = [];
  for (const rec of records) {
    if (
      excludePaths.length > 0 &&
      rec.paths !== null &&
      rec.paths.length > 0 &&
      rec.paths.every((p) => matchesExcludePaths(p, excludePaths))
    ) {
      continue;
    }
    const category = classifyCommitMessage(rec.subject);
    if (!category) continue;
    signals.push({
      source: "git-history",
      category,
      summary: rec.subject.slice(0, 120),
      timestamp: rec.date || null,
      ref: rec.sha.slice(0, 12),
      critical: category === "revert-commit",
    });
  }
  return signals;
}

export function parseGhRunsJson(raw: unknown, sinceRunId?: string | null): RawSignal[] {
  let runs: unknown;
  try {
    runs = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
  if (!Array.isArray(runs)) return [];
  const priorId = sinceRunId !== undefined && sinceRunId !== null ? parseStrictPositiveInt(sinceRunId) : null;
  const signals: RawSignal[] = [];
  for (const run of runs) {
    if (!isPlainObject(run)) continue;
    const numericId = parseStrictPositiveInt(run.databaseId);
    if (priorId !== null) {
      if (numericId === null || numericId <= priorId) continue;
    }
    const conclusion = String(run.conclusion ?? "").toLowerCase();
    if (conclusion !== "failure" && conclusion !== "timed_out" && conclusion !== "cancelled") continue;
    const name = String(run.name ?? "CI workflow").trim();
    signals.push({
      source: "ci-failures",
      category: "ci-failure",
      summary: `${name} (${conclusion})`,
      timestamp: typeof run.createdAt === "string" ? run.createdAt : null,
      ref: String(numericId ?? run.databaseId ?? run.headSha ?? "unknown"),
      critical: conclusion === "failure",
    });
  }
  return signals;
}

export function parseTranscriptEntries(raw: unknown, ref = "transcript"): RawSignal[] {
  if (typeof raw !== "string" || raw.trim().length === 0) return [];
  const signals: RawSignal[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isPlainObject(entry)) continue;
    const text = String(entry.text ?? entry.message ?? entry.summary ?? "").trim();
    const isError = entry.is_error === true || entry.isError === true;
    const lower = text.toLowerCase();
    let category: string | null = null;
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

export function routeToInversePyramid(category: string, allowedLayers: string[] = DEFAULT_LAYERS): string {
  const preferred = LAYER_PRECEDENCE[category] ?? "agents-md";
  if (allowedLayers.includes(preferred)) return preferred;
  const idx = DEFAULT_LAYERS.indexOf(preferred);
  for (let i = idx + 1; i < DEFAULT_LAYERS.length; i++) {
    const candidate = DEFAULT_LAYERS[i];
    if (candidate !== undefined && allowedLayers.includes(candidate)) return candidate;
  }
  return allowedLayers[0] ?? "agents-md";
}

function buildClusterKey(sig: RawSignal): string {
  if (sig.source === "git-history") {
    const match = SCOPED_COMMIT_RE.exec(sig.summary.trim());
    const scope = match?.[1];
    if (scope !== undefined) {
      return `${sig.source}::${sig.category}::scope:${scope.toLowerCase()}`;
    }
  }
  if (sig.source === "session-transcripts") {
    return `${sig.source}::${sig.category}`;
  }
  return `${sig.source}::${sig.category}::${sig.summary.toLowerCase().replace(/\s+/g, " ").trim()}`;
}

export function clusterSignals(
  rawSignals: RawSignal[],
  options: { nowIso?: string; allowedLayers?: string[] } = {},
): ClusteredSignal[] {
  const now = options.nowIso ?? new Date().toISOString();
  const allowedLayers = options.allowedLayers ?? DEFAULT_LAYERS;
  const buckets = new Map<string, ClusteredSignal>();
  for (const sig of rawSignals) {
    const key = buildClusterKey(sig);
    const ts = sig.timestamp ?? now;
    let item = buckets.get(key);
    if (!item) {
      item = {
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
      };
      buckets.set(key, item);
    } else if (ts >= item.lastSeenAt) {
      item.summary = sig.summary;
    }
    item.count++;
    if (sig.critical) item.critical = true;
    if (ts < item.firstSeenAt) item.firstSeenAt = ts;
    if (ts > item.lastSeenAt) item.lastSeenAt = ts;
    if (sig.ref && !item.refs.includes(sig.ref) && item.refs.length < MAX_REFS) {
      item.refs.push(sig.ref);
    }
  }
  return [...buckets.values()]
    .sort((a, b) => b.count - a.count || b.lastSeenAt.localeCompare(a.lastSeenAt) || a.id.localeCompare(b.id))
    .slice(0, MAX_SIGNALS);
}

function normalizePriorSignal(entry: unknown, allowedLayers: string[]): ClusteredSignal | null {
  if (!isPlainObject(entry)) return null;
  if (typeof entry.id !== "string" || entry.id.length === 0) return null;
  if (typeof entry.source !== "string" || entry.source.length === 0) return null;
  if (typeof entry.category !== "string" || entry.category.length === 0) return null;
  if (typeof entry.summary !== "string") return null;
  if (typeof entry.count !== "number" || !Number.isInteger(entry.count) || entry.count < 0) return null;
  if (typeof entry.firstSeenAt !== "string" || typeof entry.lastSeenAt !== "string") return null;
  const refs = Array.isArray(entry.refs)
    ? entry.refs.filter((r): r is string => typeof r === "string" && r.length > 0).slice(0, MAX_REFS)
    : [];
  const layer = typeof entry.layer === "string" && entry.layer.length > 0
    ? entry.layer
    : routeToInversePyramid(entry.category, allowedLayers);
  return {
    id: entry.id,
    source: entry.source,
    category: entry.category,
    layer,
    summary: entry.summary,
    count: entry.count,
    critical: entry.critical === true,
    firstSeenAt: entry.firstSeenAt,
    lastSeenAt: entry.lastSeenAt,
    refs,
  };
}

export function mergeSignals(
  priorSignals: readonly unknown[],
  newSignals: readonly ClusteredSignal[],
  allowedLayers: string[] = DEFAULT_LAYERS,
): ClusteredSignal[] {
  const merged = new Map<string, ClusteredSignal>();
  for (const rawPrior of priorSignals) {
    const normalized = normalizePriorSignal(rawPrior, allowedLayers);
    if (!normalized) continue;
    merged.set(normalized.id, normalized);
  }
  for (const sig of newSignals) {
    const existing = merged.get(sig.id);
    if (!existing) {
      merged.set(sig.id, { ...sig, refs: sig.refs.slice(0, MAX_REFS) });
      continue;
    }
    const refs: string[] = [...sig.refs];
    for (const ref of existing.refs) {
      if (!refs.includes(ref)) refs.push(ref);
      if (refs.length >= MAX_REFS) break;
    }
    const useNewSummary = sig.lastSeenAt >= existing.lastSeenAt;
    merged.set(sig.id, {
      id: existing.id,
      source: existing.source,
      category: existing.category,
      layer: sig.layer || existing.layer,
      summary: useNewSummary ? sig.summary : existing.summary,
      count: existing.count + sig.count,
      critical: existing.critical || sig.critical,
      firstSeenAt: sig.firstSeenAt < existing.firstSeenAt ? sig.firstSeenAt : existing.firstSeenAt,
      lastSeenAt: sig.lastSeenAt > existing.lastSeenAt ? sig.lastSeenAt : existing.lastSeenAt,
      refs: refs.slice(0, MAX_REFS),
    });
  }
  return [...merged.values()]
    .sort((a, b) => b.count - a.count || b.lastSeenAt.localeCompare(a.lastSeenAt) || a.id.localeCompare(b.id))
    .slice(0, MAX_SIGNALS);
}

function loadRetroConfig(
  canonicalRoot: string,
  configPath: string,
): { ok: true; config: RetroConfig } | { ok: false; error: string } {
  const defaults: RetroConfig = {
    autoDetectSources: true,
    explicitSources: false,
    sources: [...DEFAULT_SOURCES],
    layers: [...DEFAULT_LAYERS],
    excludePaths: [],
  };
  const existsCheck = checkConfinedPath(canonicalRoot, configPath, "create");
  if (!existsCheck.ok) {
    return { ok: false, error: `Config confinement failed: ${existsCheck.reason}` };
  }
  if (!existsCheck.exists) {
    return { ok: true, config: defaults };
  }
  const readRes = readConfinedFileUtf8(canonicalRoot, configPath);
  if (!readRes.ok) {
    return { ok: false, error: `Config read failed: ${readRes.reason}` };
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = parseStrictToml(readRes.text);
  } catch (err) {
    return { ok: false, error: `Invalid TOML config (${configPath}): ${errMessage(err)}` };
  }
  const validated = validateConfigObject(parsed);
  if (!validated.ok) {
    return { ok: false, error: `Invalid config schema (${configPath}): ${validated.errors.join("; ")}` };
  }
  const rawRetro = isPlainObject(parsed.retro) ? parsed.retro : {};
  const explicitSources = Object.prototype.hasOwnProperty.call(rawRetro, "sources");
  const retro = validated.config.retro;
  const autoDetectSources = typeof retro.auto_detect_sources === "boolean" ? retro.auto_detect_sources : true;
  const sources = Array.isArray(retro.sources)
    ? retro.sources.filter((s): s is string => typeof s === "string")
    : [...DEFAULT_SOURCES];
  const layers = Array.isArray(retro.layers)
    ? retro.layers.filter((l): l is string => typeof l === "string")
    : [...DEFAULT_LAYERS];
  const excludePaths = Array.isArray(retro.exclude_paths)
    ? retro.exclude_paths.filter((p): p is string => typeof p === "string")
    : [];
  return {
    ok: true,
    config: { autoDetectSources, explicitSources, sources, layers, excludePaths },
  };
}

function isSafeNonSymlinkDir(dirPath: string): boolean {
  try {
    const st = lstatSync(dirPath);
    return !st.isSymbolicLink() && st.isDirectory();
  } catch {
    return false;
  }
}

export function hasGitHubRemote(canonicalRoot: string): boolean {
  const dotGitPath = join(canonicalRoot, ".git");
  let dotGitStat: Stats;
  try {
    dotGitStat = lstatSync(dotGitPath);
  } catch {
    return false;
  }
  if (dotGitStat.isSymbolicLink()) return false;

  let configPath: string;
  if (dotGitStat.isDirectory()) {
    configPath = join(dotGitPath, "config");
  } else if (dotGitStat.isFile() && dotGitStat.nlink === 1) {
    const dotGitRead = readRegularFileUtf8(dotGitPath, MAX_GIT_META_BYTES);
    if (!dotGitRead.ok) return false;
    const match = /^gitdir:[ \t]*(.+)$/m.exec(dotGitRead.text);
    const rawGitdir = match?.[1];
    if (rawGitdir === undefined) return false;
    const gitdirValue = rawGitdir.trim();
    if (!gitdirValue || gitdirValue.includes("\r") || gitdirValue.includes("\0")) return false;
    const resolvedGitdir = isAbsolute(gitdirValue) ? resolve(gitdirValue) : resolve(canonicalRoot, gitdirValue);
    if (!isSafeNonSymlinkDir(resolvedGitdir)) return false;

    const commonDirFile = join(resolvedGitdir, "commondir");
    let commonDir = resolvedGitdir;
    let hasCommonDir = false;
    try {
      const cdStat = lstatSync(commonDirFile);
      if (cdStat.isSymbolicLink() || !cdStat.isFile() || cdStat.nlink !== 1) return false;
      hasCommonDir = true;
    } catch (err) {
      if (errCode(err) !== "ENOENT") return false;
    }

    if (hasCommonDir) {
      const cdRead = readRegularFileUtf8(commonDirFile, MAX_GIT_META_BYTES);
      if (!cdRead.ok) return false;
      const cdValue = cdRead.text.trim();
      if (!cdValue || cdValue.includes("\r") || cdValue.includes("\0")) return false;
      const resolvedCommonDir = isAbsolute(cdValue) ? resolve(cdValue) : resolve(resolvedGitdir, cdValue);
      if (!isSafeNonSymlinkDir(resolvedCommonDir)) return false;
      commonDir = resolvedCommonDir;
    }

    const commonConfigPath = join(commonDir, "config");
    const commonConfigRead = readRegularFileUtf8(commonConfigPath, MAX_GIT_META_BYTES);
    if (commonConfigRead.ok) {
      return /github\.com/i.test(commonConfigRead.text);
    }
    if (commonConfigRead.code !== "ENOENT" || commonDir === resolvedGitdir) {
      return false;
    }
    configPath = join(resolvedGitdir, "config");
  } else {
    return false;
  }

  const cfgRead = readRegularFileUtf8(configPath, MAX_GIT_META_BYTES);
  if (!cfgRead.ok) return false;
  return /github\.com/i.test(cfgRead.text);
}

function loadExistingState(
  canonicalRoot: string,
): { ok: true; state: Record<string, unknown> | null } | { ok: false; error: string } {
  const check = checkConfinedPath(canonicalRoot, STATE_REL_PATH, "create");
  if (!check.ok) return { ok: false, error: `State confinement failed: ${check.reason}` };
  if (!check.exists) return { ok: true, state: null };
  const readRes = readConfinedFileUtf8(canonicalRoot, STATE_REL_PATH);
  if (!readRes.ok) return { ok: false, error: `State read failed: ${readRes.reason}` };
  try {
    const parsed: unknown = JSON.parse(readRes.text);
    return { ok: true, state: isPlainObject(parsed) ? parsed : null };
  } catch {
    return { ok: true, state: null };
  }
}

function writeStateAtomic(canonicalRoot: string, state: Record<string, unknown>): { ok: true } | { ok: false; error: string } {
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
    return { ok: false, error: errMessage(err) };
  }
}

function isSafeGitEntry(canonicalRoot: string): boolean {
  try {
    const st = lstatSync(join(canonicalRoot, ".git"));
    return !st.isSymbolicLink() && (st.isDirectory() || (st.isFile() && st.nlink === 1));
  } catch {
    return false;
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
}: CollectOptions): CollectResult {
  const normalizedRoot = resolve(root);
  let canonicalRoot: string;
  try {
    const st = lstatSync(normalizedRoot);
    if (st.isSymbolicLink() || !st.isDirectory()) {
      return { ok: false, command: "collect", error: "Repository root must be a non-symlink directory" };
    }
    canonicalRoot = realpathSync(normalizedRoot);
  } catch (err) {
    return { ok: false, command: "collect", error: `Unreadable repository root: ${errCodeOrMessage(err)}` };
  }

  const configLoad = loadRetroConfig(canonicalRoot, configPath);
  if (!configLoad.ok) {
    return { ok: false, command: "collect", error: configLoad.error };
  }
  const retroConfig = configLoad.config;

  const stateLoad = loadExistingState(canonicalRoot);
  if (!stateLoad.ok) {
    return { ok: false, command: "collect", error: stateLoad.error };
  }
  const existingState = stateLoad.state;
  const priorCursor = isPlainObject(existingState?.retroCursor) ? existingState.retroCursor : {};
  const priorSignals = Array.isArray(existingState?.signals) ? existingState.signals : [];
  const effectiveSince = sinceCommit ?? (typeof priorCursor.lastCommitSha === "string" ? priorCursor.lastCommitSha : null);
  const priorCiRunId = typeof priorCursor.lastCiRunId === "string" ? priorCursor.lastCiRunId : null;
  const priorTranscriptWatermark =
    typeof priorCursor.lastTranscriptWatermark === "string" && priorCursor.lastTranscriptWatermark.length > 0
      ? priorCursor.lastTranscriptWatermark
      : null;

  const autoProbesAllowed = retroConfig.explicitSources || retroConfig.autoDetectSources;
  const detectedSources: Record<string, SourceStatus> = {
    "git-history": { available: false, detail: autoProbesAllowed ? "disabled" : "auto-detect disabled" },
    "ci-failures": { available: false, detail: autoProbesAllowed ? "disabled" : "auto-detect disabled" },
    "session-transcripts": { available: false, detail: "not provided" },
  };
  const harvested: RawSignal[] = [];
  let newestCommitSha: string | null = effectiveSince;
  let newestCiRunId: string | null = priorCiRunId;
  let transcriptWatermark: string | null = priorTranscriptWatermark;

  const hasGit = isSafeGitEntry(canonicalRoot);
  if (autoProbesAllowed && retroConfig.sources.includes("git-history")) {
    if (!hasGit) {
      detectedSources["git-history"] = { available: false, detail: "not a git repository" };
    } else {
      const rangeArgs = effectiveSince ? [`${effectiveSince}..HEAD`] : ["-n", String(DEFAULT_GIT_LIMIT)];
      const gitRes = spawnSync(
        "git",
        ["-c", "core.quotepath=false", "log", ...rangeArgs, "--name-only", "--format=%x1e%H%x09%cI%x09%s"],
        {
          cwd: canonicalRoot,
          encoding: "utf8",
          timeout: 15_000,
          maxBuffer: MAX_GIT_LOG_BUFFER,
        },
      );
      if (gitRes.error) {
        detectedSources["git-history"] = { available: false, detail: "git unavailable" };
      } else if (gitRes.status !== 0) {
        detectedSources["git-history"] = { available: false, detail: "git log failed" };
      } else {
        const stdout = gitRes.stdout ?? "";
        const records = parseGitLogRecords(stdout);
        const firstSha = records[0]?.sha;
        if (firstSha !== undefined && SHA40_RE.test(firstSha)) {
          newestCommitSha = firstSha;
        }
        harvested.push(...parseGitLogOutput(stdout, retroConfig.excludePaths));
        detectedSources["git-history"] = { available: true, detail: `scanned ${records.length} commits` };
      }
    }
  }

  if (autoProbesAllowed && retroConfig.sources.includes("ci-failures")) {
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
          const runs: unknown = JSON.parse(ghRes.stdout ?? "[]");
          if (Array.isArray(runs)) {
            let maxRunId = priorCiRunId !== null ? parseStrictPositiveInt(priorCiRunId) : null;
            for (const run of runs) {
              if (!isPlainObject(run)) continue;
              const id = parseStrictPositiveInt(run.databaseId);
              if (id !== null && (maxRunId === null || id > maxRunId)) {
                maxRunId = id;
              }
            }
            if (maxRunId !== null) newestCiRunId = String(maxRunId);
          }
          harvested.push(...parseGhRunsJson(runs, priorCiRunId));
          detectedSources["ci-failures"] = { available: true, detail: `scanned ${Array.isArray(runs) ? runs.length : 0} runs` };
        } catch {
          detectedSources["ci-failures"] = { available: false, detail: "malformed gh output" };
        }
      }
    }
  }

  if (transcriptDir) {
    const normalizedTranscriptDir = resolve(transcriptDir);
    let dirStat: Stats;
    try {
      dirStat = lstatSync(normalizedTranscriptDir);
    } catch {
      return { ok: false, command: "collect", error: "Transcript directory missing or unreadable" };
    }
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      return { ok: false, command: "collect", error: "Transcript directory must be a non-symlink directory" };
    }
    const canonicalTranscriptDir = realpathSync(normalizedTranscriptDir);
    const eligibleEntries = readdirSync(canonicalTranscriptDir)
      .filter((name) => name.endsWith(".jsonl"))
      .sort()
      .filter((name) => priorTranscriptWatermark === null || name > priorTranscriptWatermark)
      .filter((name) => {
        if (retroConfig.excludePaths.length === 0) return true;
        const full = join(canonicalTranscriptDir, name);
        if (!isInsideRoot(canonicalRoot, full)) return true;
        const relPosix = relative(canonicalRoot, full).split(sep).join("/");
        return !matchesExcludePaths(relPosix, retroConfig.excludePaths);
      })
      .slice(-20);

    let scanned = 0;
    for (const name of eligibleEntries) {
      const full = join(canonicalTranscriptDir, name);
      const readRes = readRegularFileUtf8(full);
      if (!readRes.ok) {
        return { ok: false, command: "collect", error: `Unsafe transcript file (${name}): ${readRes.reason}` };
      }
      harvested.push(...parseTranscriptEntries(readRes.text, name));
      transcriptWatermark = name;
      scanned++;
    }
    detectedSources["session-transcripts"] = { available: true, detail: `scanned ${scanned} transcript files` };
  }

  const newlyClustered = clusterSignals(harvested, { nowIso, allowedLayers: retroConfig.layers });
  const effectiveSignals = mergeSignals(priorSignals, newlyClustered, retroConfig.layers);
  const actionable = effectiveSignals.filter((sig) => sig.count >= 2 || sig.critical);
  const retroCursor: RetroCursor = {
    lastRunAt: nowIso,
    lastCommitSha: newestCommitSha,
    lastCiRunId: newestCiRunId,
    lastTranscriptWatermark: transcriptWatermark,
  };
  const nextState = {
    schemaVersion: 1,
    detectedSources,
    retroCursor,
    signals: effectiveSignals,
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
    retroCursor,
    signalCount: effectiveSignals.length,
    actionableCount: actionable.length,
    excludePaths: retroConfig.excludePaths,
    signals: effectiveSignals,
  };
}

function parseFlags(args: string[], spec: Record<string, FlagDef>): Record<string, string | boolean | null> {
  const values: Record<string, string | boolean | null> = {};
  for (const [key, def] of Object.entries(spec)) values[key] = def.boolean ? false : null;
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === undefined || !Object.prototype.hasOwnProperty.call(spec, token)) {
      throw new UsageError(`Unknown flag: ${String(token)}`);
    }
    const def = spec[token];
    if (def?.boolean) {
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

export function runCli(argv: string[]): { exitCode: number; result: Record<string, unknown> } {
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
        root: String(flags["--root"] ?? ""),
        configPath: typeof flags["--config"] === "string" ? flags["--config"] : DEFAULT_CONFIG_PATH,
        sinceCommit: typeof flags["--since-commit"] === "string" ? flags["--since-commit"] : null,
        transcriptDir: typeof flags["--transcript-dir"] === "string" ? flags["--transcript-dir"] : null,
        nowIso: typeof flags["--now"] === "string" ? flags["--now"] : new Date().toISOString(),
        updateStateFlag: flags["--update-state"] === true,
        dryRun: flags["--dry-run"] === true,
      });
      return { exitCode: result.ok ? 0 : 1, result: { ...result } };
    }
    return { exitCode: 2, result: { ok: false, command: subcommand, error: `Unknown subcommand: ${subcommand}` } };
  } catch (err) {
    if (err instanceof UsageError) {
      return { exitCode: 2, result: { ok: false, command: subcommand, error: err.message } };
    }
    return { exitCode: 1, result: { ok: false, command: subcommand, error: errMessage(err) } };
  }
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
  const { exitCode, result } = runCli(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exit(exitCode);
}
