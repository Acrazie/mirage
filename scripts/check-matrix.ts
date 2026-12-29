import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { validateJUnit } from "./check-junit.ts";
import { auditInventory, expectedSuites, reconcileSuites } from "./test-suite-inventory.ts";
import type { SuiteInventory, SuiteReceipt } from "./test-suite-inventory.ts";
import { nodeOutcomes, type NodeTestEvent } from "./test-runner-events.ts";
import { cleanRuntimeEnv, expectedEngines, inspectRuntime, loadRuntimeTrust, reconcileToolParity, runToolSuite, sha256 } from "./check-tool-runtime.ts";
import type { RuntimeIdentity, ToolCaseEvent } from "./check-tool-runtime.ts";

const ROOT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), ".."));
const readJson = (filePath: string): unknown => JSON.parse(readFileSync(filePath, "utf8"));

function sourceDigest(root: string): string {
  const digest = createHash("sha256");
  const metadata = new Set([".agents/plugins", ".claude-plugin", ".cursor-plugin", ".dagger", ".github", ".agents"]);
  function visit(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : Number(a.name > b.name)))) {
      const file = join(dir, entry.name);
      const rel = relative(root, file);
      if (
        ["node_modules", "__pycache__", "sdk"].includes(entry.name) ||
        entry.name.endsWith(".local.md") ||
        entry.name.endsWith(".local.json") ||
        (entry.name.startsWith(".") &&
          !metadata.has(rel) &&
          !/[/-](?:\.claude-plugin|\.codex-plugin|\.cursor-plugin|\.agents|\.gitkeep)$/u.test(rel))
      ) {
        continue;
      }
      if (entry.isDirectory()) visit(file);
      if (entry.isFile()) digest.update(JSON.stringify([rel, sha256(readFileSync(file))]));
    }
  }
  visit(root);
  return digest.digest("hex");
}

function checkedFile(filePath: string): string {
  const stat = lstatSync(filePath);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 32_000_000) throw new Error(`Invalid evidence file: ${filePath}`);
  return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(filePath));
}

function save(filePath: string, data: unknown): void {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
}

interface ProcessResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  signal: NodeJS.Signals | null;
  processError?: string | undefined;
}

function runProcess(command: string, args: string[], cwd: string, env: Record<string, string | undefined>, timeout = 240_000): Promise<ProcessResult> {
  return new Promise((res) => {
    execFile(command, args, { cwd, env, encoding: "utf8", timeout, maxBuffer: 8_000_000 }, (error, stdout, stderr) => {
      const exitCode = error ? (typeof error.code === "number" ? error.code : null) : 0;
      res({
        exitCode,
        stdout,
        stderr,
        signal: error?.signal ?? null,
        processError: exitCode === null ? error?.message : undefined,
      });
    });
  });
}

async function nativeRepoSuite({
  suite,
  dir,
  node,
  env,
}: {
  suite: string;
  dir: string;
  node: string;
  env: Record<string, string | undefined>;
}): Promise<{ argv: string[]; reportSha256: string; cases: number; exitCode: number | null }> {
  const report = join(dir, "report.xml");
  const eventFile = join(dir, "node-events.jsonl");
  const argv = [
    node,
    "--disable-warning=ExperimentalWarning",
    "--test",
    "--test-reporter=junit",
    `--test-reporter-destination=${report}`,
    `--test-reporter=${join(ROOT, "scripts/node-test-events.ts")}`,
    `--test-reporter-destination=${eventFile}`,
    join(ROOT, suite),
  ];
  const result = await runProcess(argv[0] ?? node, argv.slice(1), ROOT, env);
  writeFileSync(join(dir, "process.log"), result.stdout + result.stderr);
  save(join(dir, "process.json"), { argv, exitCode: result.exitCode, signal: result.signal, error: result.processError });
  const events = nodeOutcomes(
    checkedFile(eventFile)
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line) as NodeTestEvent),
    ROOT,
    suite,
  );
  if (result.processError) throw new Error(result.processError);
  const xml = checkedFile(report);
  const cases = validateJUnit(xml, { runner: "node", cwd: ROOT, source: suite, completed: true, events, exitCode: result.exitCode, signal: result.signal });
  return { argv, reportSha256: sha256(xml), cases: cases.length, exitCode: result.exitCode };
}

function statusFor(error: unknown): string {
  const code = error !== null && typeof error === "object" && "code" in error ? String(error.code) : "";
  return ["ENOENT", "EACCES", "ENOTDIR"].includes(code) ? "BLOCKED" : "FAIL";
}

function locate(name: string, explicitPath?: string): string {
  const selected = explicitPath?.includes("/") ? resolve(explicitPath) : Bun.which(explicitPath ?? name);
  if (!selected) {
    const error = new Error(`${name} unavailable`) as Error & { code?: string };
    error.code = "ENOENT";
    throw error;
  }
  return realpathSync(selected);
}

