import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { validateJUnit } from "./check-junit.mjs";
import { auditInventory, expectedSuites, reconcileSuites } from "./test-suite-inventory.mjs";
import { bunInspectorArgs, bunOutcomes, inspectBun, nodeOutcomes } from "./test-runner-events.mjs";
import { cleanRuntimeEnv, expectedEngines, inspectRuntime, loadRuntimeTrust, reconcileToolParity, runToolSuite, sha256 } from "./check-tool-runtime.mjs";

const ROOT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), ".."));
const readJson = path => JSON.parse(readFileSync(path, "utf8"));

function sourceDigest(root) {
  const digest = createHash("sha256");
  const metadata = new Set([".agents/plugins", ".claude-plugin", ".cursor-plugin", ".dagger", ".github", ".agents"]);
  function visit(path) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name))) {
      const file = join(path, entry.name);
      const rel = relative(root, file);
      if (["node_modules", "__pycache__", "sdk"].includes(entry.name) || entry.name.endsWith(".local.md") ||
          entry.name.endsWith(".local.json") || (entry.name.startsWith(".") && !metadata.has(rel) &&
            !/[/-](?:\.claude-plugin|\.codex-plugin|\.cursor-plugin|\.agents|\.gitkeep)$/u.test(rel))) continue;
      if (entry.isDirectory()) visit(file);
      if (entry.isFile()) digest.update(JSON.stringify([rel, sha256(readFileSync(file))]));
    }
  }
  visit(root);
  return digest.digest("hex");
}

function checkedFile(path) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 32_000_000) throw new Error(`Invalid evidence file: ${path}`);
  return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path));
}

function save(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
}

function runProcess(command, args, cwd, env, timeout = 240_000) {
  return new Promise(resolve => {
    execFile(command, args, { cwd, env, encoding: "utf8", timeout, maxBuffer: 8_000_000 },
      (error, stdout, stderr) => {
        const exitCode = error ? (typeof error.code === "number" ? error.code : null) : 0;
        resolve({ exitCode, stdout, stderr, signal: error?.signal ?? null,
          processError: exitCode === null ? error.message : undefined });
      });
  });
}

async function nativeSuite({ suite, profile, dir, node, bun, python, env }) {
  const report = join(dir, "report.xml");
  let result, argv, runner, events;
  if (profile === "repo" || profile === "statechart") {
    const eventFile = join(dir, "node-events.jsonl");
    runner = "node";
    argv = [node, "--disable-warning=ExperimentalWarning", "--test",
      "--test-reporter=junit", `--test-reporter-destination=${report}`,
      `--test-reporter=${join(ROOT, "scripts/node-test-events.mjs")}`, `--test-reporter-destination=${eventFile}`,
      join(ROOT, suite)];
    const statechartTimeout = process.platform === "linux" && process.arch === "x64" ? 600_000 : 360_000;
    result = await runProcess(argv[0], argv.slice(1), ROOT, env, profile === "statechart" ? statechartTimeout : undefined);
    writeFileSync(join(dir, "process.log"), result.stdout + result.stderr);
    save(join(dir, "process.json"), { argv, exitCode: result.exitCode, signal: result.signal, error: result.processError });
    events = nodeOutcomes(checkedFile(eventFile).trimEnd().split("\n").map(line => JSON.parse(line)), ROOT, suite);
  } else if (profile === "watch-pr") {
    runner = "bun";
    const args = ["--reporter=junit", `--reporter-outfile=${report}`, join(ROOT, suite)];
    argv = [bun, ...bunInspectorArgs(args)];
    result = await inspectBun(bun, args, { cwd: ROOT, env });
    writeFileSync(join(dir, "process.log"), result.stdout + result.stderr);
    save(join(dir, "process.json"), { argv, exitCode: result.exitCode, protocolError: result.protocolError });
    save(join(dir, "bun-events.json"), result.records);
    if (!result.completed) throw new Error(result.protocolError ?? "Incomplete Bun inspector handshake or disconnect");
    events = bunOutcomes(result.records, ROOT, suite, result.stderr);
  } else {
    runner = "python";
    argv = [python, "-B", join(ROOT, "scripts/check-python-tests.py"), "--evidence-dir", dir, "--source", suite];
    result = await runProcess(argv[0], argv.slice(1), ROOT, env);
    writeFileSync(join(dir, "process.log"), result.stdout + result.stderr);
    save(join(dir, "process.json"), { argv, exitCode: result.exitCode, signal: result.signal, error: result.processError });
    const parsed = JSON.parse(checkedFile(join(dir, "events.json")));
    if (!parsed.completed) throw new Error("Incomplete Python terminal capture");
    events = parsed.cases;
  }
  if (result.processError) throw new Error(result.processError);
  const xml = checkedFile(report);
  const cases = validateJUnit(xml, { runner, cwd: ROOT, source: suite, completed: true, events,
    exitCode: result.exitCode, signal: result.signal });
  return { argv, reportSha256: sha256(xml), cases: cases.length, exitCode: result.exitCode };
}

function statusFor(error) {
  return ["ENOENT", "EACCES", "ENOTDIR"].includes(error.code) ? "BLOCKED" : "FAIL";
}

function locate(name, path) {
  const selected = path?.includes("/") ? resolve(path) : Bun.which(path ?? name);
  if (!selected) {
    const error = new Error(`${name} unavailable`);
    error.code = "ENOENT";
    throw error;
  }
  return realpathSync(selected);
}

