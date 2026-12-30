import { spawnSync } from "node:child_process";
import type { SpawnSyncReturns } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { assertReadOnlyGh } from "../mirage/scripts/watch-pr.mts";
import { check, installFakeGh, pullRequest, repo } from "./verify-watch-pr-v2-live.ts";

export interface RuntimeTrust {
  executable: string;
  platform: string;
  provenance: string;
  sha256: string;
  version: string;
}

export interface RuntimeIdentity {
  path: string;
  release: string;
  node: string;
  bun: string | null;
  bunApi: string;
  platform: string;
  arch: string;
  executable: string;
  sha256?: string;
  provenance?: string;
}

export interface CliScenario {
  id: string;
  argv: string[];
  exit: number;
  expected: Record<string, unknown>;
  member?: Record<string, unknown>;
  error?: RegExp;
  setup?: () => void;
  gh?: string;
  calls?: number;
  requestSha256?: string;
}

export interface ToolCaseEvent {
  name: string;
  status: "pass" | "fail";
  reason?: string | undefined;
  executable: string;
  digest: string;
  argv: string[];
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  stderr: string;
  report?: Record<string, unknown> | undefined;
  requests: string[][];
}

export interface ToolParityLane {
  engine: string;
  suite: string;
  cases: Array<{
    name: string;
    status: "pass" | "fail";
    exitCode: number | null;
    signal?: NodeJS.Signals | null;
    stderr?: string;
    report?: Record<string, unknown> | undefined;
    requests?: string[][];
  }>;
}

export const expectedEngines = ["bun", "node24", "node26"];
export const sha256 = (input: string | Buffer): string => createHash("sha256").update(input).digest("hex");

const identityScript = `process.stdout.write(JSON.stringify({
  path: process.execPath, release: process.release.name, node: process.versions.node,
  bun: process.versions.bun ?? null, bunApi: typeof globalThis.Bun,
  platform: process.platform, arch: process.arch
}))`;

function requireProof(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function cleanRuntimeEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  for (const key of [
    "NODE_OPTIONS",
    "NODE_PATH",
    "NODE_V8_COVERAGE",
    "BUN_OPTIONS",
    "BUN_BE_BUN",
    "BUN_INSPECT",
    "NODE_INSPECT_RESUME_ON_START",
    "PYTHONPATH",
    "PYTHONSTARTUP",
    "LD_PRELOAD",
    "LD_LIBRARY_PATH",
    "DYLD_INSERT_LIBRARIES",
    "DYLD_LIBRARY_PATH",
    "NODE_COMPILE_CACHE",
    "NODE_TEST_CONTEXT",
    "BUN_CONFIG_NO_ENV_FILE",
  ]) {
    delete env[key];
  }
  return { ...env, BUN_CONFIG_NO_ENV_FILE: "1", NO_COLOR: "1" };
}

function meetsNode24Floor(version: string): boolean {
  const parts = version.split(".").map(Number);
  const major = parts[0] ?? 0;
  const minor = parts[1] ?? 0;
  return major === 24 && minor >= 3;
}

export function inspectRuntime(
  path: string,
  engine: string,
  options: { env?: Record<string, string | undefined>; cwd?: string; trust?: RuntimeTrust } = {},
): RuntimeIdentity {
  const { env = cleanRuntimeEnv(), cwd, trust } = options;
  requireProof(typeof path === "string" && isAbsolute(path), `${engine}: absolute runtime required`);
  const executable = realpathSync(path);
  requireProof(lstatSync(executable).isFile(), `${engine}: invalid runtime file`);
  if (trust) {
    requireProof(/^[a-f0-9]{64}$/u.test(trust.sha256) && sha256(readFileSync(executable)) === trust.sha256, `${engine}: runtime executable digest mismatch`);
  }
  const probe = spawnSync(executable, ["-e", identityScript], {
    ...(cwd !== undefined ? { cwd } : {}),
    env,
    encoding: "utf8",
    timeout: 10_000,
  });
  requireProof(probe.status === 0, `${engine}: runtime identity probe failed: ${probe.error?.message ?? probe.stderr}`);
  const identity = JSON.parse(probe.stdout) as RuntimeIdentity;
  const match =
    engine === "bun"
      ? identity.bun === "1.5.0" && identity.bunApi === "object"
      : identity.release === "node" &&
        identity.node?.split(".")[0] === engine.slice(4) &&
        (engine !== "node24" || meetsNode24Floor(identity.node)) &&
        identity.bun === null &&
        identity.bunApi === "undefined";
  requireProof(
    match && realpathSync(identity.path) === executable && identity.platform === process.platform && identity.arch === process.arch,
    `${engine}: wrong runtime identity`,
  );
  if (trust) {
    requireProof(
      (engine === "bun" ? identity.bun : identity.node) === trust.version &&
        trust.platform === `${identity.platform}-${identity.arch}` &&
        typeof trust.provenance === "string" &&
        trust.provenance.trim(),
      `${engine}: runtime provenance or version mismatch`,
    );
  }
  return {
    ...identity,
    executable,
    ...(trust ? { sha256: trust.sha256, provenance: trust.provenance } : {}),
  };
}

