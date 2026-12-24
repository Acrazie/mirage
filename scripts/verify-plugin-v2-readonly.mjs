#!/usr/bin/env node

import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  watch,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const GIT_OPTIONS_WITH_VALUE = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--exec-path",
  "--super-prefix",
  "--config-env",
]);

const GIT_READONLY_SUBCOMMANDS = new Set([
  "status",
  "diff",
  "log",
  "show",
  "rev-parse",
  "rev-list",
  "ls-files",
  "ls-tree",
  "ls-remote",
  "cat-file",
  "blame",
  "grep",
  "describe",
  "merge-base",
  "name-rev",
  "shortlog",
  "show-ref",
  "for-each-ref",
  "check-ignore",
  "check-attr",
  "symbolic-ref",
  "version",
  "help",
]);

const GH_READONLY_PAIRS = new Set([
  "pr:view",
  "pr:list",
  "pr:status",
  "pr:checks",
  "pr:diff",
  "issue:view",
  "issue:list",
  "issue:status",
  "repo:view",
  "repo:list",
  "run:view",
  "run:list",
  "workflow:list",
  "workflow:view",
  "auth:status",
  "status:",
  "version:",
  "help:",
]);

const HTTP_READONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function defaultProtectedConfigRoots(env = process.env, homeDir = env.HOME || "") {
  const roots = [];
  if (homeDir) {
    roots.push(
      join(homeDir, ".cursor", "rules"),
      join(homeDir, ".claude", "rules"),
      join(homeDir, ".gemini", "config", "rules"),
      join(homeDir, ".codex"),
    );
  }
  if (env.CLAUDE_CONFIG_DIR) {
    roots.push(join(env.CLAUDE_CONFIG_DIR, "rules"));
  }
  if (env.CODEX_HOME) {
    roots.push(env.CODEX_HOME);
  }
  return [...new Set(roots.map((item) => resolve(item)))];
}

function skipGitGlobalOptions(argv) {
  let index = 0;
  while (index < argv.length) {
    const token = argv[index];
    if (token === "--") return index + 1;
    if (token === "--version" || token === "-v" || token === "--help" || token === "-h") {
      return index;
    }
    if (GIT_OPTIONS_WITH_VALUE.has(token)) {
      index += 2;
      continue;
    }
    if (
      token.startsWith("--git-dir=") ||
      token.startsWith("--work-tree=") ||
      token.startsWith("--namespace=") ||
      token.startsWith("--exec-path=") ||
      token.startsWith("--super-prefix=") ||
      token.startsWith("--config-env=") ||
      token.startsWith("-c") && token.length > 2 ||
      token.startsWith("-C") && token.length > 2
    ) {
      index += 1;
      continue;
    }
    if (token.startsWith("-")) {
      index += 1;
      continue;
    }
    return index;
  }
  return -1;
}

