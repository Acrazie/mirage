import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { retainEvidence } from "./ci-evidence-files.mjs";
import { assessEvidence } from "./check-verification-evidence.mjs";
import { assertCliResult, inspectRuntime, reconcileToolParity, sha256 } from "./check-tool-runtime.mjs";
import { auditInventory, expectedSuites, reconcileSuites } from "./test-suite-inventory.mjs";
import { bunOutcomes, nodeOutcomes } from "./test-runner-events.mjs";

const root = resolve(import.meta.dirname, "..");
const stock = JSON.parse(readFileSync(join(root, "scripts/test-suite-inventory.json"), "utf8"));

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "mirage-validator-fixture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("AC-32: omitting suites from both reports or both declarations remains visible", t => {
  auditInventory(root, stock);
  const dir = scratch(t);
  for (const files of Object.values(stock.sets)) {
    for (const path of files) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), "");
    }
  }
  const both = ["linux-arm64", "linux-x64"];
  for (const platform of both) {
    const expected = expectedSuites(stock, platform, "repo");
    const observed = expected.slice(1).map(suite => ({ suite, status: "PASS", cases: 1, exitCode: 0 }));
    assert.deepEqual(reconcileSuites(expected, observed), [`Missing suite: ${expected[0]}`]);
    assert.deepEqual(reconcileSuites(expected, [{ suite: expected[0], status: "PASS" }, ...observed]), []);
  }
  const halfway = structuredClone(stock);
  const [mandatory] = halfway.sets.repo.splice(0, 1);
  assert.throws(() => auditInventory(dir, halfway), /unregistered suites/);
  const demoted = structuredClone(stock);
  demoted.sets.optional = demoted.sets.repo.slice(1);
  for (const platform of both) demoted.platforms[platform].repo = "optional";
  assert.throws(() => auditInventory(dir, demoted), /linux-arm64\/repo: unregistered suites/);
  rmSync(join(dir, mandatory));
  assert.throws(() => auditInventory(dir, stock), /missing files/);
  writeFileSync(join(dir, mandatory), "");
  writeFileSync(join(dir, "scripts/unregistered.test.mjs"), "");
  assert.throws(() => auditInventory(dir, stock), /unregistered.test.mjs/);
});

test("AC-32: architecture-specific slots reject switched and duplicate receipts", () => {
  const inventory = { sets: { arm: ["scripts/arm.test.mjs"], x64: ["scripts/x64.test.mjs"] },
    platforms: { "linux-arm64": { repo: "arm" }, "linux-x64": { repo: "x64" } } };
  const arm = expectedSuites(inventory, "linux-arm64", "repo");
  const x64 = expectedSuites(inventory, "linux-x64", "repo").map(suite => ({ suite, status: "PASS" }));
  assert.deepEqual(reconcileSuites(arm, [...x64, ...x64]), [
    "Unexpected suite: scripts/x64.test.mjs", "Duplicate suite: scripts/x64.test.mjs",
    "Unexpected suite: scripts/x64.test.mjs", "Missing suite: scripts/arm.test.mjs",
  ]);
});

