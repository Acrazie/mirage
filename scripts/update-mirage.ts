#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import {
  accessSync,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const CANONICAL_REPO = "acrazie/mirage";
const CLIENTS = ["antigravity", "codex", "claude"] as const;
type ClientName = (typeof CLIENTS)[number];
const CLAUDE_SCOPES = new Set(["user", "project", "local"]);
const REF_PATTERN = /^[A-Za-z0-9._/-]+$/;
const MARKETPLACE_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const SUBPROCESS_TIMEOUT_MS = 120_000;

const BIN_DEFAULTS: Record<ClientName, string> = {
  antigravity: "agy",
  codex: "codex",
  claude: "claude",
};

const BIN_ENV_KEYS: Record<ClientName, string> = {
  antigravity: "MIRAGE_AGY_BIN",
  codex: "MIRAGE_CODEX_BIN",
  claude: "MIRAGE_CLAUDE_BIN",
};

const USAGE = `Usage: node scripts/update-mirage.ts [options]

Update installed Mirage plugins from Acrazie/mirage across local CLIs.

Options:
  --client <name>   Comma-separated or repeatable: antigravity, codex, claude (default: all)
  --dry-run         Inspect and check ownership/duplicates without mutating any client
  --ref <git-ref>   Antigravity-only Git ref for tree/<ref>/mirage (default: main)
  --json            Print one JSON report on stdout
  -h, --help        Show this help message
`;

class UsageError extends Error {}

export interface UpdateOptions {
  help: boolean;
  clients: ClientName[];
  explicitClients: boolean;
  dryRun: boolean;
  ref: string;
  json: boolean;
}

export interface UpdateResultEntry {
  client: ClientName;
  status: string;
  beforeVersion: string | null;
  afterVersion: string | null;
  plannedCommands: string[];
  message: string;
}

export interface UpdateReport {
  ok: boolean;
  dryRun: boolean;
  antigravityRef: string | null;
  results: UpdateResultEntry[];
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function isValidRef(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  if (!REF_PATTERN.test(value)) return false;
  if (value.startsWith("/") || value.endsWith("/") || value.includes("//") || value.includes("..")) {
    return false;
  }
  return value.split("/").every((seg) => seg.length > 0 && !seg.startsWith(".") && !seg.endsWith(".") && !seg.endsWith(".lock"));
}

export function parseCliArgs(argv: readonly string[]): UpdateOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: {
        client: { type: "string", multiple: true },
        ref: { type: "string", multiple: true },
        "dry-run": { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (err) {
    throw new UsageError(err instanceof Error ? err.message : String(err));
  }

  const { values } = parsed;
  if (values.help) {
    return {
      help: true,
      clients: [...CLIENTS],
      explicitClients: false,
      dryRun: false,
      ref: "main",
      json: false,
    };
  }

  let ref = "main";
  if (values.ref !== undefined) {
    if (values.ref.length > 1) {
      throw new UsageError("Option --ref may only be provided once");
    }
    const firstRef = values.ref[0];
    if (!isValidRef(firstRef)) {
      throw new UsageError(`Invalid --ref value: ${JSON.stringify(firstRef)}`);
    }
    ref = firstRef;
  }

  let clients: ClientName[] = [...CLIENTS];
  const explicitClients = values.client !== undefined;
  if (explicitClients && values.client) {
    const selected = new Set<string>();
    for (const raw of values.client) {
      if (raw.length === 0) {
        throw new UsageError("Option --client cannot be empty");
      }
      for (const part of raw.split(",")) {
        if (!(CLIENTS as readonly string[]).includes(part)) {
          throw new UsageError(`Invalid --client value: ${JSON.stringify(part)}`);
        }
        selected.add(part);
      }
    }
    clients = CLIENTS.filter((client) => selected.has(client));
  }

  return {
    help: false,
    clients,
    explicitClients,
    dryRun: Boolean(values["dry-run"]),
    ref,
    json: Boolean(values.json),
  };
}

export function isSafeMarketplaceName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name !== "." &&
    name !== ".." &&
    !name.startsWith("-") &&
    MARKETPLACE_NAME_PATTERN.test(name)
  );
}