export function loadRuntimeTrust(file: string, root: string): Record<string, RuntimeTrust> {
  requireProof(
    isAbsolute(file) && relative(root, realpathSync(file)).startsWith("../"),
    "Runtime trust must be supplied from outside the checkout",
  );
  const entries = JSON.parse(readFileSync(file, "utf8")) as Record<string, RuntimeTrust>;
  requireProof(
    Object.keys(entries).sort().join() === [...expectedEngines].sort().join(),
    "Expected exactly Bun, Node 24 and Node 26 trust records",
  );
  return entries;
}

const body = "# Runtime conformance\n\nValid fixture.\n\n";
const bodyDigest = "af9f6daaf2045b73d4066f5eef980769da3403f2d648e156a75b2a7d9cf4156b";
const manifestDigest = "131c546f0321b526e5add2bddad508a57baecee1abdd0c7b0d3bbeae81f8950e";
const manifest = `spec.md body ${bodyDigest}
contract.txt abc1234 05d99b0121f93ca4310659b244570cf7f637a3a93db63846bfe4d4ce886cf28f
`;

function removeReadOnlyDir(dirPath: string): void {
  if (!existsSync(dirPath)) return;
  const chmodWalk = (current: string): void => {
    const st = lstatSync(current);
    if (st.isSymbolicLink()) return;
    if (st.isDirectory()) {
      chmodSync(current, 0o755);
      for (const name of readdirSync(current)) chmodWalk(join(current, name));
    } else {
      chmodSync(current, 0o644);
    }
  };
  try {
    chmodWalk(dirPath);
    rmSync(dirPath, { recursive: true, force: true });
  } catch {
    void 0;
  }
}

function specCases(project: string, dir: string): CliScenario[] {
  const spec = join(project, "spec.md");
  const contract = join(project, "contract.txt");
  writeFileSync(spec, `${body}## Review status\n\n- Body SHA-256: \`${bodyDigest}\`\n- Manifest SHA-256: \`${manifestDigest}\`\n\n\`\`\`text\n${manifest}\`\`\`\n`);
  writeFileSync(contract, "approved input\n");
  const specsDir = join(project, "docs/specs/2026/12");
  mkdirSync(specsDir, { recursive: true });
  writeFileSync(join(specsDir, "2026-12-30-sample.md"), "# Sample Spec\n\nContains searchable sample criterion.\n");

  const batchBody = "# Batch fixture\n\nIsolated batch body.\n\n";
  const batchSourceContent = "isolated batch input\n";
  const batchBodyDigest = sha256(batchBody);
  const batchSourceDigest = sha256(batchSourceContent);
  const batchManifest = `batch-spec.md body ${batchBodyDigest}\nbatch-source.txt abc1234 ${batchSourceDigest}\n`;
  const batchManifestDigest = sha256(batchManifest);
  writeFileSync(join(project, "batch-spec.md"), `${batchBody}## Review status\n\nDraft.\n`);
  writeFileSync(join(project, "batch-source.txt"), batchSourceContent);
  const batchDir = join(dir, "review-batch");

  const argv = ["verify-spec", "--root", project, "--spec", "spec.md"];
  return [
    { id: "valid-spec", argv, exit: 0, expected: { ok: true, entriesChecked: 2, bodySha256: bodyDigest, manifestSha256: manifestDigest } },
    { id: "tampered-source", argv, exit: 1, setup: () => writeFileSync(contract, "tampered input\n"), expected: { ok: false }, error: /contract\.txt/u },
    { id: "invalid-arguments", argv: ["verify-spec", "--unknown"], exit: 2, expected: { ok: false }, error: /Unknown flag/u },
    {
      id: "scan-specs",
      argv: ["scan-specs", "--root", project, "--query", "sample"],
      exit: 0,
      expected: { ok: true, command: "scan-specs", directoryStatus: "present", complete: true, totalScanned: 1, matchedCount: 1 },
    },
    {
      id: "freeze-batch",
      argv: ["freeze-batch", "--root", project, "--spec", "batch-spec.md", "--rev", "abc1234", "--batch-dir", batchDir, "--source", "batch-source.txt"],
      exit: 0,
      expected: { ok: true, command: "freeze-batch", specPath: "batch-spec.md", entryCount: 2, bodySha256: batchBodyDigest, manifestSha256: batchManifestDigest, manifest: batchManifest },
    },
    {
      id: "verify-batch",
      argv: ["verify-batch", "--root", project, "--spec", "batch-spec.md", "--batch-dir", batchDir],
      exit: 0,
      expected: { ok: true, command: "verify-batch", specPath: "batch-spec.md", entriesChecked: 2, bodySha256: batchBodyDigest, manifestSha256: batchManifestDigest, originalVerified: null },
    },
  ];
}