export function classifyExternalCommand(tool, argv) {
  if (tool === "git") {
    const cmdIndex = skipGitGlobalOptions(argv);
    if (cmdIndex < 0 || cmdIndex >= argv.length) {
      return { mutating: false, reason: "git-no-subcommand" };
    }
    const sub = argv[cmdIndex];
    const rest = argv.slice(cmdIndex + 1);
    if (sub === "--version" || sub === "-v" || sub === "--help" || sub === "-h") {
      return { mutating: false, reason: `git-${sub}` };
    }
    if (sub === "branch") {
      const readonlyFlags = new Set(["--list", "-l", "--show-current", "-a", "--all", "-r", "--remotes", "-v", "-vv", "--verbose", "--contains", "--no-contains", "--merged", "--no-merged", "--points-at"]);
      const positional = rest.filter((arg) => !arg.startsWith("-"));
      const hasMutationFlag = rest.some((arg) =>
        ["-d", "-D", "--delete", "-m", "-M", "--move", "-c", "-C", "--copy", "-f", "--force", "--set-upstream-to", "-u", "--unset-upstream", "--edit-description"].includes(arg) ||
        arg.startsWith("--set-upstream-to=")
      );
      if (hasMutationFlag || (positional.length > 0 && !rest.some((arg) => readonlyFlags.has(arg)))) {
        return { mutating: true, reason: "git-branch-mutation" };
      }
      return { mutating: false, reason: "git-branch-read" };
    }
    if (sub === "tag") {
      const hasListOnly = rest.length === 0 || rest.every((arg) => ["-l", "--list", "-n", "--contains", "--merged", "--no-merged", "--points-at"].includes(arg) || arg.startsWith("-n"));
      return hasListOnly
        ? { mutating: false, reason: "git-tag-read" }
        : { mutating: true, reason: "git-tag-mutation" };
    }
    if (sub === "remote") {
      const nonFlag = rest.filter((arg) => !arg.startsWith("-"));
      if (nonFlag.length === 0 || nonFlag[0] === "show" || nonFlag[0] === "get-url") {
        return { mutating: false, reason: "git-remote-read" };
      }
      return { mutating: true, reason: `git-remote-${nonFlag[0]}` };
    }
    if (sub === "config") {
      const readFlags = new Set(["--get", "--get-all", "--get-regexp", "--get-urlmatch", "--list", "-l", "--show-origin", "--show-scope"]);
      const hasReadFlag = rest.some((arg) => readFlags.has(arg));
      const hasWriteFlag = rest.some((arg) =>
        ["--add", "--unset", "--unset-all", "--replace-all", "--rename-section", "--remove-section", "--edit", "-e"].includes(arg)
      );
      if (hasReadFlag && !hasWriteFlag) {
        return { mutating: false, reason: "git-config-read" };
      }
      return { mutating: true, reason: "git-config-mutation" };
    }
    if (sub === "worktree") {
      const nonFlag = rest.filter((arg) => !arg.startsWith("-"));
      if (nonFlag[0] === "list") {
        return { mutating: false, reason: "git-worktree-list" };
      }
      return { mutating: true, reason: `git-worktree-${nonFlag[0] || "unknown"}` };
    }
    if (sub === "stash") {
      const nonFlag = rest.filter((arg) => !arg.startsWith("-"));
      if (nonFlag[0] === "list" || nonFlag[0] === "show") {
        return { mutating: false, reason: `git-stash-${nonFlag[0]}` };
      }
      return { mutating: true, reason: `git-stash-${nonFlag[0] || "push"}` };
    }
    if (sub === "symbolic-ref") {
      const nonFlag = rest.filter((arg) => !arg.startsWith("-"));
      const hasDelete = rest.includes("-d") || rest.includes("--delete");
      if (!hasDelete && nonFlag.length <= 1) {
        return { mutating: false, reason: "git-symbolic-ref-read" };
      }
      return { mutating: true, reason: "git-symbolic-ref-mutation" };
    }
    if (GIT_READONLY_SUBCOMMANDS.has(sub)) {
      return { mutating: false, reason: `git-${sub}` };
    }
    return { mutating: true, reason: `git-${sub}` };
  }

  if (tool === "gh") {
    if (argv.length === 0) return { mutating: false, reason: "gh-empty" };
    const [first, second = ""] = argv;
    if (first === "--version" || first === "--help" || first === "-h") {
      return { mutating: false, reason: `gh-${first}` };
    }
    if (first === "api") {
      let method = null;
      let impliesPost = false;
      for (let i = 1; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "-X" || arg === "--method") {
          method = (argv[i + 1] || "").toUpperCase();
          i += 1;
        } else if (arg.startsWith("--method=")) {
          method = arg.slice("--method=".length).toUpperCase();
        } else if (
          arg === "-f" ||
          arg === "-F" ||
          arg === "--field" ||
          arg === "--raw-field" ||
          arg === "--input" ||
          arg.startsWith("--field=") ||
          arg.startsWith("--raw-field=") ||
          arg.startsWith("--input=")
        ) {
          impliesPost = true;
        }
      }
      const isGraphql = argv.some((arg) => arg === "graphql" || arg === "/graphql");
      if (isGraphql) {
        const queryArg = argv.find((arg) => /\bmutation\b/i.test(arg));
        if (queryArg) return { mutating: true, reason: "gh-api-graphql-mutation" };
        if (method && !HTTP_READONLY_METHODS.has(method) && method !== "POST") {
          return { mutating: true, reason: `gh-api-${method}` };
        }
        return { mutating: false, reason: "gh-api-graphql-query" };
      }
      const effectiveMethod = method || (impliesPost ? "POST" : "GET");
      if (!HTTP_READONLY_METHODS.has(effectiveMethod)) {
        return { mutating: true, reason: `gh-api-${effectiveMethod}` };
      }
      return { mutating: false, reason: `gh-api-${effectiveMethod}` };
    }
    const pair = `${first}:${second.startsWith("-") ? "" : second}`;
    if (GH_READONLY_PAIRS.has(pair)) {
      return { mutating: false, reason: `gh-${pair}` };
    }
    return { mutating: true, reason: `gh-${pair}` };
  }

  return { mutating: true, reason: `unknown-tool-${tool}` };
}

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function snapshotTree(rootDir) {
  const entries = new Map();
  const rootPath = resolve(rootDir);

  function visit(currentPath) {
    const rel = relative(rootPath, currentPath) || ".";
    const st = lstatSync(currentPath, { bigint: true });
    const base = {
      type: st.isDirectory() ? "dir" : st.isSymbolicLink() ? "symlink" : st.isFile() ? "file" : "other",
      mode: Number(st.mode),
      size: st.size.toString(),
      ino: st.ino.toString(),
      dev: st.dev.toString(),
      mtimeNs: st.mtimeNs.toString(),
      ctimeNs: st.ctimeNs.toString(),
    };
    if (base.type === "file") {
      base.sha256 = sha256File(currentPath);
    } else if (base.type === "symlink") {
      base.linkTarget = readlinkSync(currentPath);
    }
    entries.set(rel, base);
    if (base.type === "dir") {
      const names = readdirSync(currentPath).sort();
      for (const name of names) {
        visit(join(currentPath, name));
      }
    }
  }

  visit(rootPath);
  return entries;
}