async function main(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      profile: { type: "string" },
      platform: { type: "string" },
      node: { type: "string" },
      runtimes: { type: "string" },
      revision: { type: "string" },
    },
  });
  const profile = values.profile;
  if (profile !== "repo" && profile !== "tools") {
    throw new Error("Select --profile repo|tools");
  }
  const platform = `${process.platform}-${process.arch}`;
  if (values.platform && values.platform !== platform) throw new Error(`Observed platform is ${platform}`);
  const revision = values.revision ?? process.env.MIRAGE_MATRIX_REVISION ?? null;
  const attempt = process.env.MIRAGE_MATRIX_ATTEMPT ?? null;
  if (revision !== null && !/^[a-f0-9]{40}$/u.test(revision)) throw new Error("Expected an exact revision SHA");
  const inventory = readJson(join(ROOT, "scripts/test-suite-inventory.json")) as SuiteInventory;
  auditInventory(ROOT, inventory);
  const expected = expectedSuites(inventory, platform, profile);
  const evidence = mkdtempSync(join(realpathSync(process.env.MIRAGE_MATRIX_EVIDENCE_ROOT ?? tmpdir()), "mirage-matrix-"));
  const sourceSha256 = sourceDigest(ROOT);
  const env = cleanRuntimeEnv();
  console.log(`Matrix ${profile}/${platform}: ${evidence}`);
  const engines = profile === "tools" ? expectedEngines : ["node26"];
  const trust = profile === "tools" ? loadRuntimeTrust(values.runtimes ?? "", ROOT) : null;
  let failed = false;
  const lanes: Array<{ engine: string; runtime: RuntimeIdentity | undefined; expected: string[]; receipts: SuiteReceipt[]; issues: string[] }> = [];
  const toolRuns: Array<{ engine: string; suite: string; cases: ToolCaseEvent[] }> = [];
  for (const engine of engines) {
    const receipts: Array<SuiteReceipt & Record<string, unknown>> = [];
    let runtime: RuntimeIdentity | undefined;
    let prerequisite: unknown;
    try {
      if (profile === "tools" && trust) {
        const trustRec = trust[engine];
        if (!trustRec) throw new Error(`Missing trust record for ${engine}`);
        runtime = inspectRuntime(trustRec.executable, engine, { env, trust: trustRec });
      } else {
        runtime = inspectRuntime(locate("node", values.node), engine, { env });
      }
    } catch (error) {
      prerequisite = error;
    }
    const pending = [...expected.entries()];
    for (const [index, suite] of pending) {
      const dir = join(evidence, `${engine}-${index + 1}`);
      mkdirSync(dir);
      const common = {
        suite,
        source: sourceDigestFor(suite),
        platform,
        engine,
        runId: dirname(dir).split("/").at(-1),
        revision,
        attempt,
        sourceSha256,
        runtime,
        started: new Date().toISOString(),
      };
      let receipt: SuiteReceipt & Record<string, unknown>;
      try {
        if (prerequisite) throw prerequisite;
        if (!runtime) throw new Error(`Missing runtime for ${engine}`);
        let result: { exitCode: number | null; cases: number; reportSha256: string; argv?: string[] };
        if (profile === "tools" && trust) {
          const trustRec = trust[engine];
          if (!trustRec) throw new Error(`Missing trust record for ${engine}`);
          const outcome = runToolSuite(ROOT, suite, trustRec, dir, engine, inventory.cliCases?.[suite]);
          toolRuns.push({ engine, suite, cases: outcome.events });
          const xml = checkedFile(join(dir, "report.xml"));
          const cases = validateJUnit(xml, { runner: "bun", cwd: ROOT, source: suite, ...outcome });
          result = { exitCode: outcome.exitCode, cases: cases.length, reportSha256: sha256(xml) };
        } else {
          result = await nativeRepoSuite({ suite, dir, env, node: runtime.executable });
        }
        receipt = { ...common, ...result, status: "PASS" };
      } catch (error) {
        receipt = {
          ...common,
          status: prerequisite ? "BLOCKED" : statusFor(error),
          reason: error instanceof Error ? error.message : String(error),
        };
      }
      receipt.finished = new Date().toISOString();
      save(join(dir, "receipt.json"), receipt);
      receipts[index] = receipt;
      console.log(`${receipt.status} ${engine} ${suite}${receipt.reason ? `: ${receipt.reason}` : ""}`);
    }
    const observed = receipts.filter(Boolean);
    const issues = reconcileSuites(expected, observed);
    if (issues.length) failed = true;
    lanes.push({ engine, runtime, expected, receipts: observed, issues });
  }
  const parityIssues = trust && inventory.cliCases ? reconcileToolParity(inventory.cliCases, toolRuns) : [];
  for (const issue of parityIssues) console.error(issue);
  if (parityIssues.length) failed = true;
  if (sourceDigest(ROOT) !== sourceSha256) {
    console.error("Input source changed during execution");
    failed = true;
  }
  save(join(evidence, "summary.json"), { profile, platform, revision, attempt, sourceSha256, lanes, parityIssues, ok: !failed });
  return failed ? 1 : 0;
}

function sourceDigestFor(file: string): { file: string; sha256: string } {
  return { file, sha256: sha256(readFileSync(join(ROOT, file))) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
