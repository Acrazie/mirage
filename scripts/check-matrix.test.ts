import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { retainEvidence } from "./ci-evidence-files.ts";
import {
  assessEvidence,
  type EvidenceAuthority,
  type EvidenceExpectations,
  type EvidenceReport,
} from "./check-verification-evidence.ts";
import {
  assertCliResult,
  inspectRuntime,
  reconcileToolParity,
  sha256,
  type RuntimeTrust,
  type ToolParityLane,
} from "./check-tool-runtime.ts";
import { auditInventory, expectedSuites, reconcileSuites, type SuiteInventory } from "./test-suite-inventory.ts";
import { bunOutcomes, nodeOutcomes, type NodeTestEvent } from "./test-runner-events.ts";

const root = resolve(import.meta.dirname, "..");
const stock = JSON.parse(readFileSync(join(root, "scripts/test-suite-inventory.json"), "utf8")) as SuiteInventory;

function scratch(t: { after: (fn: () => void) => void }): string {
  const dir = mkdtempSync(join(tmpdir(), "mirage-validator-fixture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("AC-32: omitting suites from both reports or both declarations remains visible", (t) => {
  auditInventory(root, stock);
  const dir = scratch(t);
  for (const files of Object.values(stock.sets)) {
    for (const filePath of files) {
      mkdirSync(dirname(join(dir, filePath)), { recursive: true });
      writeFileSync(join(dir, filePath), "");
    }
  }
  const both = ["linux-arm64", "linux-x64"] as const;
  for (const platform of both) {
    const expected = expectedSuites(stock, platform, "repo");
    const first = expected[0] ?? "";
    const observed = expected.slice(1).map((suite) => ({ suite, status: "PASS", cases: 1, exitCode: 0 }));
    assert.deepEqual(reconcileSuites(expected, observed), [`Missing suite: ${first}`]);
    assert.deepEqual(reconcileSuites(expected, [{ suite: first, status: "PASS" }, ...observed]), []);
  }
  const halfway = structuredClone(stock);
  const [mandatory] = (halfway.sets.repo ?? []).splice(0, 1);
  assert.ok(mandatory);
  assert.throws(() => auditInventory(dir, halfway), /unregistered suites/);
  const demoted = structuredClone(stock);
  demoted.sets.optional = (demoted.sets.repo ?? []).slice(1);
  for (const platform of both) {
    const slot = demoted.platforms[platform];
    if (slot) slot.repo = "optional";
  }
  assert.throws(() => auditInventory(dir, demoted), /linux-arm64\/repo: unregistered suites/);
  rmSync(join(dir, mandatory));
  assert.throws(() => auditInventory(dir, stock), /missing files/);
  writeFileSync(join(dir, mandatory), "");
  writeFileSync(join(dir, "scripts/unregistered.test.ts"), "");
  assert.throws(() => auditInventory(dir, stock), /unregistered\.test\.ts/);
});

test("AC-32: architecture-specific slots reject switched and duplicate receipts", () => {
  const inventory: SuiteInventory = {
    sets: { arm: ["scripts/arm.test.ts"], x64: ["scripts/x64.test.ts"] },
    platforms: { "linux-arm64": { repo: "arm", tools: "arm" }, "linux-x64": { repo: "x64", tools: "x64" } },
  };
  const arm = expectedSuites(inventory, "linux-arm64", "repo");
  const x64 = expectedSuites(inventory, "linux-x64", "repo").map((suite) => ({ suite, status: "PASS" }));
  assert.deepEqual(reconcileSuites(arm, [...x64, ...x64]), [
    "Unexpected suite: scripts/x64.test.ts",
    "Duplicate suite: scripts/x64.test.ts",
    "Unexpected suite: scripts/x64.test.ts",
    "Missing suite: scripts/arm.test.ts",
  ]);
});

test("AC-32: reconcile genuine Node leaves, optional counters and every failure encoding", (t) => {
  const dir = scratch(t);
  const evaluate = `import { validateJUnit } from ${JSON.stringify(new URL("./check-junit.ts", import.meta.url).href)};
    const { xml, options } = await Bun.stdin.json();
    try { validateJUnit(xml, options); } catch (error) { console.error(error.message); process.exitCode = 1; }`;
  const source = "file.test.ts";
  const leaf = '<testcase file="file.test.ts" name="works"/>';
  const base = {
    cwd: dir,
    source,
    runner: "node",
    completed: true,
    events: [{ name: "works", status: "pass" }],
    exitCode: 0,
  };
  const run = (xml: string, changes: Record<string, unknown> = {}) =>
    spawnSync("bun", ["-e", evaluate], {
      input: JSON.stringify({ xml, options: { ...base, ...changes } }),
      encoding: "utf8",
    });
  assert.equal(run(`<testsuites>${leaf}</testsuites>`).status, 0);
  assert.equal(
    run(`<testsuites><testsuite name="group">${leaf}</testsuite></testsuites>`, {
      events: [{ name: "group > works", status: "pass" }],
    }).status,
    0,
  );
  const cases: Array<readonly [string, Record<string, unknown>, RegExp]> = [
    ["", {}, /empty/],
    ["<testsuites>", {}, /XML|close|end/i],
    ["<testsuites/>", {}, /No genuine/],
    [`<!DOCTYPE testsuites><testsuites>${leaf}</testsuites>`, {}, /unsafe/],
    [`<testsuites>${leaf}</testsuites>`, { completed: false }, /Incomplete/],
    [`<testsuites>${leaf}</testsuites>`, { events: [...base.events, { name: "omitted", status: "pass" }] }, /do not match/],
    [`<testsuites tests="2">${leaf}</testsuites>`, {}, /Conflicting/],
    [`<testsuites>${leaf}</testsuites>`, { exitCode: 5 }, /exit mismatch/],
    [`<testsuites>${leaf}</testsuites>`, { signal: "SIGTERM" }, /exit mismatch/],
    [`<testsuites>${leaf.replace(source, "wrong.test.ts")}</testsuites>`, {}, /Wrong JUnit source/],
    ...(
      [
        ["<skipped/>", "skip"],
        ['<skipped type="todo"/>', "todo"],
        ['<skipped message="TODO"/>', "todo"],
        ["<failure/>", "fail"],
        ["<error/>", "error"],
      ] as const
    ).map(([tag, status]): readonly [string, Record<string, unknown>, RegExp] => [
      `<testsuites><testcase file="${source}" name="works">${tag}</testcase></testsuites>`,
      { events: [{ name: "works", status }] },
      new RegExp(`non-pass.*${status}`),
    ]),
  ];
  for (const [xml, options, expected] of cases) {
    const result = run(xml, options);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, expected);
  }
});