export function normalizeRepository(value: unknown): string | null {
  const raw = typeof value === "string"
    ? value
    : isObject(value) && typeof value.url === "string"
      ? value.url
      : null;
  if (raw === null) return null;
  const trimmed = raw.trim();
  if (/^acrazie\/mirage$/i.test(trimmed)) return CANONICAL_REPO;
  if (!/^https:\/\//i.test(trimmed)) return null;
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.hostname !== "github.com") return null;
  if (url.port !== "") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.search !== "" || url.hash !== "") return null;
  if (!/^\/acrazie\/mirage(?:\.git|\/)?$/i.test(url.pathname)) return null;
  return CANONICAL_REPO;
}

export function verifyConfinedPluginDir(authorizedRoot: unknown, entryPath: unknown): string {
  if (typeof authorizedRoot !== "string" || authorizedRoot.length === 0 || !isAbsolute(authorizedRoot)) {
    throw new Error("Invalid authorized plugins root");
  }
  const rootStat = lstatSync(authorizedRoot);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error("Authorized plugins root must be a non-symlink directory");
  }
  const canonicalRoot = realpathSync(authorizedRoot);
  const lexicalRoot = resolve(authorizedRoot);

  if (typeof entryPath !== "string" || entryPath.length === 0 || !isAbsolute(entryPath)) {
    throw new Error("Plugin path must be a non-empty absolute path");
  }
  if (entryPath.startsWith("//")) {
    throw new Error("Plugin path contains leading double separator");
  }
  const withoutLeading = entryPath.slice(1);
  const withoutTrailing = withoutLeading.endsWith(sep) ? withoutLeading.slice(0, -1) : withoutLeading;
  if (withoutTrailing.length === 0) {
    throw new Error("Plugin path cannot be filesystem root");
  }
  const rawSegments = withoutTrailing.split(sep);
  if (rawSegments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    throw new Error("Plugin path contains disallowed segment");
  }

  let matchedRel = null;
  for (const candidateRoot of [lexicalRoot, canonicalRoot]) {
    const rel = relative(candidateRoot, entryPath);
    if (rel.length > 0 && !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`)) {
      matchedRel = rel;
      break;
    }
  }
  if (matchedRel === null) {
    throw new Error("Plugin path escapes authorized plugins root");
  }

  let current = canonicalRoot;
  for (const seg of matchedRel.split(sep)) {
    current = join(current, seg);
    const st = lstatSync(current);
    if (!st.isDirectory() || st.isSymbolicLink()) {
      throw new Error(`Unsafe plugin directory component: ${seg}`);
    }
  }
  return current;
}

export function readConfinedPluginManifest(authorizedRoot: unknown, entryPath: unknown): JsonObject {
  const dir = verifyConfinedPluginDir(authorizedRoot, entryPath);
  const manifestPath = join(dir, "plugin.json");
  const openFlags = constants.O_RDONLY | constants.O_NOFOLLOW | (constants.O_NONBLOCK ?? 0);
  const fd = openSync(manifestPath, openFlags);
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.nlink !== 1) {
      throw new Error("Manifest must be a regular file with nlink === 1");
    }
    return JSON.parse(readFileSync(fd, "utf8")) as JsonObject;
  } finally {
    closeSync(fd);
  }
}

function isExecutableFile(candidate: unknown): candidate is string {
  if (typeof candidate !== "string" || candidate.length === 0) return false;
  try {
    const st = statSync(candidate);
    if (!st.isFile()) return false;
    accessSync(candidate, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveClientBin(client: ClientName, env: NodeJS.ProcessEnv): string | null {
  const envKey = BIN_ENV_KEYS[client];
  if (Object.hasOwn(env, envKey)) {
    const override = env[envKey];
    return isExecutableFile(override) ? override : null;
  }
  const binary = BIN_DEFAULTS[client];
  const pathEnv = env.PATH ?? "";
  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, binary);
    if (isExecutableFile(candidate)) return candidate;
  }
  return null;
}

function runCli(bin: string, args: readonly string[]): string {
  return execFileSync(bin, args, {
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: SUBPROCESS_TIMEOUT_MS,
    encoding: "utf8",
  });
}

function parseJsonOutput(bin: string, args: readonly string[]): unknown {
  const stdout = runCli(bin, args);
  return JSON.parse(stdout) as unknown;
}

function errorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    const maybeStderr = (err as { stderr?: unknown }).stderr;
    const stderr = typeof maybeStderr === "string" ? maybeStderr.trim() : "";
    if (stderr) return stderr;
    if (err instanceof Error) return err.message;
  }
  return String(err);
}

function resultEntry(
  client: ClientName,
  status: string,
  opts: { beforeVersion?: string | null; afterVersion?: string | null; plannedCommands?: string[]; message?: string } = {},
): UpdateResultEntry {
  return {
    client,
    status,
    beforeVersion: opts.beforeVersion ?? null,
    afterVersion: opts.afterVersion ?? null,
    plannedCommands: opts.plannedCommands ?? [],
    message: opts.message ?? "",
  };
}

function formatCommand(client: ClientName, args: readonly string[]): string {
  return [BIN_DEFAULTS[client], ...args].join(" ");
}

function versionOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

interface HandlerContext {
  dryRun: boolean;
  ref: string;
  env: NodeJS.ProcessEnv;
}

function updateAntigravity(bin: string, { dryRun, ref, env }: HandlerContext): UpdateResultEntry {
  let list: unknown;
  try {
    list = parseJsonOutput(bin, ["plugin", "list", "--json"]);
  } catch (err) {
    return resultEntry("antigravity", "error", { message: `Failed to read plugin list: ${errorMessage(err)}` });
  }
  if (!Array.isArray(list)) {
    return resultEntry("antigravity", "error", { message: "Expected JSON array from agy plugin list --json" });
  }

  const matches = list.filter((entry): entry is JsonObject => isObject(entry) && entry.name === "mirage");
  if (matches.length === 0) {
    return resultEntry("antigravity", "skipped_not_installed", { message: "Mirage is not installed" });
  }
  if (matches.length > 1) {
    return resultEntry("antigravity", "blocked_duplicate", { message: `Found ${matches.length} mirage entries` });
  }

  const entry = matches[0]!;
  if (entry.source !== "antigravity") {
    return resultEntry("antigravity", "blocked_ownership", {
      message: `Unexpected Antigravity plugin source: ${JSON.stringify(entry.source)}`,
    });
  }

  const authorizedRoot = Object.hasOwn(env, "MIRAGE_AGY_PLUGINS_ROOT")
    ? env.MIRAGE_AGY_PLUGINS_ROOT
    : join(homedir(), ".gemini", "config", "plugins");

  let manifest: JsonObject;
  try {
    manifest = readConfinedPluginManifest(authorizedRoot, entry.path);
  } catch (err) {
    return resultEntry("antigravity", "blocked_ownership", {
      message: `Unsafe or unreadable plugin manifest: ${errorMessage(err)}`,
    });
  }

  if (!isObject(manifest) || normalizeRepository(manifest.repository) !== CANONICAL_REPO) {
    return resultEntry("antigravity", "blocked_ownership", {
      message: "Installed plugin.json repository does not match Acrazie/mirage",
    });
  }

  const entryVersion = versionOrNull(entry.version);
  const manifestVersion = versionOrNull(manifest.version);
  const beforeVersion = entryVersion ?? manifestVersion;
  const mismatchNote = entryVersion && manifestVersion && entryVersion !== manifestVersion
    ? ` (version mismatch: list=${entryVersion}, manifest=${manifestVersion})`
    : "";

  const installArgs = ["plugin", "install", `https://github.com/Acrazie/mirage/tree/${ref}/mirage`];
  const plannedCommands = [formatCommand("antigravity", installArgs)];
  if (dryRun) {
    return resultEntry("antigravity", "dry_run", {
      beforeVersion,
      plannedCommands,
      message: `Would run update${mismatchNote}`,
    });
  }

  try {
    runCli(bin, installArgs);
  } catch (err) {
    return resultEntry("antigravity", "error", {
      beforeVersion,
      plannedCommands,
      message: `Update failed: ${errorMessage(err)}`,
    });
  }

  let afterList: unknown;
  try {
    afterList = parseJsonOutput(bin, ["plugin", "list", "--json"]);
  } catch (err) {
    return resultEntry("antigravity", "error", {
      beforeVersion,
      plannedCommands,
      message: `Post-update verification failed: ${errorMessage(err)}`,
    });
  }
  if (!Array.isArray(afterList)) {
    return resultEntry("antigravity", "error", {
      beforeVersion,
      plannedCommands,
      message: "Post-update agy plugin list --json did not return an array",
    });
  }
  const afterMatches = afterList.filter((item): item is JsonObject => isObject(item) && item.name === "mirage");
  const afterEntry = afterMatches[0];
  if (afterMatches.length !== 1 || !afterEntry || afterEntry.source !== "antigravity") {
    return resultEntry("antigravity", "error", {
      beforeVersion,
      plannedCommands,
      message: "Post-update verification did not find one verified mirage entry",
    });
  }

  return resultEntry("antigravity", "updated", {
    beforeVersion,
    afterVersion: versionOrNull(afterEntry.version),
    plannedCommands,
    message: `Updated${mismatchNote}`,
  });
}

function extractCodexMirageCandidates(installed: readonly unknown[]): { error?: string; candidates?: JsonObject[] } {
  const candidates: JsonObject[] = [];
  for (const entry of installed) {
    if (!isObject(entry)) {
      return { error: "Invalid entry in codex plugin list --json installed array" };
    }
    if (entry.pluginId !== undefined && typeof entry.pluginId !== "string") {
      return { error: "Non-string pluginId in codex plugin list --json" };
    }
    if (entry.name !== undefined && typeof entry.name !== "string") {
      return { error: "Non-string name in codex plugin list --json" };
    }
    const isMirage = entry.name === "mirage" || (typeof entry.pluginId === "string" && entry.pluginId.startsWith("mirage@"));
    if (!isMirage) continue;
    if (typeof entry.installed !== "boolean") {
      return { error: "Missing or non-boolean installed flag on Codex mirage entry" };
    }
    if (entry.installed === true) {
      candidates.push(entry);
    }
  }
  return { candidates };
}

function updateCodex(bin: string, { dryRun }: HandlerContext): UpdateResultEntry {
  let mktData: unknown;
  let pluginData: unknown;
  try {
    mktData = parseJsonOutput(bin, ["plugin", "marketplace", "list", "--json"]);
    pluginData = parseJsonOutput(bin, ["plugin", "list", "--json"]);
  } catch (err) {
    return resultEntry("codex", "error", { message: `Failed to inspect Codex plugins: ${errorMessage(err)}` });
  }
  if (!isObject(mktData) || !Array.isArray(mktData.marketplaces)) {
    return resultEntry("codex", "error", { message: "Expected { marketplaces: [] } from codex plugin marketplace list --json" });
  }
  if (!isObject(pluginData) || !Array.isArray(pluginData.installed)) {
    return resultEntry("codex", "error", { message: "Expected { installed: [] } from codex plugin list --json" });
  }

  const parsedCandidates = extractCodexMirageCandidates(pluginData.installed);
  if (parsedCandidates.error || !parsedCandidates.candidates) {
    return resultEntry("codex", "error", { message: parsedCandidates.error ?? "Invalid Codex candidates" });
  }
  const miragePlugins = parsedCandidates.candidates;

  const mirageMarketplaces = mktData.marketplaces.filter((mkt): mkt is JsonObject => {
    if (!isObject(mkt)) return false;
    const mktSrc = isObject(mkt.marketplaceSource) ? mkt.marketplaceSource : undefined;
    return mkt.name === "mirage" || normalizeRepository(mktSrc?.source) === CANONICAL_REPO;
  });

  const isOwnedMarketplace = (mkt: JsonObject): boolean => {
    const mktSrc = isObject(mkt.marketplaceSource) ? mkt.marketplaceSource : undefined;
    return (
      isSafeMarketplaceName(mkt.name) &&
      mktSrc?.sourceType === "git" &&
      normalizeRepository(mktSrc.source) === CANONICAL_REPO
    );
  };

  for (const mkt of mirageMarketplaces) {
    if (mkt.name === "mirage" && !isOwnedMarketplace(mkt)) {
      return resultEntry("codex", "blocked_ownership", {
        message: "Codex marketplace named mirage is not owned by Acrazie/mirage",
      });
    }
  }

  const canonicalMarketplaces = mirageMarketplaces.filter(isOwnedMarketplace);
  const canonicalByName = new Map(canonicalMarketplaces.map((mkt) => [String(mkt.name), mkt]));

  for (const plugin of miragePlugins) {
    if (!isSafeMarketplaceName(plugin.marketplaceName)) {
      return resultEntry("codex", "blocked_ownership", {
        message: `Unsafe Codex marketplaceName: ${JSON.stringify(plugin.marketplaceName)}`,
      });
    }
    if (plugin.pluginId !== undefined && plugin.pluginId !== `mirage@${plugin.marketplaceName}`) {
      return resultEntry("codex", "blocked_ownership", {
        message: `Codex pluginId ${String(plugin.pluginId)} does not match marketplaceName ${plugin.marketplaceName}`,
      });
    }
    if (!canonicalByName.has(plugin.marketplaceName)) {
      return resultEntry("codex", "blocked_ownership", {
        message: `Codex mirage plugin references unverified marketplace: ${plugin.marketplaceName}`,
      });
    }
    if (plugin.marketplaceSource !== undefined) {
      const pSrc = isObject(plugin.marketplaceSource) ? plugin.marketplaceSource : undefined;
      if (pSrc?.sourceType !== "git" || normalizeRepository(pSrc.source) !== CANONICAL_REPO) {
        return resultEntry("codex", "blocked_ownership", {
          message: "Codex mirage plugin marketplaceSource does not match Acrazie/mirage",
        });
      }
    }
  }

  if (miragePlugins.length > 1 || canonicalMarketplaces.length > 1) {
    return resultEntry("codex", "blocked_duplicate", {
      message: `Duplicate Codex Mirage providers (${miragePlugins.length} plugins, ${canonicalMarketplaces.length} marketplaces)`,
    });
  }
  const firstPlugin = miragePlugins[0];
  if (!firstPlugin) {
    return resultEntry("codex", "skipped_not_installed", { message: "Mirage is not installed" });
  }

  const targetMarketplace = String(firstPlugin.marketplaceName);
  const beforeVersion = versionOrNull(firstPlugin.version);
  const upgradeArgs = ["plugin", "marketplace", "upgrade", targetMarketplace];
  const addArgs = ["plugin", "add", `mirage@${targetMarketplace}`];
  const plannedCommands = [formatCommand("codex", upgradeArgs), formatCommand("codex", addArgs)];

  if (dryRun) {
    return resultEntry("codex", "dry_run", {
      beforeVersion,
      plannedCommands,
      message: "Would run update",
    });
  }

  try {
    runCli(bin, upgradeArgs);
    runCli(bin, addArgs);
  } catch (err) {
    return resultEntry("codex", "error", {
      beforeVersion,
      plannedCommands,
      message: `Update failed: ${errorMessage(err)}`,
    });
  }

  let afterData: unknown;
  try {
    afterData = parseJsonOutput(bin, ["plugin", "list", "--json"]);
  } catch (err) {
    return resultEntry("codex", "error", {
      beforeVersion,
      plannedCommands,
      message: `Post-update verification failed: ${errorMessage(err)}`,
    });
  }
  if (!isObject(afterData) || !Array.isArray(afterData.installed)) {
    return resultEntry("codex", "error", {
      beforeVersion,
      plannedCommands,
      message: "Post-update codex plugin list --json returned invalid shape",
    });
  }
  const afterCandidates = extractCodexMirageCandidates(afterData.installed);
  if (afterCandidates.error || !afterCandidates.candidates) {
    return resultEntry("codex", "error", {
      beforeVersion,
      plannedCommands,
      message: `Post-update verification failed: ${afterCandidates.error ?? "Invalid Codex candidates"}`,
    });
  }
  const afterEntry = afterCandidates.candidates[0];
  if (
    afterCandidates.candidates.length !== 1 ||
    !afterEntry ||
    afterEntry.marketplaceName !== targetMarketplace ||
    afterEntry.installed !== true
  ) {
    return resultEntry("codex", "error", {
      beforeVersion,
      plannedCommands,
      message: "Post-update verification did not find one installed mirage entry for target marketplace",
    });
  }

  return resultEntry("codex", "updated", {
    beforeVersion,
    afterVersion: versionOrNull(afterEntry.version),
    plannedCommands,
    message: "Updated",
  });
}

function extractClaudeMirageCandidates(plugins: readonly unknown[]): { error?: string; candidates?: JsonObject[] } {
  const candidates: JsonObject[] = [];
  for (const entry of plugins) {
    if (!isObject(entry)) {
      return { error: "Invalid entry in claude plugin list --json" };
    }
    if (entry.id !== undefined && typeof entry.id !== "string") {
      return { error: "Non-string id in claude plugin list --json" };
    }
    const isMirage = entry.id === "mirage" || (typeof entry.id === "string" && entry.id.startsWith("mirage@"));
    if (isMirage) candidates.push(entry);
  }
  return { candidates };
}

function updateClaude(bin: string, { dryRun }: HandlerContext): UpdateResultEntry {
  let marketplaces: unknown;
  let plugins: unknown;
  try {
    marketplaces = parseJsonOutput(bin, ["plugin", "marketplace", "list", "--json"]);
    plugins = parseJsonOutput(bin, ["plugin", "list", "--json"]);
  } catch (err) {
    return resultEntry("claude", "error", { message: `Failed to inspect Claude Code plugins: ${errorMessage(err)}` });
  }
  if (!Array.isArray(marketplaces)) {
    return resultEntry("claude", "error", { message: "Expected JSON array from claude plugin marketplace list --json" });
  }
  if (!Array.isArray(plugins)) {
    return resultEntry("claude", "error", { message: "Expected JSON array from claude plugin list --json" });
  }

  const parsedCandidates = extractClaudeMirageCandidates(plugins);
  if (parsedCandidates.error || !parsedCandidates.candidates) {
    return resultEntry("claude", "error", { message: parsedCandidates.error ?? "Invalid Claude candidates" });
  }
  const miragePlugins = parsedCandidates.candidates;

  const mirageMarketplaces = marketplaces.filter((mkt): mkt is JsonObject => {
    if (!isObject(mkt)) return false;
    return mkt.name === "mirage" || normalizeRepository(mkt.repo) === CANONICAL_REPO;
  });

  const isOwnedMarketplace = (mkt: JsonObject): boolean =>
    isSafeMarketplaceName(mkt.name) &&
    mkt.source === "github" &&
    normalizeRepository(mkt.repo) === CANONICAL_REPO;

  for (const mkt of mirageMarketplaces) {
    if (mkt.name === "mirage" && !isOwnedMarketplace(mkt)) {
      return resultEntry("claude", "blocked_ownership", {
        message: "Claude Code marketplace named mirage is not a GitHub Acrazie/mirage source",
      });
    }
  }

  const canonicalMarketplaces = mirageMarketplaces.filter(isOwnedMarketplace);
  const canonicalByName = new Map(canonicalMarketplaces.map((mkt) => [String(mkt.name), mkt]));

  for (const plugin of miragePlugins) {
    const id = typeof plugin.id === "string" ? plugin.id : "";
    const atIndex = id.indexOf("@");
    const marketplaceName = atIndex >= 0 ? id.slice(atIndex + 1) : "";
    if (!isSafeMarketplaceName(marketplaceName) || !canonicalByName.has(marketplaceName)) {
      return resultEntry("claude", "blocked_ownership", {
        message: `Claude Code mirage plugin references unverified marketplace: ${JSON.stringify(plugin.id)}`,
      });
    }
    if (typeof plugin.scope !== "string" || !CLAUDE_SCOPES.has(plugin.scope)) {
      return resultEntry("claude", "blocked_ownership", {
        message: `Unsupported or managed Claude Code plugin scope: ${JSON.stringify(plugin.scope)}`,
      });
    }
  }

  if (miragePlugins.length > 1 || canonicalMarketplaces.length > 1) {
    return resultEntry("claude", "blocked_duplicate", {
      message: `Duplicate Claude Code Mirage providers (${miragePlugins.length} plugins, ${canonicalMarketplaces.length} marketplaces)`,
    });
  }
  const plugin = miragePlugins[0];
  if (!plugin) {
    return resultEntry("claude", "skipped_not_installed", { message: "Mirage is not installed" });
  }

  const pluginId = String(plugin.id);
  const targetMarketplace = pluginId.slice(pluginId.indexOf("@") + 1);
  const scope = String(plugin.scope);
  const beforeVersion = versionOrNull(plugin.version);
  const mktUpdateArgs = ["plugin", "marketplace", "update", targetMarketplace];
  const pluginUpdateArgs = ["plugin", "update", "--scope", scope, `mirage@${targetMarketplace}`];
  const plannedCommands = [
    formatCommand("claude", mktUpdateArgs),
    formatCommand("claude", pluginUpdateArgs),
  ];

  if (dryRun) {
    return resultEntry("claude", "dry_run", {
      beforeVersion,
      plannedCommands,
      message: "Would run update",
    });
  }

  try {
    runCli(bin, mktUpdateArgs);
    runCli(bin, pluginUpdateArgs);
  } catch (err) {
    return resultEntry("claude", "error", {
      beforeVersion,
      plannedCommands,
      message: `Update failed: ${errorMessage(err)}`,
    });
  }

  let afterPlugins: unknown;
  try {
    afterPlugins = parseJsonOutput(bin, ["plugin", "list", "--json"]);
  } catch (err) {
    return resultEntry("claude", "error", {
      beforeVersion,
      plannedCommands,
      message: `Post-update verification failed: ${errorMessage(err)}`,
    });
  }
  if (!Array.isArray(afterPlugins)) {
    return resultEntry("claude", "error", {
      beforeVersion,
      plannedCommands,
      message: "Post-update claude plugin list --json did not return an array",
    });
  }
  const afterCandidates = extractClaudeMirageCandidates(afterPlugins);
  if (afterCandidates.error || !afterCandidates.candidates) {
    return resultEntry("claude", "error", {
      beforeVersion,
      plannedCommands,
      message: `Post-update verification failed: ${afterCandidates.error ?? "Invalid Claude candidates"}`,
    });
  }
  const afterEntry = afterCandidates.candidates[0];
  if (
    afterCandidates.candidates.length !== 1 ||
    !afterEntry ||
    afterEntry.id !== `mirage@${targetMarketplace}` ||
    afterEntry.scope !== scope
  ) {
    return resultEntry("claude", "error", {
      beforeVersion,
      plannedCommands,
      message: "Post-update verification did not find one matching mirage entry with expected scope",
    });
  }

  return resultEntry("claude", "updated", {
    beforeVersion,
    afterVersion: versionOrNull(afterEntry.version),
    plannedCommands,
    message: "Updated",
  });
}

export function runUpdate(options: UpdateOptions, env: NodeJS.ProcessEnv = process.env): { exitCode: number; report: UpdateReport } {
  const results: UpdateResultEntry[] = [];
  const handlers: Record<ClientName, (bin: string, ctx: HandlerContext) => UpdateResultEntry> = {
    antigravity: updateAntigravity,
    codex: updateCodex,
    claude: updateClaude,
  };

  for (const client of options.clients) {
    const bin = resolveClientBin(client, env);
    if (!bin) {
      results.push(resultEntry(client, "skipped_missing_cli", { message: `${BIN_DEFAULTS[client]} not found` }));
      continue;
    }
    results.push(handlers[client](bin, { dryRun: options.dryRun, ref: options.ref, env }));
  }

  const failingStatuses = new Set(["blocked_ownership", "blocked_duplicate", "error"]);
  const hasFailure = results.some(
    (entry) => failingStatuses.has(entry.status) || (options.explicitClients && entry.status === "skipped_missing_cli"),
  );
  const antigravityRef = options.clients.includes("antigravity") ? options.ref : null;

  return {
    exitCode: hasFailure ? 1 : 0,
    report: {
      ok: !hasFailure,
      dryRun: options.dryRun,
      antigravityRef,
      results,
    },
  };
}

function formatHumanReport(report: UpdateReport): string {
  const lines: string[] = [];
  let updatedCount = 0;
  for (const r of report.results) {
    if (r.status === "updated") {
      updatedCount++;
      lines.push(`${r.client}: updated (${r.beforeVersion ?? "unknown"} -> ${r.afterVersion ?? "unknown"})`);
    } else if (r.status === "dry_run") {
      const suffix = r.plannedCommands.length ? ` | ${r.plannedCommands.join(" && ")}` : "";
      lines.push(`${r.client}: dry_run (${r.beforeVersion ?? "unknown"})${suffix}`);
    } else {
      lines.push(`${r.client}: ${r.status}${r.message ? ` (${r.message})` : ""}`);
    }
  }
  if (updatedCount > 0) {
    lines.push("Start a fresh session in each updated client to load the new version.");
  }
  return lines.join("\n") + "\n";
}

function main(argv: readonly string[]): number {
  let options: UpdateOptions;
  try {
    options = parseCliArgs(argv);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n${USAGE}`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(USAGE);
    return 0;
  }

  const { exitCode, report } = runUpdate(options, process.env);
  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatHumanReport(report));
  }
  return exitCode;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