function watchCases(root: string): { audit: string; bin: string; cases: CliScenario[] } {
  const audit = join(root, "gh.jsonl");
  const bin = join(root, "bin");
  installFakeGh(bin, { 101: pullRequest(101), 102: pullRequest(102, {}, [check("FAILURE")]) }, audit);
  const gh = join(bin, "gh");
  const malformed = join(bin, "malformed");
  writeFileSync(malformed, `#!${process.execPath}\nprocess.stdout.write("not JSON");\n`, { mode: 0o500 });
  const argv = ["inspect", "--repo", repo, "--pr", "101"];
  return {
    audit,
    bin,
    cases: [
      {
        id: "read-only-inspection",
        argv,
        gh,
        calls: 1,
        exit: 0,
        requestSha256: "8c43ca17fbca5a73011aa13bc4f6e6688f5bf86918a835de1f9730dbc517c93f",
        expected: { ok: true, stopReason: "one_shot", pollingEnded: true, polls: 1, humanConsentRequired: true },
        member: { queryIntegrity: "ok", ci: "green" },
      },
      {
        id: "missing-gh",
        argv,
        gh: join(bin, "absent"),
        calls: 0,
        exit: 1,
        expected: { ok: false, stopReason: "query_error" },
        member: { queryIntegrity: "query_error" },
      },
      {
        id: "malformed-gh",
        argv,
        gh: malformed,
        calls: 0,
        exit: 1,
        expected: { ok: false, stopReason: "query_error" },
        member: { queryIntegrity: "query_error" },
      },
      { id: "invalid-arguments", argv: ["inspect", "--repo", repo], gh, calls: 0, exit: 2, expected: { ok: false } },
      {
        id: "bounded-failing-check",
        argv: ["inspect", "--repo", repo, "--pr", "102", "--watch", "--until", "checks"],
        gh,
        calls: 1,
        exit: 1,
        requestSha256: "db5f13563a5ea44f46506042264b9fa07de7e6a3c776a590ebc5fb3b28537bf9",
        expected: { ok: false, stopReason: "checks_failed", pollingEnded: true, polls: 1, humanConsentRequired: true },
        member: { queryIntegrity: "ok", ci: "failing" },
      },
    ],
  };
}