test("AC-32: Node dummy passes and incomplete terminal streams cannot certify suites", () => {
  const source = "empty.test.ts";
  const wrapper = { file: join(root, source), line: 1, column: 1, name: source, nesting: 0 };
  const summary: NodeTestEvent = {
    type: "test:summary",
    success: true,
    counts: { passed: 1, skipped: 0, failed: 0, todo: 0, cancelled: 0 },
  };
  const events: NodeTestEvent[] = (["enqueue", "start", "pass"] as const).map((type) => ({
    ...wrapper,
    type: `test:${type}`,
    kind: "test",
  }));
  assert.throws(() => nodeOutcomes([...events, summary], root, source), /No genuine/);
  const plan: NodeTestEvent = { type: "test:plan", count: 1 };
  const leaf: NodeTestEvent[] = events.map((event) => ({ ...event, line: 2, name: "leaf" }));
  assert.deepEqual(nodeOutcomes([...leaf, plan, summary], root, source), [{ name: "leaf", status: "pass" }]);
  const [l0, l1] = leaf;
  assert.ok(l0 && l1);
  assert.throws(() => nodeOutcomes([l0, l1, summary], root, source), /Incomplete Node/);
  const child: NodeTestEvent[] = leaf.map((event) => ({ ...event, nesting: 1 }));
  const parent: NodeTestEvent[] = leaf.map((event) => ({ ...event, name: "parent", kind: "suite" }));
  const [p0, p1, p2] = parent;
  assert.ok(p0 && p1 && p2);
  assert.throws(
    () => nodeOutcomes([p0, p1, ...child, { ...p2, todo: true }, plan, summary], root, source),
    /Node container non-pass/,
  );
  const found = { method: "TestReporter.found", params: { id: 1, type: "test", name: "leaf", url: source } };
  const start = { method: "TestReporter.start", params: { id: 1 } };
  const end = { method: "TestReporter.end", params: { id: 1, status: "pass" } };
  assert.deepEqual(bunOutcomes([found, start, end], root, source, "Ran 1 test across 1 file."), [
    { name: "leaf", status: "pass" },
  ]);
  assert.throws(() => bunOutcomes([found, start], root, source, "Ran 1 test across 1 file."), /Incomplete Bun/);
  const skip = { method: "TestReporter.end", params: { id: 1, status: "skip" } };
  const todo = { method: "TestReporter.end", params: { id: 1, status: "todo" } };
  assert.deepEqual(bunOutcomes([found, skip], root, source, "Ran 1 test across 1 file."), [
    { name: "leaf", status: "skip" },
  ]);
  assert.deepEqual(bunOutcomes([found, todo], root, source, "Ran 1 test across 1 file."), [
    { name: "leaf", status: "todo" },
  ]);
  assert.throws(() => bunOutcomes([found, start, end], root, source, ""), /completion summary/);
});

