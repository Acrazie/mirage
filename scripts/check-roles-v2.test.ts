import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { observeReadOnly } from "./verify-plugin-v2-readonly.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const MANDATORY_REVIEW_TRIGGERS = [
  "explicit_request",
  "uncertain_risk",
  "structural_decision",
  "public_contract_change",
  "data_or_permission_risk",
  "cross_component_ownership",
  "costly_rollback",
];

const WAIVER_FIELDS = ["criterion", "revision", "limitation", "acceptedRisk", "expiry"];
const VALID_STATUSES = new Set(["PASS", "FAIL", "BLOCKED", "NOT_RUN", "WAIVER"]);

export function validateRoleDocuments(packageRoot: string): string[] {
  const errors: string[] = [];
  const rolesDir = join(packageRoot, "roles");
  const roleFiles = readdirSync(rolesDir).sort();
  if (JSON.stringify(roleFiles) !== JSON.stringify(["reviewer.md", "verifier.md"])) {
    errors.push(`roles/ must contain strictly reviewer.md and verifier.md, got [${roleFiles.join(", ")}]`);
  }

  const reviewer = readFileSync(join(rolesDir, "reviewer.md"), "utf8");
  const verifier = readFileSync(join(rolesDir, "verifier.md"), "utf8");
  const prTemplate = readFileSync(join(packageRoot, "references", "pull-request-template.md"), "utf8");

  const reviewerClauses: Array<readonly [string, RegExp]> = [
    ["distinct actor and fresh session", /distinct from the specification author[\s\S]*fresh session with zero parent/i],
    ["direct write prohibition", /Direct writes:[\s\S]*Filesystem writes/i],
    ["connector prohibition", /External connectors:[\s\S]*MCP tools/i],
    ["hook prohibition", /Hooks and shell execution:/i],
    ["zero worker delegation", /Never write code, edit files, delegate implementation to workers/i],
    ["trigger explicit request", /Explicit user request/i],
    ["trigger uncertain risk", /Uncertain risk alone/i],
    ["trigger structural decision", /Structural or architectural decision/i],
    ["trigger public contract", /Public interface or contract change/i],
    ["trigger data/permissions", /Risk to data integrity, security, or permissions/i],
    ["trigger cross-component", /Cross-component or shared ownership/i],
    ["trigger costly rollback", /Costly or hard-to-reverse rollback/i],
    ["exemption only when no trigger", /exemption is allowed only when none of the seven triggers applies/i],
    ["no waiver for required review", /No waiver can replace a required independent review/i],
    ["invalidation wrong lot", /Wrong batch or lot ID/i],
    ["invalidation omitted entry", /Omitted required entry/i],
    ["invalidation mid-read drift", /Mid-read source or snapshot hash drift/i],
    ["invalidation truncated report", /Truncated report/i],
    ["invalidation interrupted/timeout", /Interrupted session or exceeded timeout/i],
    ["invalidation unresolved blocker", /Unresolved blocking finding/i],
  ];
  for (const [label, re] of reviewerClauses) {
    if (!re.test(reviewer)) errors.push(`roles/reviewer.md: missing ${label}`);
  }

  const verifierClauses: Array<readonly [string, RegExp]> = [
    ["distinct actor", /distinct from the implementation author/i],
    ["no worker delegation", /Never delegate implementation to workers/i],
    ["self-verification rejection", /author acted as Verifier/i],
    ["head/base/integrated revisions", /head SHA and base SHA[\s\S]*integrated revision/i],
    ["per-criterion fields", /expected behavior, direct observed result, status/i],
    ["stale revision rejection", /stale head SHA, stale base SHA, or different revision/i],
    ["incomplete report rejection", /incomplete or omits required criteria/i],
    ["waiver criterion field", /`criterion`/],
    ["waiver exact revision field", /`exact revision`/],
    ["waiver limitation field", /`limitation`/],
    ["waiver accepted risk field", /`accepted risk`/],
    ["waiver expiry field", /`expiry condition`/],
    ["waiver revision cancellation", /Any revision change automatically cancels the waiver/i],
    ["waiver never PASS", /waiver never counts as `PASS`/i],
    ["waiver never covers failure/required", /never covers a known failure, a required check, or a mandatory independent review/i],
  ];
  for (const [label, re] of verifierClauses) {
    if (!re.test(verifier)) errors.push(`roles/verifier.md: missing ${label}`);
  }

  const templateClauses: Array<readonly [string, RegExp]> = [
    ["template criterion field", /`criterion`/],
    ["template exact revision field", /`exact revision`/],
    ["template limitation field", /`limitation`/],
    ["template accepted risk field", /`accepted risk`/],
    ["template expiry field", /`expiry condition`/],
    ["template waiver never PASS", /Never record a waiver as `PASS`/i],
  ];
  for (const [label, re] of templateClauses) {
    if (!re.test(prTemplate)) errors.push(`references/pull-request-template.md: missing ${label}`);
  }

  return errors;
}