function configCases(project: string): CliScenario[] {
  const mirageDir = join(project, ".mirage");
  mkdirSync(mirageDir, { recursive: true });
  const configPath = join(mirageDir, "config.toml");
  const badPath = join(mirageDir, "bad.toml");
  const stateInput = join(project, "state-input.json");
  const configContent = '# Valid\nversion = 1\n[specs]\ndir = "docs/specs"\n';
  writeFileSync(configPath, configContent);
  writeFileSync(badPath, "version = 1\nextra = true\n");
  writeFileSync(join(project, ".gitignore"), ".mirage/state.json\n");
  writeFileSync(
    stateInput,
    JSON.stringify({
      schemaVersion: 1,
      detectedSources: { "git-history": { available: false, detail: "runtime-case" } },
      retroCursor: { lastRunAt: "2026-12-28T00:00:00Z", lastCommitSha: null, lastCiRunId: null, lastTranscriptWatermark: null },
      signals: [],
    }),
  );
  return [
    {
      id: "valid-config",
      argv: ["validate", "--root", project],
      exit: 0,
      expected: { ok: true, command: "validate", configPath: ".mirage/config.toml", stateGitignored: true },
    },
    {
      id: "invalid-config",
      argv: ["validate", "--root", project, "--config", ".mirage/bad.toml"],
      exit: 1,
      expected: { ok: false, command: "validate", configPath: ".mirage/bad.toml" },
      error: /Unknown top-level/u,
    },
    {
      id: "confined-state-update",
      argv: ["state-update", "--root", project, "--input", stateInput],
      exit: 0,
      expected: { ok: true, command: "state-update", statePath: ".mirage/state.json", gitignored: true, signalCount: 0 },
    },
    {
      id: "stat-identity",
      argv: ["stat-identity", "--root", project, "--path", ".mirage/config.toml"],
      exit: 0,
      expected: {
        ok: true,
        command: "stat-identity",
        path: ".mirage/config.toml",
        exists: true,
        nlink: 1,
        size: Buffer.byteLength(configContent),
        sha256: sha256(configContent),
      },
    },
  ];
}

function retroCases(project: string): CliScenario[] {
  const mirageDir = join(project, ".mirage");
  const transcripts = join(project, "transcripts");
  mkdirSync(mirageDir, { recursive: true });
  mkdirSync(transcripts, { recursive: true });
  writeFileSync(join(mirageDir, "config.toml"), 'version = 1\n[retro]\nexclude_paths = ["docs/legacy.md"]\n');
  writeFileSync(
    join(transcripts, "01.jsonl"),
    JSON.stringify({ is_error: true, text: "verify check failed", timestamp: "2026-12-28T00:00:00Z" }) + "\n",
  );
  return [
    {
      id: "dry-run-collect",
      argv: ["collect", "--root", project, "--transcript-dir", transcripts, "--now", "2026-12-28T00:00:00Z", "--update-state", "--dry-run"],
      exit: 0,
      expected: { ok: true, command: "collect", dryRun: true, stateUpdated: false, signalCount: 1, actionableCount: 1 },
    },
    {
      id: "update-state-cursor",
      argv: ["collect", "--root", project, "--transcript-dir", transcripts, "--now", "2026-12-28T00:00:00Z", "--update-state"],
      exit: 0,
      expected: { ok: true, command: "collect", dryRun: false, stateUpdated: true, statePath: ".mirage/state.json", signalCount: 1 },
    },
    { id: "invalid-arguments", argv: ["collect", "--unknown"], exit: 2, expected: { ok: false, command: "collect" }, error: /Unknown flag/u },
  ];
}

export function assertCliResult(
  result: Pick<SpawnSyncReturns<string>, "status" | "stderr"> & { signal?: NodeJS.Signals | null; error?: Error },
  scenario: Pick<CliScenario, "exit" | "expected" | "member" | "error" | "calls" | "requestSha256">,
  report: Record<string, unknown>,
  requests: string[][],
): void {
  requireProof(
    !result.signal && !result.error && result.status === scenario.exit,
    `Expected CLI exit ${scenario.exit}, got ${result.signal ?? result.status}`,
  );
  requireProof(!result.stderr, `Unexpected CLI stderr: ${result.stderr}`);
  for (const [key, expected] of Object.entries(scenario.expected)) {
    requireProof(report[key] === expected, `Unexpected ${key}: ${JSON.stringify(report[key])}`);
  }
  const members = Array.isArray(report.members) ? (report.members as Array<Record<string, unknown>>) : [];
  for (const [key, expected] of Object.entries(scenario.member ?? {})) {
    requireProof(members[0]?.[key] === expected, `Unexpected member ${key}: ${JSON.stringify(report.members)}`);
  }
  if (scenario.error) requireProof(scenario.error.test(JSON.stringify(report)), "Expected diagnostic missing");
  requireProof(requests.length === (scenario.calls ?? 0), `Unexpected number of gh calls: ${requests.length}`);
  for (const request of requests) {
    assertReadOnlyGh(request);
    requireProof(sha256(JSON.stringify(request)) === scenario.requestSha256, "Unexpected read-only GitHub request argv");
  }
}

const VOLATILE_PARITY_KEYS = new Set(["elapsedSeconds", "dev", "ino", "batchDir"]);