test("AC-32: reconcile genuine Node leaves, optional counters and every failure encoding", t => {
  const dir = scratch(t);
  const evaluate = `import { validateJUnit } from ${JSON.stringify(new URL("./check-junit.mjs", import.meta.url).href)};
    const { xml, options } = await Bun.stdin.json();
    try { validateJUnit(xml, options); } catch (error) { console.error(error.message); process.exitCode = 1; }`;
  const source = "file.test.mjs";
  const leaf = '<testcase file="file.test.mjs" name="works"/>';
  const base = { cwd: dir, source, runner: "node", completed: true, events: [{ name: "works", status: "pass" }], exitCode: 0 };
  const run = (xml, changes) => spawnSync("bun", ["-e", evaluate], {
    input: JSON.stringify({ xml, options: { ...base, ...changes } }), encoding: "utf8",
  });
  assert.equal(run(`<testsuites>${leaf}</testsuites>`).status, 0);
  assert.equal(run(`<testsuites><testsuite name="group">${leaf}</testsuite></testsuites>`,
    { events: [{ name: "group > works", status: "pass" }] }).status, 0);
  for (const [xml, options, expected] of [
    ["", {}, /empty/],
    ["<testsuites>", {}, /XML|close|end/i],
    ["<testsuites/>", {}, /No genuine/],
    [`<!DOCTYPE testsuites><testsuites>${leaf}</testsuites>`, {}, /unsafe/],
    [`<testsuites>${leaf}</testsuites>`, { completed: false }, /Incomplete/],
    [`<testsuites>${leaf}</testsuites>`, { events: [...base.events, { name: "omitted", status: "pass" }] }, /do not match/],
    [`<testsuites tests="2">${leaf}</testsuites>`, {}, /Conflicting/],
    [`<testsuites>${leaf}</testsuites>`, { exitCode: 5 }, /exit mismatch/],
    [`<testsuites>${leaf}</testsuites>`, { signal: "SIGTERM" }, /exit mismatch/],
    [`<testsuites>${leaf.replace(source, "wrong.test.mjs")}</testsuites>`, {}, /Wrong JUnit source/],
    ...[["<skipped/>", "skip"], ['<skipped type="todo"/>', "todo"], ['<skipped message="TODO"/>', "todo"],
      ["<failure/>", "fail"], ["<error/>", "error"]].map(([tag, status]) => [
      `<testsuites><testcase file="${source}" name="works">${tag}</testcase></testsuites>`,
      { events: [{ ...base.events[0], status }] }, new RegExp(`non-pass.*${status}`),
    ]),
  ]) {
    const result = run(xml, options);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, expected);
  }
});

test("AC-32: Node dummy passes and incomplete terminal streams cannot certify suites", () => {
  const source = "empty.test.mjs";
  const wrapper = { file: join(root, source), line: 1, column: 1, name: source, nesting: 0 };
  const summary = { type: "test:summary", success: true, counts: { passed: 1, skipped: 0, failed: 0, todo: 0, cancelled: 0 } };
  const events = ["enqueue", "start", "pass"].map(type => ({ ...wrapper, type: `test:${type}`, kind: "test" }));
  assert.throws(() => nodeOutcomes([...events, summary], root, source), /No genuine/);
  const plan = { type: "test:plan", count: 1 };
  const leaf = events.map(event => ({ ...event, line: 2, name: "leaf" }));
  assert.deepEqual(nodeOutcomes([...leaf, plan, summary], root, source), [{ name: "leaf", status: "pass" }]);
  assert.throws(() => nodeOutcomes([leaf[0], leaf[1], summary], root, source), /Incomplete Node/);
  const child = leaf.map(event => ({ ...event, nesting: 1 }));
  const parent = leaf.map(event => ({ ...event, name: "parent", kind: "suite" }));
  assert.throws(() => nodeOutcomes([parent[0], parent[1], ...child,
    { ...parent[2], todo: true }, plan, summary], root, source), /Node container non-pass/);
  const found = { method: "TestReporter.found", params: { id: 1, type: "test", name: "leaf", url: source } };
  const start = { method: "TestReporter.start", params: { id: 1 } };
  const end = { method: "TestReporter.end", params: { id: 1, status: "pass" } };
  assert.deepEqual(bunOutcomes([found, start, end], root, source, "Ran 1 test across 1 file."),
    [{ name: "leaf", status: "pass" }]);
  assert.throws(() => bunOutcomes([found, start], root, source, "Ran 1 test across 1 file."), /Incomplete Bun/);
  const skip = { method: "TestReporter.end", params: { id: 1, status: "skip" } };
  const todo = { method: "TestReporter.end", params: { id: 1, status: "todo" } };
  assert.deepEqual(bunOutcomes([found, skip], root, source, "Ran 1 test across 1 file."),
    [{ name: "leaf", status: "skip" }]);
  assert.deepEqual(bunOutcomes([found, todo], root, source, "Ran 1 test across 1 file."),
    [{ name: "leaf", status: "todo" }]);
  assert.throws(() => bunOutcomes([found, start, end], root, source, ""), /completion summary/);
});