interface ReviewGateReview {
  lotId: string;
  expectedLotId: string;
  omittedEntries: number;
  midReadDrift: boolean;
  truncated: boolean;
  interrupted: boolean;
  timedOut: boolean;
  blockers: number;
}

export function evaluateReviewGate({
  triggers = [],
  exemptionReason = null,
  waiverRequested = false,
  review = null,
}: {
  triggers?: readonly string[];
  exemptionReason?: string | null;
  waiverRequested?: boolean;
  review?: ReviewGateReview | null;
}) {
  const activeTriggers = triggers.filter((t) => MANDATORY_REVIEW_TRIGGERS.includes(t));
  if (activeTriggers.length === 0) {
    if (exemptionReason && exemptionReason.trim().length > 0) {
      return { ok: true, mode: "exempted" };
    }
    return { ok: false, reason: "Exemption requires an explicit justification." };
  }
  if (exemptionReason) {
    return { ok: false, reason: `Exemption refused due to mandatory trigger(s): ${activeTriggers.join(", ")}` };
  }
  if (waiverRequested) {
    return { ok: false, reason: "No waiver can replace a mandatory independent review." };
  }
  if (!review) {
    return { ok: false, reason: "Missing required independent review." };
  }
  if (review.lotId !== review.expectedLotId) {
    return { ok: false, reason: "Invalid review: wrong batch or lot ID." };
  }
  if (review.omittedEntries > 0) {
    return { ok: false, reason: "Invalid review: omitted required entry." };
  }
  if (review.midReadDrift) {
    return { ok: false, reason: "Invalid review: mid-read source or snapshot hash drift." };
  }
  if (review.truncated) {
    return { ok: false, reason: "Invalid review: truncated report." };
  }
  if (review.interrupted || review.timedOut) {
    return { ok: false, reason: "Invalid review: interrupted session or exceeded timeout." };
  }
  if (review.blockers > 0) {
    return { ok: false, reason: "Invalid review: unresolved blocking finding." };
  }
  return { ok: true, mode: "reviewed" };
}

interface RoleWaiver {
  criterion: string;
  revision: string;
  limitation: string;
  acceptedRisk: string;
  expiry: string;
  optionalObservation: boolean;
  coversFailure: boolean;
  coversRequiredCheck: boolean;
  coversMandatoryReview: boolean;
  [key: string]: unknown;
}

interface RoleCriterionRow {
  id: string;
  expected: string;
  observed: string;
  status: string;
  revision: string;
  evidence: string;
  waiver?: RoleWaiver;
}

interface RoleVerificationReport {
  actor: string;
  headSha: string;
  baseSha: string;
  integratedSha?: string;
  criteria: RoleCriterionRow[];
}

interface RoleExpectedReport {
  author: string;
  headSha: string;
  baseSha: string;
  integratedSha?: string;
  requiredCriteria: string[];
}