test("AC-32: the pinned Bun inspector detects a focused run with zero exit", (t) => {
  const dir = scratch(t);
  const source = "focus.test.ts";
  writeFileSync(join(dir, source), 'import {test} from "bun:test"; test.only("selected", () => {}); test("unselected", () => {});');
  const mod = new URL("./test-runner-events.ts", import.meta.url).href;
  const program = `import { inspectBun, bunOutcomes } from ${JSON.stringify(mod)};
    const result = await inspectBun(process.execPath, ["--reporter=junit", "--reporter-outfile=./report.xml", "./focus.test.ts"],
      { cwd: process.cwd(), env: process.env, timeout: 8000 });
    if (!result.completed || result.exitCode !== 0) throw new Error(result.stderr);
    try { bunOutcomes(result.records, process.cwd(), "focus.test.ts", result.stderr); } catch (error) {
      console.log(error.message);
    }`;
  const result = spawnSync("bun", ["-e", program], { cwd: dir, encoding: "utf8", timeout: 12_000 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Incomplete Bun terminal capture/);
});

test("AC-31: reject aliases and conditional dispatchers against independent executable trust", (t) => {
  const dir = scratch(t);
  const alias = join(dir, "node");
  const node = process.execPath;
  const bun = spawnSync("bun", ["-e", "process.stdout.write(process.execPath)"], { encoding: "utf8" }).stdout;
  const trust: RuntimeTrust = {
    executable: node,
    sha256: sha256(readFileSync(node)),
    version: process.versions.node,
    platform: `${process.platform}-${process.arch}`,
    provenance: "observed fixture executable",
  };
  assert.equal(inspectRuntime(node, "node26", { trust }).node, process.versions.node);
  assert.throws(() => inspectRuntime(bun, "node26"), /wrong runtime identity/);
  assert.throws(() => inspectRuntime(node, "node24"), /wrong runtime identity/);
  assert.throws(() => inspectRuntime(join(dir, "missing"), "node26"), /ENOENT/);
  writeFileSync(alias, `#!/bin/sh\nif [ "$1" = -e ]; then exec "${node}" "$@"; fi\nexec "${bun}" "$@"\n`, { mode: 0o700 });
  assert.equal(
    spawnSync(alias, ["-e", "process.stdout.write(process.versions.node)"], { encoding: "utf8" }).stdout,
    process.versions.node,
  );
  assert.throws(() => inspectRuntime(alias, "node26", { trust }), /digest mismatch/);
  const testCase = { name: "fixture", exit: 1, expected: { ok: false }, error: /tampered/ };
  const okProc = { status: 1, stderr: "" };
  const badProc = { status: 2, stderr: "" };
  assert.doesNotThrow(() => assertCliResult(okProc, testCase, { ok: false, error: "tampered" }, []));
  assert.throws(() => assertCliResult(badProc, testCase, { ok: false, error: "tampered" }, []), /exit/);
  assert.throws(() => assertCliResult(okProc, testCase, { ok: true }, []), /Unexpected ok/);
  const request = ["api", "graphql", "-f", "query=query Fixture { viewer { login } }", "-f", "owner=example"];
  const requestCase = { ...testCase, calls: 1, requestSha256: sha256(JSON.stringify(request)) };
  assert.doesNotThrow(() => assertCliResult(okProc, requestCase, { ok: false, error: "tampered" }, [request]));
  const differentRequest = request.map((value) =>
    value === request[3] ? "query=query Other { viewer { login } }" : value,
  );
  assert.throws(
    () => assertCliResult(okProc, requestCase, { ok: false, error: "tampered" }, [differentRequest]),
    /Unexpected read-only GitHub request argv/,
  );
});

test("AC-31: parity rejects a dropped case, absent engine and semantic drift", () => {
  const expected = { "spec-integrity.mts": ["valid", "tampered"] };
  const make = (engine: string): ToolParityLane => ({
    engine,
    suite: "spec-integrity.mts",
    cases: [
      { name: "valid", status: "pass", exitCode: 0, report: { ok: true, elapsedSeconds: engine.length } },
      { name: "tampered", status: "pass", exitCode: 1, report: { ok: false, errors: ["tampered"] } },
    ],
  });
  const lanes = ["bun", "node24", "node26"].map(make);
  assert.deepEqual(reconcileToolParity(expected, lanes), []);
  assert.match(reconcileToolParity(expected, lanes.slice(0, 2)).join(" "), /node26.*incomplete/);
  const node26Lane = lanes[2];
  const node24Lane = lanes[1];
  assert.ok(node26Lane && node26Lane.cases[0] && node24Lane);
  node26Lane.cases[0].report = { ...node26Lane.cases[0].report, ok: false };
  assert.match(reconcileToolParity(expected, lanes).join(" "), /node26.*differ/);
  node24Lane.cases.pop();
  assert.match(reconcileToolParity(expected, lanes).join(" "), /node24.*incomplete/);

  const volatileExpected = { "mirage-config.mts": ["stat-identity"], "spec-integrity.mts": ["freeze-batch"] };
  const volatileLanes: ToolParityLane[] = ["bun", "node24", "node26"].flatMap((engine, idx) => [
    {
      engine,
      suite: "mirage-config.mts",
      cases: [{ name: "stat-identity", status: "pass", exitCode: 0, report: { ok: true, dev: idx + 1, ino: 100 + idx, sha256: "a".repeat(64) } }],
    },
    {
      engine,
      suite: "spec-integrity.mts",
      cases: [{ name: "freeze-batch", status: "pass", exitCode: 0, report: { ok: true, batchDir: `/tmp/b-${engine}`, bodySha256: "b".repeat(64), manifestSha256: "c".repeat(64) } }],
    },
  ]);
  assert.deepEqual(reconcileToolParity(volatileExpected, volatileLanes), []);
  const lastLane = volatileLanes[volatileLanes.length - 1];
  assert.ok(lastLane?.cases[0]);
  lastLane.cases[0].report = { ...lastLane.cases[0].report, manifestSha256: "d".repeat(64) };
  assert.match(reconcileToolParity(volatileExpected, volatileLanes).join(" "), /node26.*differ/);
});

interface WaiverFixture {
  now: string;
  evidenceRoot: string;
  expectations: EvidenceExpectations;
  report: EvidenceReport;
  authority: EvidenceAuthority;
}

function writeDecision(
  rootDir: string,
  decision: NonNullable<EvidenceAuthority["decisions"]>[number],
  grant = "waive-optional-observation",
): void {
  const { responseSha256: _ignored, ...fields } = decision;
  const decisionText = JSON.stringify({
    ...fields,
    grant,
    originalResponse: "Synthetic decision",
    responseSource: "session:waiver-fixture:turn-1",
  });
  writeFileSync(join(rootDir, decision.source), decisionText);
  decision.responseSha256 = sha256(decisionText);
}

function waiverFixture(
  t: { after: (fn: () => void) => void },
  status: "PASS" | "FAIL" | "BLOCKED" | "NOT_RUN" = "PASS",
  required = true,
): WaiverFixture {
  const evidenceRoot = scratch(t);
  const scope = {
    head: "a".repeat(40),
    base: "b".repeat(40),
    spec: "docs/spec.md",
    bodySha256: "c".repeat(64),
    manifestSha256: "d".repeat(64),
  };
  const id = { criterion: "AC-15", observation: "fixture" };
  const env = { environment: "Linux arm64", evidenceType: "test run" };
  const verifier = { actor: "independent", role: "Verifier", session: "test-session", scope };
  const hostCoverage: Record<string, "Verified" | "Unverified"> = {
    Codex: "Unverified",
    "Claude Code": "Unverified",
    Cursor: "Unverified",
    Antigravity: "Unverified",
  };
  const proofText = JSON.stringify({
    ...id,
    ...env,
    scope,
    actor: verifier.actor,
    outcome: "UNAVAILABLE",
    limitation: "runtime unavailable",
    kind: "attempt",
    argv: ["fixture"],
    exitCode: 127,
    diagnostic: "runtime unavailable",
  });
  writeFileSync(join(evidenceRoot, "result.txt"), proofText);
  const receipt = {
    ...id,
    ...env,
    status,
    scope,
    actor: verifier.actor,
    evidence: "result.txt",
    evidenceSha256: sha256(proofText),
    result: "test outcome",
    ...(status !== "PASS" ? { limitation: "runtime unavailable" } : {}),
  };
  const decision = {
    ...id,
    scope,
    decisionId: "decision",
    actorRole: "Human",
    actor: "maintainer",
    source: "decision.json",
    responseSha256: "",
    expires: "2026-12-25T02:00:00Z",
    limitation: "runtime unavailable",
    acceptedRisk: "optional observation deferred",
  };
  writeDecision(evidenceRoot, decision);
  return {
    now: "2026-12-25T01:59:59Z",
    evidenceRoot,
    expectations: { scope, author: "author", verifier: verifier.actor, observations: [{ ...id, ...env, required }] },
    report: {
      scope,
      actor: { ...verifier, name: verifier.actor },
      environments: [env.environment],
      limits: "fixture",
      hostCoverage: structuredClone(hostCoverage),
      verdict: status === "PASS" ? "PASS" : "FAIL",
      observations: [structuredClone(receipt)],
      waivers: required ? [] : [structuredClone(decision)],
    },
    authority: { verifier, hostCoverage: structuredClone(hostCoverage), observations: [receipt], decisions: [decision] },
  };
}

test("AC-15: required gaps, contradictory receipts and actor or host omissions block proof", (t) => {
  assert.equal(assessEvidence(waiverFixture(t)).ok, true);
  for (const status of ["FAIL", "BLOCKED", "NOT_RUN"] as const) {
    const fixture = waiverFixture(t, status);
    assert.equal(assessEvidence(fixture).observations[0]?.status, status);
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
  assert.equal(rejected.observations[0]?.status, "NOT_RUN");
  assert.match(rejected.issues.join(" "), /assignment.*report fields/u);
  const coverage = waiverFixture(t);
  coverage.report.hostCoverage.Codex = "Verified";
  assert.match(assessEvidence(coverage).issues.join(" "), /contradictory host coverage/);
  coverage.authority.hostCoverage.Codex = "Verified";
  assert.match(assessEvidence(coverage).issues.join(" "), /No passing observation for verified host/);
  const changed = waiverFixture(t, "FAIL", false);
  const firstObs = changed.report.observations[0];
  assert.ok(firstObs);
  firstObs.status = "BLOCKED";
  assert.equal(assessEvidence(changed).observations[0]?.status, "BLOCKED");
  assert.match(assessEvidence(changed).observations[0]?.reason ?? "", /contradictory/);
});

test("AC-15: only genuinely unavailable optional observations can be waived", (t) => {
  for (const [required, status] of [
    [true, "BLOCKED"],
    [false, "FAIL"],
    [false, "NOT_RUN"],
  ] as const) {
    const fixture = waiverFixture(t, status, required);
    const firstDec = fixture.authority.decisions?.[0];
    assert.ok(firstDec);
    fixture.report.waivers = [structuredClone(firstDec)];
    assert.match(assessEvidence(fixture).issues.join(" "), /ineligible/);
  }
  const mandatory = waiverFixture(t, "BLOCKED");
  const mandObs = mandatory.report.observations[0];
  assert.ok(mandObs);
  mandObs.required = false;
  assert.match(assessEvidence(mandatory).observations[0]?.reason ?? "", /contradictory/);
  const optional = waiverFixture(t, "BLOCKED", false);
  const eligible = assessEvidence(optional);
  assert.equal(eligible.observations[0]?.status, "WAIVER");
  assert.equal(eligible.ok, false);
  for (const now of ["2026-12-25T02:00:00Z", "2026-12-25T02:00:01Z"]) {
    assert.match(assessEvidence({ ...optional, now }).issues.join(" "), /Expired/);
  }
  const mutations: Array<(f: WaiverFixture) => void> = [
    ({ authority }) => {
      authority.decisions = [];
    },
    ({ authority }) => {
      if (authority.decisions?.[0]) authority.decisions[0].source = "nonexistent.txt";
    },
    ({ authority }) => {
      if (authority.decisions?.[0]) authority.decisions[0].responseSha256 = "0".repeat(64);
    },
    ({ authority }) => {
      if (authority.decisions?.[0]) authority.decisions[0].scope = { ...authority.decisions[0].scope, base: "f".repeat(40) };
    },
    ({ authority }) => {
      if (authority.decisions?.[0]) authority.decisions[0].limitation = "different limitation";
    },
  ];
  for (const change of mutations) {
    const altered = structuredClone(optional);
    change(altered);
    assert.match(assessEvidence(altered).issues.join(" "), /authority or scope/);
  }
  const unsupported = waiverFixture(t, "BLOCKED", false);
  const arbitrary = "runtime unavailable";
  writeFileSync(join(unsupported.evidenceRoot, "result.txt"), arbitrary);
  const uAuth = unsupported.authority.observations[0];
  const uRep = unsupported.report.observations[0];
  assert.ok(uAuth && uRep);
  uAuth.evidenceSha256 = uRep.evidenceSha256 = sha256(arbitrary);
  assert.match(assessEvidence(unsupported).issues.join(" "), /ineligible/);
  const denied = waiverFixture(t, "BLOCKED", false);
  const deniedDec = denied.authority.decisions?.[0];
  assert.ok(deniedDec);
  writeDecision(denied.evidenceRoot, deniedDec, "denied");
  assert.match(assessEvidence(denied).issues.join(" "), /authority or scope/);
  const unevaluable = waiverFixture(t, "BLOCKED", false);
  for (const expiry of ["unknown", "2026-02-31T02:00:00Z"]) {
    const uDec = unevaluable.authority.decisions?.[0];
    const uWaiver = unevaluable.report.waivers?.[0];
    assert.ok(uDec && uWaiver);
    uDec.expires = uWaiver.expires = expiry;
    writeDecision(unevaluable.evidenceRoot, uDec);
    assert.match(assessEvidence({ ...unevaluable, now: "2026-02-01T00:00:00Z" }).issues.join(" "), /unevaluable/);
  }
});

test("AC-34: evidence upload only receives bounded regular proof paths", (t) => {
  const dir = scratch(t);
  const raw = join(dir, "raw");
  mkdirSync(join(raw, "repo", "mirage-matrix-1", "node26-1"), { recursive: true });
  writeFileSync(join(dir, "unrelated"), "dummy bytes");
  writeFileSync(join(raw, "projection.json"), "{}");
  writeFileSync(join(raw, "repo", "mirage-matrix-1", "node26-1", "unexpected.txt"), "not evidence");
  mkdirSync(join(raw, "python", "1"), { recursive: true });
  writeFileSync(join(raw, "python", "1", "report.xml"), "<testsuite/>");
  const clean = join(dir, "clean");
  retainEvidence(raw, clean);
  assert.equal(readFileSync(join(clean, "projection.json"), "utf8"), "{}");
  assert.throws(() => readFileSync(join(clean, "repo", "mirage-matrix-1", "node26-1", "unexpected.txt")), /ENOENT/u);
  assert.throws(() => readFileSync(join(clean, "python", "1", "report.xml")), /ENOENT/u);
  symlinkSync(join(dir, "unrelated"), join(raw, "repo", "mirage-matrix-1", "node26-1", "report.xml"));
  assert.throws(
    () => retainEvidence(raw, join(dir, "rejected")),
    /Unsafe evidence file: repo\/mirage-matrix-1\/node26-1\/report\.xml/u,
  );
  assert.throws(() => readFileSync(join(dir, "rejected", "repo", "mirage-matrix-1", "node26-1", "report.xml")), /ENOENT/u);
});
