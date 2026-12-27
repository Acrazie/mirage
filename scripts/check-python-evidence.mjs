import { lstatSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { validateJUnit } from "./check-junit.mjs";
import { sha256 } from "./check-tool-runtime.mjs";
import { auditInventory, expectedSuites, reconcileSuites } from "./test-suite-inventory.mjs";

function requireEvidence(condition, message) {
  if (!condition) throw new Error(message);
}

function bytes(path) {
  const stat = lstatSync(path);
  requireEvidence(stat.isFile() && stat.nlink === 1 && stat.size <= 8_000_000, `Invalid Python evidence file: ${path}`);
  return readFileSync(path);
}

const readJson = path => JSON.parse(bytes(path).toString("utf8"));

function checkIdentity(identity, expected, label) {
  for (const key of ["run", "platform", "suite", "challenge"]) {
    requireEvidence(identity?.[key] === expected[key], `${label} producer execution-binding mismatch: ${key}`);
  }
}

export function pythonSlot(root, directory, source, plan, index) {
  const launch = readJson(join(directory, "launch.json"));
  const receipt = readJson(join(directory, "process.json"));
  const { identity, argv, runtime, started, sourceSha256 } = launch;
  const { exitCode, signal, timedOut, finished } = receipt;
  requireEvidence(/^[a-f0-9]{64}$/u.test(identity?.challenge) && identity.run === plan.run &&
    identity.platform === plan.platform && identity.suite === source, "Wrong Python launch identity");
  requireEvidence(runtime?.platform === plan.platform && /^3\.14\.\d+$/u.test(runtime.version) &&
    /^\/usr\/local\/bin\/python3\.14$/u.test(runtime.executable) && /^[a-f0-9]{64}$/u.test(runtime.sha256),
  "Wrong Python runtime identity");
  const expectedArgv = [runtime.executable, "-B", "scripts/check-python-tests.py", "--source", source,
    "--evidence-dir", `/evidence/${index}`];
  requireEvidence(isDeepStrictEqual(argv?.slice(0, -2), expectedArgv) &&
    argv.at(-2) === "--execution" && isDeepStrictEqual(JSON.parse(argv.at(-1)), identity),
  "Wrong Python argv");
  for (const [key, value] of Object.entries(launch)) {
    requireEvidence(isDeepStrictEqual(receipt[key], value), `Wrong Python process record: ${key}`);
  }
  requireEvidence(sourceSha256 === sha256(bytes(join(root, source))) &&
    Number.isInteger(started) && Number.isInteger(finished) && finished >= started,
  "Wrong Python source or time binding");
  requireEvidence(exitCode === 0 && signal === null && timedOut === false, "Python process outcome mismatch");
  const files = Object.fromEntries(["report.xml", "events.json", "stdout.log", "stderr.log"].map(name => {
    const raw = bytes(join(directory, name));
    requireEvidence(sha256(raw) === receipt.digests?.[name], `Python raw digest mismatch: ${name}`);
    return [name, raw.toString("utf8")];
  }));
  const events = JSON.parse(files["events.json"]);
  const xml = files["report.xml"];
  requireEvidence(!/<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(xml), "Unsafe Python report XML");
  const rootNode = Bun.XML.parse(xml, { compact: false });
  checkIdentity(JSON.parse(rootNode.attributes?.execution ?? "null"), identity, "XML");
  checkIdentity(events.execution, identity, "Native event");
  const cases = validateJUnit(xml, { runner: "python", cwd: root, source, exitCode, signal,
    completed: events.completed === true, events: events.cases });
  return { suite: source, status: "PASS", cases: cases.length, exitCode, reportSha256: receipt.digests["report.xml"] };
}

function main([phase, run, path]) {
  const root = process.cwd();
  const platform = `${process.platform}-${process.arch}`;
  requireEvidence(typeof run === "string" && run.length > 0, "Missing Python run ID");
  const inventory = readJson(join(root, "scripts/test-suite-inventory.json"));
  auditInventory(root, inventory);
  const suites = expectedSuites(inventory, platform, "python");
  const plan = { run, platform, suites };
  if (phase === "plan") {
    writeFileSync(path, JSON.stringify(plan), { flag: "wx" });
    return;
  }
  requireEvidence(phase === "check", "Select Python plan or check");
  const slots = readdirSync(path);
  requireEvidence(slots.every(name => suites.some((_, index) => name === String(index + 1))), "Unexpected Python slot");
  const receipts = suites.map((suite, index) => {
    try {
      return pythonSlot(root, join(path, String(index + 1)), suite, plan, index + 1);
    } catch (error) {
      return { suite, status: "FAIL", reason: error.message };
    }
  });
  const issues = reconcileSuites(suites, receipts);
  console.log(JSON.stringify({ ...plan, receipts, issues, ok: issues.length === 0 }));
  if (issues.length) process.exitCode = 1;
}

if (import.meta.main) main(process.argv.slice(2));