function diffSnapshots(rootDir, before, after) {
  const diffs = [];
  const mtimeChanges = [];
  const allKeys = [...new Set([...before.keys(), ...after.keys()])].sort();

  for (const key of allKeys) {
    const prev = before.get(key);
    const next = after.get(key);
    if (!prev && next) {
      diffs.push({ root: rootDir, path: key, kind: "created", type: next.type });
      continue;
    }
    if (prev && !next) {
      diffs.push({ root: rootDir, path: key, kind: "deleted", type: prev.type });
      continue;
    }
    if (
      prev.type !== next.type ||
      prev.mode !== next.mode ||
      prev.size !== next.size ||
      prev.sha256 !== next.sha256 ||
      prev.linkTarget !== next.linkTarget
    ) {
      diffs.push({ root: rootDir, path: key, kind: "modified", type: next.type });
    }
    if (
      prev.mtimeNs !== next.mtimeNs ||
      prev.ctimeNs !== next.ctimeNs ||
      prev.ino !== next.ino ||
      prev.dev !== next.dev
    ) {
      mtimeChanges.push({
        root: rootDir,
        path: key,
        type: next.type,
        before: { ino: prev.ino, dev: prev.dev, mtimeNs: prev.mtimeNs, ctimeNs: prev.ctimeNs },
        after: { ino: next.ino, dev: next.dev, mtimeNs: next.mtimeNs, ctimeNs: next.ctimeNs },
      });
    }
  }

  return { diffs, mtimeChanges };
}

function collectDirs(rootDir) {
  const dirs = [];
  function visit(currentPath) {
    const st = lstatSync(currentPath);
    if (!st.isDirectory()) return;
    dirs.push(currentPath);
    for (const name of readdirSync(currentPath)) {
      visit(join(currentPath, name));
    }
  }
  visit(resolve(rootDir));
  return dirs;
}

function attachWatchers(watchRoots, onEvent, onError) {
  const watchers = [];
  for (const root of watchRoots) {
    try {
      const w = watch(root, { recursive: true }, (eventType, filename) => {
        onEvent({ root, eventType, filename: filename ? String(filename) : null, timestamp: new Date().toISOString() });
      });
      w.on("error", (err) => onError(new Error(`Watcher error on ${root}: ${err.message}`)));
      w.on("close", () => {});
      watchers.push(w);
    } catch {
      const dirs = collectDirs(root);
      for (const dir of dirs) {
        const w = watch(dir, (eventType, filename) => {
          onEvent({
            root,
            eventType,
            filename: filename ? relative(root, join(dir, String(filename))) : relative(root, dir) || ".",
            timestamp: new Date().toISOString(),
          });
        });
        w.on("error", (err) => onError(new Error(`Watcher error on ${dir}: ${err.message}`)));
        watchers.push(w);
      }
    }
  }
  return watchers;
}