async function main(args) {
  const { values } = parseArgs({ args, options: {
    profile: { type: "string" }, platform: { type: "string" }, node: { type: "string" },
    python: { type: "string" }, runtimes: { type: "string" }, revision: { type: "string" },
  } });
  if (!["repo", "tools", "statechart", "watch-pr", "python"].includes(values.profile)) {
    throw new Error("Select --profile repo|tools|statechart|watch-pr|python");
  }
  const platform = `${process.platform}-${process.arch}`;
  if (values.platform && values.platform !== platform) throw new Error(`Observed platform is ${platform}`);
  const revision = values.revision ?? process.env.MIRAGE_MATRIX_REVISION ?? null;
  const attempt = process.env.MIRAGE_MATRIX_ATTEMPT ?? null;
  if (revision !== null && !/^[a-f0-9]{40}$/u.test(revision)) throw new Error("Expected an exact revision SHA");
  const inventory = readJson(join(ROOT, "scripts/test-suite-inventory.json"));
  auditInventory(ROOT, inventory);
  const expected = expectedSuites(inventory, platform, values.profile);
  const evidence = mkdtempSync(join(realpathSync(process.env.MIRAGE_MATRIX_EVIDENCE_ROOT ?? tmpdir()), "mirage-matrix-"));
  const sourceSha256 = sourceDigest(ROOT);
  const env = cleanRuntimeEnv();
  console.log(`Matrix ${values.profile}/${platform}: ${evidence}`);
  const nativeEngine = { repo: "node26", statechart: "node26", "watch-pr": "bun" }[values.profile];
  const engines = values.profile === "tools" ? expectedEngines : [nativeEngine ?? "python"];
  const trust = values.profile === "tools" && loadRuntimeTrust(values.runtimes, ROOT);
  let failed = false;
  const lanes = [];
  const toolRuns = [];
  for (const engine of engines) {
    const receipts = [];
    let runtime, prerequisite;
    try {
      if (values.profile === "tools") {
        runtime = inspectRuntime(trust[engine].executable, engine, { env, trust: trust[engine] });
      } else if (nativeEngine) {
        runtime = inspectRuntime(engine === "bun" ? process.execPath : locate("node", values.node), engine, { env });
      } else {
        const executable = locate("python3", values.python);
        const probe = await runProcess(executable, ["-I", "--version"], ROOT, env);
        if (probe.exitCode !== 0 || !/^Python 3\./u.test(probe.stdout)) throw new Error("Wrong Python runtime");
        runtime = { executable, version: probe.stdout.trim(), platform };
      }
    } catch (error) {
      prerequisite = error;
    }
    async function runSuite(suite, index) {
      const dir = join(evidence, `${engine}-${index + 1}`);
      mkdirSync(dir);
      const common = { suite, source: sourceDigestFor(suite), platform, engine, runId: dirname(dir).split("/").at(-1),
        revision, attempt, sourceSha256, runtime, started: new Date().toISOString() };
      let receipt;
      try {
        if (prerequisite) throw prerequisite;
        let result;
        if (values.profile === "tools") {
          const outcome = runToolSuite(ROOT, suite, trust[engine], dir, engine, inventory.cliCases?.[suite]);
          toolRuns.push({ engine, suite, cases: outcome.events });
          const xml = checkedFile(join(dir, "report.xml"));
          const cases = validateJUnit(xml, { runner: "tools", cwd: ROOT, source: suite, ...outcome });
          result = { exitCode: outcome.exitCode, cases: cases.length, reportSha256: sha256(xml) };
        } else {
          result = await nativeSuite({ suite, profile: values.profile, dir, env,
            node: runtime.executable, bun: runtime.executable, python: runtime.executable });
        }
        receipt = { ...common, ...result, status: "PASS" };
      } catch (error) {
        receipt = { ...common, status: prerequisite ? "BLOCKED" : statusFor(error), reason: error.message };
      }
      receipt.finished = new Date().toISOString();
      save(join(dir, "receipt.json"), receipt);
      receipts[index] = receipt;
      console.log(`${receipt.status} ${engine} ${suite}${receipt.reason ? `: ${receipt.reason}` : ""}`);
    }
    const workerCount = values.profile === "statechart" ? Math.min(2, availableParallelism()) : 1;
    const pending = expected.entries();
    await Promise.all(Array.from({ length: workerCount }, async () => {
      for (const [index, suite] of pending) {
        await runSuite(suite, index);
      }
    }));
    const observed = receipts.filter(Boolean);
    const issues = reconcileSuites(expected, observed);
    if (issues.length) failed = true;
    lanes.push({ engine, runtime, expected, receipts: observed, issues });
  }
  const parityIssues = trust ? reconcileToolParity(inventory.cliCases, toolRuns) : [];
  for (const issue of parityIssues) console.error(issue);
  if (parityIssues.length) failed = true;
  if (sourceDigest(ROOT) !== sourceSha256) {
    console.error("Input source changed during execution");
    failed = true;
  }
  save(join(evidence, "summary.json"), { profile: values.profile, platform, revision, attempt,
    sourceSha256, lanes, parityIssues, ok: !failed });
  return failed ? 1 : 0;
}

function sourceDigestFor(file) {
  return { file, sha256: sha256(readFileSync(join(ROOT, file))) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