export function reconcileToolParity(
  expected: Record<string, string[]>,
  lanes: ToolParityLane[],
): string[] {
  const issues: string[] = [];
  for (const [suite, ids] of Object.entries(expected)) {
    let baseline: string | undefined;
    for (const engine of expectedEngines) {
      const current = lanes.filter((lane) => lane.engine === engine && lane.suite === suite);
      if (current.length !== 1 || JSON.stringify(current[0]?.cases.map((t) => t.name)) !== JSON.stringify(ids)) {
        issues.push(`${engine} ${suite}: incomplete compatibility case set`);
        continue;
      }
      const signature = JSON.stringify(
        current[0]?.cases.map((t) => {
          const rawReport = t.report ?? {};
          const report = Object.fromEntries(Object.entries(rawReport).filter(([k]) => !VOLATILE_PARITY_KEYS.has(k)));
          return { name: t.name, status: t.status, exit: t.exitCode, signal: t.signal, stderr: t.stderr, report, requests: t.requests };
        }),
      );
      if (baseline === undefined) baseline = signature;
      else if (signature !== baseline) issues.push(`${engine} ${suite}: semantic outcomes differ between engines`);
    }
  }
  return issues;
}

function escapeXml(text: string): string {
  return String(text).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function writeToolReport(path: string, suite: string, cases: ToolCaseEvent[]): void {
  const xml = cases
    .map((t) => {
      const open = `<testcase file="${escapeXml(suite)}" name="${escapeXml(t.name)}">`;
      return `${open}${t.status === "pass" ? "" : `<failure message="${escapeXml(t.reason ?? "")}"/>`}</testcase>`;
    })
    .join("\n");
  writeFileSync(path, `<testsuite name="${escapeXml(suite)}" tests="${cases.length}">\n${xml}\n</testsuite>\n`, { flag: "wx" });
}

function verifyCommonJsAncestor(
  executable: string,
  installedDir: string,
  tool: string,
  project: string,
  env: Record<string, string | undefined>,
  dir: string,
  watchGh?: string,
): void {
  const cjsRoot = join(dir, "cjs-ancestor");
  const cjsMirage = join(cjsRoot, "mirage");
  mkdirSync(cjsRoot, { recursive: true });
  writeFileSync(join(cjsRoot, "package.json"), JSON.stringify({ name: "cjs-check", type: "commonjs" }) + "\n");
  cpSync(installedDir, cjsMirage, { recursive: true });
  const cjsScriptPath = join(cjsMirage, "scripts", tool);
  let argv: string[];
  let runEnv: Record<string, string | undefined> = env;
  if (tool === "mirage-config.mts") {
    argv = [cjsScriptPath, "validate", "--root", project];
  } else if (tool === "retro-signals.mts") {
    argv = [cjsScriptPath, "collect", "--root", project, "--dry-run"];
  } else if (tool === "spec-integrity.mts") {
    argv = [cjsScriptPath, "check-path", "--root", project, "--spec", "spec.md", "--mode", "read"];
  } else if (tool === "watch-pr.mts") {
    argv = [cjsScriptPath, "inspect", "--repo", repo, "--pr", "101"];
    if (watchGh) runEnv = { ...env, MIRAGE_GH_BIN: watchGh };
  } else {
    throw new Error(`Unsupported tool for CommonJS ancestor check: ${tool}`);
  }
  const checkRes = spawnSync(executable, argv, { cwd: cjsRoot, env: runEnv, encoding: "utf8", timeout: 15_000 });
  requireProof(
    checkRes.status === 0 && !checkRes.stderr,
    `CommonJS ancestor execution failed for ${tool}: exit=${checkRes.status} stderr=${checkRes.stderr}`,
  );
  const parsed = JSON.parse(checkRes.stdout) as { ok?: unknown };
  requireProof(parsed.ok === true, `CommonJS ancestor returned unexpected JSON payload for ${tool}`);
}

export function runToolSuite(
  root: string,
  source: string,
  suppliedRuntime: RuntimeTrust,
  dir: string,
  engine: string,
  expectedCases: string[] | undefined,
): { exitCode: number; signal: null; events: ToolCaseEvent[]; completed: true; runtime: RuntimeIdentity } {
  const project = join(dir, "project");
  const home = join(dir, "profile");
  const installed = join(dir, "installed");
  mkdirSync(project);
  mkdirSync(home);
  cpSync(join(root, "mirage"), installed, { recursive: true });
  const files: string[] = [];
  for (const file of readdirSync(installed, { recursive: true, withFileTypes: true })) {
    requireProof(
      !file.isSymbolicLink() &&
        !["package.json", "node_modules", "bun.lock", "bun.lockb", "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"].includes(
          file.name,
        ),
      "Unexpected package dependency or symlink",
    );
    if (file.isFile()) files.push(join(file.parentPath, file.name));
  }
  for (let ancestor = dir; ; ancestor = dirname(ancestor)) {
    requireProof(!existsSync(join(ancestor, "node_modules")), "Unexpected ancestor node_modules");
    if (ancestor === dirname(ancestor)) break;
  }
  files.sort();
  const packageInventory = (): Array<[string, string]> => files.map((filePath) => [relative(installed, filePath), sha256(readFileSync(filePath))]);
  const inventory = JSON.stringify(packageInventory());
  for (const file of files) chmodSync(file, 0o400);
  const tool = source.split("/").at(-1) ?? "";
  let audit: string | undefined;
  let bin = home;
  let cases: CliScenario[];
  if (tool === "watch-pr.mts") {
    const wc = watchCases(dir);
    audit = wc.audit;
    bin = wc.bin;
    cases = wc.cases;
  } else if (tool === "mirage-config.mts") {
    cases = configCases(project);
  } else if (tool === "retro-signals.mts") {
    cases = retroCases(project);
  } else {
    cases = specCases(project, dir);
  }
  requireProof(
    Array.isArray(expectedCases) &&
      new Set(expectedCases).size === expectedCases.length &&
      JSON.stringify(cases.map((item) => item.id)) === JSON.stringify(expectedCases),
    "Incomplete CLI case inventory",
  );
  const env: Record<string, string | undefined> = { HOME: home, PATH: bin, BUN_CONFIG_NO_ENV_FILE: "1" };
  const runtime = inspectRuntime(suppliedRuntime.executable, engine, { cwd: dir, env, trust: suppliedRuntime });
  if (engine === "node24" || engine === "node26") {
    verifyCommonJsAncestor(runtime.executable, installed, tool, project, env, dir, audit ? join(bin, "gh") : undefined);
  }
  const reportPath = join(dir, "report.xml");
  let results: ToolCaseEvent[];
  try {
    results = cases.map((scenario) => {
      const executable = realpathSync(runtime.executable);
      const digest = sha256(readFileSync(executable));
      requireProof(digest === runtime.sha256 && executable === runtime.executable, "Runtime changed before CLI invocation");
      scenario.setup?.();
      if (audit) writeFileSync(audit, "");
      const argv = [join(installed, "scripts", tool), ...scenario.argv];
      const response = spawnSync(executable, argv, {
        cwd: project,
        env: { ...env, ...(scenario.gh ? { MIRAGE_GH_BIN: scenario.gh } : {}) },
        encoding: "utf8",
        timeout: 15_000,
      });
      requireProof(sha256(readFileSync(executable)) === digest, "Runtime changed during CLI invocation");
      let status: "pass" | "fail" = "pass";
      let reason: string | undefined;
      let report: Record<string, unknown> | undefined;
      const requests =
        audit && existsSync(audit)
          ? (readFileSync(audit, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line) as string[]))
          : [];
      try {
        report = JSON.parse(response.stdout) as Record<string, unknown>;
        assertCliResult(response, scenario, report, requests);
      } catch (error) {
        status = "fail";
        reason = error instanceof Error ? error.message : String(error);
      }
      return {
        name: scenario.id,
        status,
        ...(reason !== undefined ? { reason } : {}),
        executable,
        digest,
        argv,
        exitCode: response.status,
        signal: response.signal,
        stderr: response.stderr,
        ...(report !== undefined ? { report } : {}),
        requests,
      };
    });
  } finally {
    removeReadOnlyDir(join(dir, "review-batch"));
  }
  requireProof(
    JSON.stringify(packageInventory()) === inventory &&
      readdirSync(installed, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).length === files.length,
    "Installed package changed during execution",
  );
  const caseSuccess = results.every((result) => result.status === "pass");
  writeFileSync(
    join(dir, "cases.json"),
    JSON.stringify({ runtime, packageSha256: sha256(inventory), completed: true, cases: results }, null, 2) + "\n",
    { flag: "wx" },
  );
  writeToolReport(reportPath, source, results);
  return { exitCode: caseSuccess ? 0 : 1, signal: null, events: results, completed: true, runtime };
}