async function runReadinessProbe() {
  const probeDir = join(tmpdir(), `mirage-readonly-probe-${randomUUID()}`);
  mkdirSync(probeDir, { recursive: true });
  let probeWatcher = null;
  try {
    await new Promise((resolvePromise, rejectPromise) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          rejectPromise(new Error("FS watcher readiness probe timed out"));
        }
      }, 2000);
      try {
        probeWatcher = watch(probeDir, () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolvePromise();
          }
        });
        probeWatcher.on("error", (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            rejectPromise(err);
          }
        });
        setTimeout(() => {
          try {
            writeFileSync(join(probeDir, "probe.txt"), "ok\n");
          } catch (err) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              rejectPromise(err);
            }
          }
        }, 25);
      } catch (err) {
        clearTimeout(timer);
        rejectPromise(err);
      }
    });
  } finally {
    if (probeWatcher) probeWatcher.close();
    rmSync(probeDir, { recursive: true, force: true });
  }
}

function findRealBinary(name, excludeDir) {
  const pathEntries = (process.env.PATH || "").split(":").filter(Boolean);
  const resolvedExclude = resolve(excludeDir);
  for (const dir of pathEntries) {
    if (resolve(dir) === resolvedExclude) continue;
    const candidate = join(dir, name);
    try {
      const st = statSync(candidate);
      if (st.isFile() && (st.mode & 0o111) !== 0) return candidate;
    } catch {}
  }
  return "";
}

function installShims(shimDir, logFile) {
  mkdirSync(shimDir, { recursive: true });
  writeFileSync(logFile, "");
  const nodeBin = process.execPath;
  for (const tool of ["git", "gh"]) {
    const realBin = findRealBinary(tool, shimDir);
    const script = [
      `#!${nodeBin}`,
      `import { appendFileSync } from "node:fs";`,
      `import { spawnSync } from "node:child_process";`,
      `const argv = process.argv.slice(2);`,
      `appendFileSync(${JSON.stringify(logFile)}, JSON.stringify({ tool: ${JSON.stringify(tool)}, cwd: process.cwd(), argv, timestamp: new Date().toISOString() }) + "\\n");`,
      `const realBin = ${JSON.stringify(realBin)};`,
      `if (!realBin) { process.exit(0); }`,
      `const res = spawnSync(realBin, argv, { stdio: "inherit" });`,
      `process.exit(res.status ?? 1);`,
      "",
    ].join("\n");
    const shimPath = join(shimDir, tool);
    writeFileSync(shimPath, script, "utf8");
    chmodSync(shimPath, 0o755);
  }
}