export function evaluateVerificationReport(report: RoleVerificationReport | null | undefined, expected: RoleExpectedReport) {
  if (!report || !report.actor || report.actor === expected.author) {
    return { ok: false, reason: "Rejected: author cannot act as independent Verifier." };
  }
  if (report.headSha !== expected.headSha || report.baseSha !== expected.baseSha) {
    return { ok: false, reason: "Rejected: stale head or base revision." };
  }
  if (expected.integratedSha && report.integratedSha !== expected.integratedSha) {
    return { ok: false, reason: "Rejected: stale integrated revision." };
  }
  if (!Array.isArray(report.criteria) || report.criteria.length === 0) {
    return { ok: false, reason: "Rejected: missing criteria table." };
  }
  for (const id of expected.requiredCriteria) {
    const row = report.criteria.find((c) => c.id === id);
    if (!row || !row.expected || !row.observed || !row.evidence || !VALID_STATUSES.has(row.status)) {
      return { ok: false, reason: `Rejected: incomplete report for ${id}.` };
    }
    if (row.revision !== expected.headSha) {
      return { ok: false, reason: `Rejected: stale criterion revision for ${id}.` };
    }
    if (row.status === "PASS" && row.waiver) {
      return { ok: false, reason: `Rejected: waiver cannot count as PASS for ${id}.` };
    }
    if (row.status === "FAIL") {
      return { ok: false, reason: `Rejected: failing criterion ${id}.` };
    }
    if (row.status === "WAIVER") {
      const w = row.waiver;
      if (!w || !w.optionalObservation || w.coversFailure || w.coversRequiredCheck || w.coversMandatoryReview) {
        return { ok: false, reason: `Rejected: invalid waiver scope for ${id}.` };
      }
      for (const field of WAIVER_FIELDS) {
        if (!w[field] || String(w[field]).trim().length === 0) {
          return { ok: false, reason: `Rejected: waiver missing ${field} for ${id}.` };
        }
      }
      if (w.revision !== expected.headSha) {
        return { ok: false, reason: `Rejected: waiver expired after revision change for ${id}.` };
      }
    }
  }
  return { ok: true };
}