test("AC-32: the pinned Bun inspector detects a focused run with zero exit", t => {
  const dir = scratch(t);
  const source = "focus.test.mjs";
  writeFileSync(join(dir, source), 'import {test} from "bun:test"; test.only("selected", () => {}); test("unselected", () => {});');
  const mod = new URL("./test-runner-events.mjs", import.meta.url).href;
  const program = `import { inspectBun, bunOutcomes } from ${JSON.stringify(mod)};
    const result = await inspectBun(process.execPath, ["--reporter=junit", "--reporter-outfile=./report.xml", "./focus.test.mjs"],
      { cwd: process.cwd(), env: process.env, timeout: 8000 });
    if (!result.completed || result.exitCode !== 0) throw new Error(result.stderr);
    try { bunOutcomes(result.records, process.cwd(), "focus.test.mjs", result.stderr); } catch (error) {
      console.log(error.message);
    }`;
  const result = spawnSync("bun", ["-e", program], { cwd: dir, encoding: "utf8", timeout: 12_000 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Incomplete Bun terminal capture/);
});

test("AC-31: reject aliases and conditional dispatchers against independent executable trust", t => {
  const dir = scratch(t);
  const alias = join(dir, "node");
  const node = process.execPath;
  const bun = spawnSync("bun", ["-e", "process.stdout.write(process.execPath)"], { encoding: "utf8" }).stdout;
  const trust = { sha256: sha256(readFileSync(node)), version: process.versions.node,
    platform: `${process.platform}-${process.arch}`, provenance: "observed fixture executable" };
  assert.equal(inspectRuntime(node, "node26", { trust }).node, process.versions.node);
  assert.throws(() => inspectRuntime(bun, "node26"), /wrong runtime identity/);
  assert.throws(() => inspectRuntime(node, "node24"), /wrong runtime identity/);
  assert.throws(() => inspectRuntime(join(dir, "missing"), "node26"), /ENOENT/);
  writeFileSync(alias, `#!/bin/sh\nif [ "$1" = -e ]; then exec "${node}" "$@"; fi\nexec "${bun}" "$@"\n`, { mode: 0o700 });
  assert.equal(spawnSync(alias, ["-e", "process.stdout.write(process.versions.node)"], { encoding: "utf8" }).stdout,
    process.versions.node);
  assert.throws(() => inspectRuntime(alias, "node26", { trust }), /digest mismatch/);
  const testCase = { exit: 1, expected: { ok: false }, error: /tampered/ };
  assert.doesNotThrow(() => assertCliResult({ status: 1, stderr: "" }, testCase, { ok: false, error: "tampered" }, []));
  assert.throws(() => assertCliResult({ status: 2, stderr: "" }, testCase, { ok: false, error: "tampered" }, []), /exit/);
  assert.throws(() => assertCliResult({ status: 1, stderr: "" }, testCase, { ok: true }, []), /Unexpected ok/);
  const request = ["api", "graphql", "-f", "query=query Fixture { viewer { login } }", "-f", "owner=example"];
  const requestCase = { ...testCase, calls: 1, requestSha256: sha256(JSON.stringify(request)) };
  assert.doesNotThrow(() => assertCliResult({ status: 1, stderr: "" }, requestCase, { ok: false, error: "tampered" }, [request]));
  const differentRequest = request.map(value => value === request[3] ? "query=query Other { viewer { login } }" : value);
  assert.throws(() => assertCliResult({ status: 1, stderr: "" }, requestCase, { ok: false, error: "tampered" },
    [differentRequest]), /Unexpected read-only GitHub request argv/);
});

test("AC-31: parity rejects a dropped case, absent engine and semantic drift", () => {
  const expected = { "spec-integrity.mjs": ["valid", "tampered"] };
  const make = engine => ({
    engine, suite: "spec-integrity.mjs",
    cases: [
      { name: "valid", status: "pass", exitCode: 0, report: { ok: true, elapsedSeconds: engine.length } },
      { name: "tampered", status: "pass", exitCode: 1, report: { ok: false, errors: ["tampered"] } },
    ],
  });
  const lanes = ["bun", "node24", "node26"].map(make);
  assert.deepEqual(reconcileToolParity(expected, lanes), []);
  assert.match(reconcileToolParity(expected, lanes.slice(0, 2)).join(" "), /node26.*incomplete/);
  lanes[2].cases[0].report.ok = false;
  assert.match(reconcileToolParity(expected, lanes).join(" "), /node26.*differ/);
  lanes[1].cases.pop();
  assert.match(reconcileToolParity(expected, lanes).join(" "), /node24.*incomplete/);
});

function waiverFixture(t, status = "PASS", required = true) {
  const evidenceRoot = scratch(t);
  const scope = { head: "a".repeat(40), base: "b".repeat(40), spec: "docs/spec.md", bodySha256: "c".repeat(64), manifestSha256: "d".repeat(64) };
  const id = { criterion: "AC-15", observation: "fixture" };
  const env = { environment: "Linux arm64", evidenceType: "test run" };
  const verifier = { actor: "independent", role: "Verifier", session: "test-session", scope };
  const hostCoverage = { Codex: "Unverified", "Claude Code": "Unverified", Cursor: "Unverified", Antigravity: "Unverified" };
  const proofText = JSON.stringify({ ...id, ...env, scope, actor: verifier.actor, outcome: "UNAVAILABLE",
    limitation: "runtime unavailable", kind: "attempt", argv: ["fixture"], exitCode: 127, diagnostic: "runtime unavailable" });
  writeFileSync(join(evidenceRoot, "result.txt"), proofText);
  const receipt = { ...id, ...env, status, scope, actor: verifier.actor,
    evidence: "result.txt", evidenceSha256: sha256(proofText), result: "test outcome",
    ...(status !== "PASS" && { limitation: "runtime unavailable" }) };
  const decision = { ...id, scope, decisionId: "decision", actorRole: "Human", actor: "maintainer",
    source: "decision.json", expires: "2026-12-25T02:00:00Z",
    limitation: "runtime unavailable", acceptedRisk: "optional observation deferred" };
  writeDecision(evidenceRoot, decision);
  return {
    now: "2026-12-25T01:59:59Z", evidenceRoot,
    expectations: { scope, author: "author", verifier: verifier.actor, observations: [{ ...id, ...env, required }] },
    report: { scope, actor: { ...verifier, name: verifier.actor }, environments: [env.environment], limits: "fixture",
      hostCoverage: structuredClone(hostCoverage),
      verdict: status === "PASS" ? "PASS" : "FAIL", observations: [structuredClone(receipt)],
      waivers: required ? [] : [structuredClone(decision)] },
    authority: { verifier, hostCoverage: structuredClone(hostCoverage), observations: [receipt], decisions: [decision] },
  };
}

function writeDecision(root, decision, grant = "waive-optional-observation") {
  const { responseSha256, ...fields } = decision;
  const decisionText = JSON.stringify({ ...fields, grant, originalResponse: "Synthetic decision",
    responseSource: "session:waiver-fixture:turn-1" });
  writeFileSync(join(root, decision.source), decisionText);
  decision.responseSha256 = sha256(decisionText);
}

test("AC-15: required gaps, contradictory receipts and actor or host omissions block proof", t => {
  assert.equal(assessEvidence(waiverFixture(t)).ok, true);
  for (const status of ["FAIL", "BLOCKED", "NOT_RUN"]) {
    const fixture = waiverFixture(t, status);
    assert.equal(assessEvidence(fixture).observations[0].status, status);
    assert.equal(assessEvidence(fixture).ok, false);
  }
  const contradictory = waiverFixture(t);
  contradictory.report.verdict = "FAIL";
  assert.equal(assessEvidence(contradictory).ok, false);
  assert.match(assessEvidence(contradictory).issues.join(" "), /Submitted verdict/);
  const fixture = waiverFixture(t);
  fixture.report.actor.name = "author";
  delete fixture.report.hostCoverage.Cursor;
  fixture.report.observations = [];
  const rejected = assessEvidence(fixture);
  assert.equal(rejected.observations[0].status, "NOT_RUN");
  assert.match(rejected.issues.join(" "), /assignment.*report fields/u);
  const coverage = waiverFixture(t);
  coverage.report.hostCoverage.Codex = "Verified";
  assert.match(assessEvidence(coverage).issues.join(" "), /contradictory host coverage/);
  coverage.authority.hostCoverage.Codex = "Verified";
  assert.match(assessEvidence(coverage).issues.join(" "), /No passing observation for verified host/);
  const changed = waiverFixture(t, "FAIL", false);
  changed.report.observations[0].status = "BLOCKED";
  assert.equal(assessEvidence(changed).observations[0].status, "BLOCKED");
  assert.match(assessEvidence(changed).observations[0].reason, /contradictory/);
});

test("AC-15: only genuinely unavailable optional observations can be waived", t => {
  for (const [required, status] of [[true, "BLOCKED"], [false, "FAIL"], [false, "NOT_RUN"]]) {
    const fixture = waiverFixture(t, status, required);
    fixture.report.waivers = [structuredClone(fixture.authority.decisions[0])];
    assert.match(assessEvidence(fixture).issues.join(" "), /ineligible/);
  }
  const mandatory = waiverFixture(t, "BLOCKED");
  mandatory.report.observations[0].required = false;
  assert.match(assessEvidence(mandatory).observations[0].reason, /contradictory/);
  const optional = waiverFixture(t, "BLOCKED", false);
  const eligible = assessEvidence(optional);
  assert.equal(eligible.observations[0].status, "WAIVER");
  assert.equal(eligible.ok, false);
  for (const now of ["2026-12-25T02:00:00Z", "2026-12-25T02:00:01Z"]) {
    assert.match(assessEvidence({ ...optional, now }).issues.join(" "), /Expired/);
  }
  for (const change of [
    ({ authority }) => { authority.decisions = []; },
    ({ authority }) => { authority.decisions[0].source = "nonexistent.txt"; },
    ({ authority }) => { authority.decisions[0].responseSha256 = "0".repeat(64); },
    ({ authority }) => { authority.decisions[0].scope = { ...authority.decisions[0].scope, base: "f".repeat(40) }; },
    ({ authority }) => { authority.decisions[0].limitation = "different limitation"; },
  ]) {
    const altered = structuredClone(optional);
    change(altered);
    assert.match(assessEvidence(altered).issues.join(" "), /authority or scope/);
  }
  const unsupported = waiverFixture(t, "BLOCKED", false);
  const arbitrary = "runtime unavailable";
  writeFileSync(join(unsupported.evidenceRoot, "result.txt"), arbitrary);
  unsupported.authority.observations[0].evidenceSha256 = unsupported.report.observations[0].evidenceSha256 = sha256(arbitrary);
  assert.match(assessEvidence(unsupported).issues.join(" "), /ineligible/);
  const denied = waiverFixture(t, "BLOCKED", false);
  writeDecision(denied.evidenceRoot, denied.authority.decisions[0], "denied");
  assert.match(assessEvidence(denied).issues.join(" "), /authority or scope/);
  const unevaluable = waiverFixture(t, "BLOCKED", false);
  for (const expiry of ["unknown", "2026-02-31T02:00:00Z"]) {
    unevaluable.authority.decisions[0].expires = unevaluable.report.waivers[0].expires = expiry;
    writeDecision(unevaluable.evidenceRoot, unevaluable.authority.decisions[0]);
    assert.match(assessEvidence({ ...unevaluable, now: "2026-02-01T00:00:00Z" }).issues.join(" "), /unevaluable/);
  }
});

test("AC-34: Python producer challenges are checked separately from digests and exit status", t => {
  const dir = scratch(t);
  const slot = join(dir, "slot");
  const source = "suite.py";
  mkdirSync(slot);
  writeFileSync(join(dir, source), "pass\n");
  const plan = { run: "fixed-current-attempt", platform: "linux-arm64" };
  const identity = { ...plan, suite: source, challenge: "a".repeat(64) };
  const executable = "/usr/local/bin/python3.14";
  const launch = { identity, argv: [executable, "-B", "scripts/check-python-tests.py", "--source", source,
    "--evidence-dir", "/evidence/1", "--execution", JSON.stringify(identity)], started: 100,
    runtime: { executable, version: "3.14.1", sha256: "f".repeat(64), platform: plan.platform },
    sourceSha256: sha256("pass\n") };
  writeFileSync(join(slot, "launch.json"), JSON.stringify(launch));
  const program = `import { pythonSlot } from ${JSON.stringify(new URL("./check-python-evidence.mjs", import.meta.url).href)};
    const { dir, slot, source, plan } = await Bun.stdin.json();
    try { console.log(JSON.stringify(pythonSlot(dir, slot, source, plan, 1))); }
    catch (error) { console.error(error.message); process.exitCode = 1; }`;
  function attempt({ xmlChallenge = identity.challenge, eventChallenge = identity.challenge, exitCode = 0, corrupt = false } = {}) {
    const xmlIdentity = JSON.stringify({ ...identity, challenge: xmlChallenge }).replaceAll('"', "&quot;");
    const xml = `<testsuite execution="${xmlIdentity}"><testcase name="passes" file="${source}"/></testsuite>`;
    const events = JSON.stringify({ execution: { ...identity, challenge: eventChallenge }, completed: true,
      cases: [{ name: "passes", status: "pass" }] });
    const files = { "report.xml": xml, "events.json": events, "stdout.log": "", "stderr.log": "" };
    const digests = Object.fromEntries(Object.entries(files).map(([name, value]) => [name, sha256(value)]));
    for (const [name, value] of Object.entries(files)) writeFileSync(join(slot, name), value);
    if (corrupt) writeFileSync(join(slot, "report.xml"), xml + "\n");
    writeFileSync(join(slot, "process.json"), JSON.stringify({ ...launch, finished: 200, signal: null,
      exitCode, timedOut: false, digests }));
    return spawnSync("bun", ["-e", program], { input: JSON.stringify({ dir, slot, source, plan }), encoding: "utf8" });
  }
  const clean = attempt();
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(JSON.parse(clean.stdout).cases, 1);
  for (const [changes, diagnostic] of [
    [{ xmlChallenge: "b".repeat(64) }, /XML producer execution-binding mismatch: challenge/u],
    [{ eventChallenge: "b".repeat(64) }, /Native event producer execution-binding mismatch: challenge/u],
    [{ corrupt: true }, /raw digest mismatch: report.xml/u],
    [{ exitCode: 2 }, /process outcome mismatch/u],
  ]) {
    const result = attempt(changes);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, diagnostic);
  }
});

test("AC-34: evidence upload only receives bounded regular proof paths", t => {
  const dir = scratch(t);
  const raw = join(dir, "raw");
  mkdirSync(join(raw, "python", "1"), { recursive: true });
  writeFileSync(join(dir, "unrelated"), "dummy bytes");
  writeFileSync(join(raw, "projection.json"), "{}");
  writeFileSync(join(raw, "python", "1", "unexpected.txt"), "not evidence");
  const clean = join(dir, "clean");
  retainEvidence(raw, clean);
  assert.equal(readFileSync(join(clean, "projection.json"), "utf8"), "{}");
  assert.throws(() => readFileSync(join(clean, "python", "1", "unexpected.txt")), /ENOENT/u);
  symlinkSync(join(dir, "unrelated"), join(raw, "python", "1", "report.xml"));
  assert.throws(() => retainEvidence(raw, join(dir, "rejected")), /Unsafe evidence file: python\/1\/report\.xml/u);
  assert.throws(() => readFileSync(join(dir, "rejected", "python", "1", "report.xml")), /ENOENT/u);
});