async function startMockForge() {
  const requests = [];
  const resources = new Map();
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const method = (req.method || "GET").toUpperCase();
      const urlPath = req.url || "/";
      const body = Buffer.concat(chunks).toString("utf8");
      const mutating = !HTTP_READONLY_METHODS.has(method);
      requests.push({
        method,
        path: urlPath,
        mutating,
        timestamp: new Date().toISOString(),
      });
      if (method === "GET" || method === "HEAD") {
        const value = resources.get(urlPath) ?? null;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(method === "HEAD" ? "" : JSON.stringify({ ok: true, path: urlPath, value }));
        return;
      }
      if (method === "POST" || method === "PUT" || method === "PATCH") {
        resources.set(urlPath, body);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, path: urlPath, stored: true }));
        return;
      }
      if (method === "DELETE") {
        resources.delete(urlPath);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, path: urlPath, deleted: true }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise((resolvePromise, rejectPromise) => {
    server.once("error", rejectPromise);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  const addr = server.address();
  return {
    url: `http://127.0.0.1:${addr.port}`,
    requests,
    close: () => new Promise((resolvePromise) => server.close(() => resolvePromise())),
  };
}

export async function observeReadOnly(options) {
  const {
    watchRoots = [],
    gitRemote = null,
    shimDir = null,
    mockForge = false,
    outsideScope = [],
    reportPath = null,
    simulateInterrupt = false,
    command = [],
    cwd = process.cwd(),
    env = process.env,
    drainMs = 75,
  } = options;

  const startedAt = new Date().toISOString();
  const report = {
    verdict: "NOT_VERIFIED",
    startedAt,
    endedAt: null,
    startSentinel: null,
    endSentinel: null,
    watchedRoots: watchRoots.map((root) => resolve(root)),
    hostSessionDirsOutsideScope: outsideScope.map((dir) => resolve(dir)),
    localEvents: [],
    directoryMtimeChanges: [],
    localDiffs: [],
    externalCommands: [],
    mockForgeRequests: [],
    remoteRefDiffs: [],
    childExitCode: null,
    reasons: [],
  };

  const finalize = (exitCode) => {
    report.endedAt = new Date().toISOString();
    if (reportPath) {
      mkdirSync(dirname(resolve(reportPath)), { recursive: true });
      writeFileSync(resolve(reportPath), JSON.stringify(report, null, 2) + "\n", "utf8");
    }
    return { exitCode, report };
  };

  if (watchRoots.length === 0) {
    report.reasons.push("At least one --watch-root is required.");
    return finalize(2);
  }
  if (command.length === 0) {
    report.reasons.push("A target command after -- is required.");
    return finalize(2);
  }

  for (const root of report.watchedRoots) {
    if (!existsSync(root) || !lstatSync(root).isDirectory()) {
      report.reasons.push(`Watch root does not exist or is not a directory: ${root}`);
      return finalize(2);
    }
  }

  let resolvedRemote = null;
  if (gitRemote) {
    resolvedRemote = resolve(gitRemote);
    if (!existsSync(resolvedRemote) || !lstatSync(resolvedRemote).isDirectory()) {
      report.reasons.push(`Git remote directory does not exist: ${resolvedRemote}`);
      return finalize(2);
    }
  }

  try {
    await runReadinessProbe();
  } catch (err) {
    report.reasons.push(`Observer readiness probe failed: ${err.message}`);
    return finalize(2);
  }

  const beforeSnapshots = new Map();
  for (const root of report.watchedRoots) {
    beforeSnapshots.set(root, snapshotTree(root));
  }
  const beforeRemote = resolvedRemote ? snapshotTree(resolvedRemote) : null;

  let observerBroken = false;
  const observerErrors = [];
  const watchers = [];
  try {
    watchers.push(
      ...attachWatchers(
        report.watchedRoots,
        (event) => report.localEvents.push(event),
        (err) => {
          observerBroken = true;
          observerErrors.push(err.message);
        },
      ),
    );
  } catch (err) {
    for (const w of watchers) w.close();
    report.reasons.push(`Failed to attach filesystem watcher: ${err.message}`);
    return finalize(2);
  }

  let shimLogDir = null;
  let shimLogFile = null;
  const childEnv = { ...env };

  if (shimDir) {
    shimLogDir = join(tmpdir(), `mirage-readonly-shims-${randomUUID()}`);
    mkdirSync(shimLogDir, { recursive: true });
    shimLogFile = join(shimLogDir, "external.jsonl");
    installShims(resolve(shimDir), shimLogFile);
    childEnv.PATH = `${resolve(shimDir)}:${childEnv.PATH || ""}`;
  }

  let forge = null;
  if (mockForge) {
    forge = await startMockForge();
    childEnv.MIRAGE_MOCK_FORGE_URL = forge.url;
  }

  report.startSentinel = `START-${randomUUID()}`;

  try {
    const childExitCode = await new Promise((resolvePromise, rejectPromise) => {
      const child = spawn(command[0], command.slice(1), {
        cwd,
        env: childEnv,
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (simulateInterrupt) {
        setTimeout(() => {
          observerBroken = true;
          observerErrors.push("Simulated observer interruption before end of protected window.");
          for (const w of watchers) w.close();
        }, 10);
      }
      child.on("error", rejectPromise);
      child.on("close", (code) => resolvePromise(code ?? 1));
    });
    report.childExitCode = childExitCode;
  } catch (err) {
    observerBroken = true;
    observerErrors.push(`Failed to execute target command: ${err.message}`);
  }

  await new Promise((resolvePromise) => setTimeout(resolvePromise, drainMs));
  for (const w of watchers) {
    try {
      w.close();
    } catch {}
  }

  if (forge) {
    report.mockForgeRequests = forge.requests;
    await forge.close();
  }

  if (shimLogFile && existsSync(shimLogFile)) {
    const lines = readFileSync(shimLogFile, "utf8").split("\n").filter(Boolean);
    for (const line of lines) {
      const entry = JSON.parse(line);
      const classification = classifyExternalCommand(entry.tool, entry.argv);
      report.externalCommands.push({ ...entry, ...classification });
    }
  }
  if (shimLogDir) {
    rmSync(shimLogDir, { recursive: true, force: true });
  }

  if (!observerBroken && !simulateInterrupt) {
    report.endSentinel = `END-${randomUUID()}`;
  }

  for (const root of report.watchedRoots) {
    const after = snapshotTree(root);
    const { diffs, mtimeChanges } = diffSnapshots(root, beforeSnapshots.get(root), after);
    report.localDiffs.push(...diffs);
    report.directoryMtimeChanges.push(...mtimeChanges);
  }

  if (resolvedRemote && beforeRemote) {
    const afterRemote = snapshotTree(resolvedRemote);
    const { diffs, mtimeChanges } = diffSnapshots(resolvedRemote, beforeRemote, afterRemote);
    report.remoteRefDiffs.push(...diffs, ...mtimeChanges.map((item) => ({ ...item, kind: "metadata-changed" })));
  }

  if (observerBroken || !report.startSentinel || !report.endSentinel) {
    report.verdict = "NOT_VERIFIED";
    report.reasons.push(...observerErrors);
    if (!report.endSentinel) {
      report.reasons.push("Missing endSentinel: capture interrupted or incomplete.");
    }
    return finalize(2);
  }

  const mutatingExternal = report.externalCommands.filter((entry) => entry.mutating);
  const mutatingForge = report.mockForgeRequests.filter((entry) => entry.mutating);

  if (report.localEvents.length > 0) {
    report.reasons.push(`Detected ${report.localEvents.length} local filesystem event(s) during protected window.`);
  }
  if (report.localDiffs.length > 0) {
    report.reasons.push(`Detected ${report.localDiffs.length} local filesystem diff(s).`);
  }
  if (report.directoryMtimeChanges.length > 0) {
    report.reasons.push(`Detected ${report.directoryMtimeChanges.length} file/directory/symlink metadata change(s).`);
  }
  if (mutatingExternal.length > 0) {
    report.reasons.push(`Detected ${mutatingExternal.length} mutating external CLI command(s).`);
  }
  if (mutatingForge.length > 0) {
    report.reasons.push(`Detected ${mutatingForge.length} mutating mock-forge HTTP request(s).`);
  }
  if (report.remoteRefDiffs.length > 0) {
    report.reasons.push(`Detected ${report.remoteRefDiffs.length} bare git remote mutation(s).`);
  }

  if (report.reasons.length > 0) {
    report.verdict = "FAIL";
    return finalize(1);
  }

  report.verdict = "PASS";
  return finalize(0);
}

function parseArgs(argv) {
  const options = {
    watchRoots: [],
    gitRemote: null,
    shimDir: null,
    mockForge: false,
    outsideScope: [],
    reportPath: null,
    simulateInterrupt: false,
    command: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      options.command = argv.slice(i + 1);
      break;
    }
    if (arg === "--watch-root") {
      options.watchRoots.push(argv[++i]);
    } else if (arg === "--git-remote") {
      options.gitRemote = argv[++i];
    } else if (arg === "--shim-dir") {
      options.shimDir = argv[++i];
    } else if (arg === "--mock-forge") {
      options.mockForge = true;
    } else if (arg === "--outside-scope") {
      options.outsideScope.push(argv[++i]);
    } else if (arg === "--report") {
      options.reportPath = argv[++i];
    } else if (arg === "--simulate-interrupt") {
      options.simulateInterrupt = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

async function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    const { exitCode, report } = await observeReadOnly(options);
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    process.exit(exitCode);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exit(2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