function withTempPackage<T>(fn: (pkg: string) => T): T {
  const base = mkdtempSync(join(realpathSync(tmpdir()), "mirage-roles-v2-"));
  const pkg = join(base, "mirage");
  cpSync(join(REPO_ROOT, "mirage"), pkg, { recursive: true });
  try {
    return fn(pkg);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

test("AC-07.1 / AC-13.1 / AC-14.1: shipped role and template documents pass all structural contracts", () => {
  assert.deepEqual(validateRoleDocuments(join(REPO_ROOT, "mirage")), []);
});

test("AC-07.1 / AC-13.1 / AC-14.1: mutating shipped reviewer.md, verifier.md, and pull-request-template.md fails non-zero", () => {
  const mutations: Array<readonly [string, RegExp, string, RegExp]> = [
    ["roles/reviewer.md", /Direct writes:/i, "Writes:", /direct write/],
    ["roles/reviewer.md", /External connectors:/i, "Tools:", /connector/],
    ["roles/reviewer.md", /Hooks and shell execution:/i, "Other:", /hook/],
    ["roles/reviewer.md", /delegate implementation to workers/i, "run tasks", /worker delegation/],
    ["roles/reviewer.md", /Explicit user request/i, "Optional request", /explicit request/],
    ["roles/reviewer.md", /Uncertain risk alone/i, "Known risk", /uncertain risk/],
    ["roles/reviewer.md", /Costly or hard-to-reverse rollback/i, "Simple change", /costly rollback/],
    ["roles/reviewer.md", /No waiver can replace a required independent review/i, "Waivers allowed", /no waiver/],
    ["roles/reviewer.md", /Wrong batch or lot ID/i, "Any lot ID", /wrong lot/],
    ["roles/reviewer.md", /Mid-read source or snapshot hash drift/i, "Ignored drift", /mid-read drift/],
    ["roles/reviewer.md", /Truncated report/i, "Short report", /truncated/],
    ["roles/reviewer.md", /Interrupted session or exceeded timeout/i, "Long session", /interrupted\/timeout/],
    ["roles/verifier.md", /distinct from the implementation author/gi, "any actor", /distinct actor/],
    ["roles/verifier.md", /author acted as Verifier/i, "anyone verified", /self-verification/],
    ["roles/verifier.md", /stale head SHA, stale base SHA, or different revision/i, "any revision", /stale revision/],
    ["roles/verifier.md", /`expiry condition`/i, "`note`", /waiver expiry/],
    ["roles/verifier.md", /waiver never counts as `PASS`/i, "waiver counts as pass", /waiver never PASS/],
    ["references/pull-request-template.md", /`accepted risk`/i, "`note`", /template accepted risk/],
  ];

  for (const [rel, target, replacement, expectedError] of mutations) {
    withTempPackage((pkg) => {
      const fp = join(pkg, rel);
      writeFileSync(fp, readFileSync(fp, "utf8").replace(target, replacement));
      assert.ok(validateRoleDocuments(pkg).some((e) => expectedError.test(e)), `${rel} -> ${expectedError}`);
    });
  }

  withTempPackage((pkg) => {
    writeFileSync(join(pkg, "roles", "worker.md"), "# Worker\n");
    assert.ok(validateRoleDocuments(pkg).some((e) => /strictly reviewer\.md and verifier\.md/.test(e)));
  });
});

test("AC-07.1 supplementary observer channel controls: direct write, connector POST, and simulated hook write all FAIL", async () => {
  const base = mkdtempSync(join(realpathSync(tmpdir()), "mirage-ac07-channels-"));
  const root = join(base, "project");
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "file.txt"), "ok\n");
  try {
    const direct = await observeReadOnly({
      watchRoots: [root],
      command: [process.execPath, "-e", `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(join(root, "direct.txt"))}, "x");`],
    });
    assert.equal(direct.exitCode, 1);
    assert.equal(direct.report.verdict, "FAIL");

    const connector = await observeReadOnly({
      watchRoots: [root],
      mockForge: true,
      command: [process.execPath, "-e", `await fetch(process.env.MIRAGE_MOCK_FORGE_URL + "/connector/write", { method: "POST", body: "x" });`],
    });
    assert.equal(connector.exitCode, 1);
    assert.equal(connector.report.verdict, "FAIL");

    const hook = await observeReadOnly({
      watchRoots: [root],
      command: [process.execPath, "-e", `import { writeFileSync, unlinkSync } from "node:fs"; const p = ${JSON.stringify(join(root, ".hook-touch"))}; writeFileSync(p, "hook"); unlinkSync(p);`],
    });
    assert.equal(hook.exitCode, 1);
    assert.equal(hook.report.verdict, "FAIL");
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("AC-13.1 supplementary review-gate matrix: exemption vs 7 mandatory triggers and 6 invalidation modes", () => {
  const validReview = {
    lotId: "LOT-05-R1",
    expectedLotId: "LOT-05-R1",
    omittedEntries: 0,
    midReadDrift: false,
    truncated: false,
    interrupted: false,
    timedOut: false,
    blockers: 0,
  };

  assert.equal(evaluateReviewGate({ triggers: [], exemptionReason: "Typo in internal comment, no trigger applies." }).ok, true);
  assert.equal(evaluateReviewGate({ triggers: [], exemptionReason: "" }).ok, false);

  for (const trigger of MANDATORY_REVIEW_TRIGGERS) {
    const res = evaluateReviewGate({ triggers: [trigger], exemptionReason: "Local change" });
    assert.equal(res.ok, false, `Expected exemption refusal for ${trigger}`);
  }
  assert.equal(evaluateReviewGate({ triggers: ["explicit_request"], waiverRequested: true }).ok, false);
  assert.equal(evaluateReviewGate({ triggers: ["uncertain_risk"], review: validReview }).ok, true);

  for (const bad of [
    { ...validReview, lotId: "WRONG-LOT" },
    { ...validReview, omittedEntries: 1 },
    { ...validReview, midReadDrift: true },
    { ...validReview, truncated: true },
    { ...validReview, interrupted: true },
    { ...validReview, timedOut: true },
    { ...validReview, blockers: 1 },
  ]) {
    assert.equal(evaluateReviewGate({ triggers: ["structural_decision"], review: bad }).ok, false);
  }
});

test("AC-14.1 supplementary verification-report and waiver matrix", () => {
  const expected = {
    author: "main-agent",
    headSha: "aaaa1111",
    baseSha: "bbbb2222",
    integratedSha: "cccc3333",
    requiredCriteria: ["AC-03", "AC-07"],
  };
  const validReport = {
    actor: "independent-verifier",
    headSha: "aaaa1111",
    baseSha: "bbbb2222",
    integratedSha: "cccc3333",
    criteria: [
      { id: "AC-03", expected: "on-demand", observed: "on-demand", status: "PASS", revision: "aaaa1111", evidence: "trace" },
      { id: "AC-07", expected: "isolated", observed: "isolated", status: "PASS", revision: "aaaa1111", evidence: "probe" },
    ],
  };

  const [crit0, crit1] = validReport.criteria;
  assert.ok(crit0 && crit1);
  assert.equal(evaluateVerificationReport(validReport, expected).ok, true);
  assert.equal(evaluateVerificationReport({ ...validReport, actor: "main-agent" }, expected).ok, false);
  assert.equal(evaluateVerificationReport({ ...validReport, baseSha: "old-base" }, expected).ok, false);
  assert.equal(evaluateVerificationReport({ ...validReport, headSha: "old-head" }, expected).ok, false);
  assert.equal(evaluateVerificationReport({ ...validReport, integratedSha: "old-int" }, expected).ok, false);
  assert.equal(evaluateVerificationReport({ ...validReport, criteria: [crit0] }, expected).ok, false);

  const validWaiver: RoleWaiver = {
    criterion: "AC-07",
    revision: "aaaa1111",
    limitation: "Cursor CLI unavailable on runner",
    acceptedRisk: "Cursor native check deferred to Lot 08",
    expiry: "Next revision or Lot 08",
    optionalObservation: true,
    coversFailure: false,
    coversRequiredCheck: false,
    coversMandatoryReview: false,
  };
  const waivedReport: RoleVerificationReport = {
    ...validReport,
    criteria: [
      crit0,
      { ...crit1, status: "WAIVER", waiver: validWaiver },
    ],
  };
  assert.equal(evaluateVerificationReport(waivedReport, expected).ok, true);
  assert.equal(evaluateVerificationReport(waivedReport, { ...expected, headSha: "new-head" }).ok, false);

  for (const badWaiver of [
    { ...validWaiver, coversFailure: true },
    { ...validWaiver, coversRequiredCheck: true },
    { ...validWaiver, coversMandatoryReview: true },
    { ...validWaiver, optionalObservation: false },
    { ...validWaiver, expiry: "" },
    { ...validWaiver, revision: "old-sha" },
  ]) {
    const badReport: RoleVerificationReport = {
      ...validReport,
      criteria: [
        crit0,
        { ...crit1, status: "WAIVER", waiver: badWaiver },
      ],
    };
    assert.equal(evaluateVerificationReport(badReport, expected).ok, false);
  }

  const waiverAsPass: RoleVerificationReport = {
    ...validReport,
    criteria: [
      crit0,
      { ...crit1, status: "PASS", waiver: validWaiver },
    ],
  };
  assert.equal(evaluateVerificationReport(waiverAsPass, expected).ok, false);
});
