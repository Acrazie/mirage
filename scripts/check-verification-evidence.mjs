import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const hosts = ["Codex", "Claude Code", "Cursor", "Antigravity"];
const outcomes = ["PASS", "FAIL", "BLOCKED", "NOT_RUN"];
const sha = (value, length = 40) => typeof value === "string" && value.length === length && /^[a-f0-9]+$/u.test(value);
const text = value => typeof value === "string" && value.trim().length > 0;
const key = row => JSON.stringify([row.criterion, row.observation]);
function time(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(value)) return NaN;
  const parsed = Date.parse(value);
  const normalized = value.includes(".") ? value : value.replace(/Z$/u, ".000Z");
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === normalized ? parsed : NaN;
}

function index(rows, name) {
  if (!Array.isArray(rows)) throw new Error(`Missing ${name}`);
  const result = new Map();
  for (const row of rows) {
    if (!(row && text(row.criterion) && text(row.observation)) || result.has(key(row))) {
      throw new Error(`Malformed or duplicate ${name} row`);
    }
    result.set(key(row), row);
  }
  return result;
}

function assertScope(scope) {
  if (!(scope && sha(scope.head) && sha(scope.base) && text(scope.spec) &&
    sha(scope.bodySha256, 64) && sha(scope.manifestSha256, 64))) throw new Error("Missing exact verification scope");
}

function sameScope(left, right) {
  return left && ["head", "base", "spec", "bodySha256", "manifestSha256"].every(field => left[field] === right[field]);
}

function artifactText(root, path, digest) {
  if (!root || !text(path) || isAbsolute(path) || path.includes("\\") ||
      path.split("/").some(part => part === ".." || part === "." || part === "") || !sha(digest, 64)) return null;
  try {
    const file = resolve(realpathSync(root), path);
    if (realpathSync(file) !== file) return null;
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size === 0 || stat.size > 1_000_000) return null;
    const bytes = readFileSync(file);
    return createHash("sha256").update(bytes).digest("hex") === digest ? new TextDecoder("utf-8", { fatal: true }).decode(bytes) : null;
  } catch {
    return null;
  }
}

function artifactRecord(root, path, digest) {
  const value = artifactText(root, path, digest);
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function unavailable(receipt, evidenceRoot) {
  const proof = artifactRecord(evidenceRoot, receipt.evidence, receipt.evidenceSha256);
  if (!proof || !sameScope(proof.scope, receipt.scope) || proof.criterion !== receipt.criterion ||
      proof.observation !== receipt.observation || proof.environment !== receipt.environment ||
      proof.limitation !== receipt.limitation || proof.actor !== receipt.actor ||
      !text(proof.diagnostic) || proof.outcome !== "UNAVAILABLE") return false;
  if (proof.kind === "prerequisite") return text(proof.prerequisite);
  return proof.kind === "attempt" && Number.isInteger(proof.exitCode) && proof.exitCode !== 0 &&
    Array.isArray(proof.argv) && proof.argv.length > 0 && proof.argv.every(text);
}

function waiverReason(waiver, decision, observation, scope, now, evidenceRoot) {
  const proof = decision && artifactRecord(evidenceRoot, decision.source, decision.responseSha256);
  if (!waiver || !decision || !proof || proof.grant !== "waive-optional-observation" ||
      !text(proof.originalResponse) || !text(proof.responseSource) || proof.actorRole !== "Human" ||
      !text(proof.actor) || !sameScope(proof.scope, scope) || !sameScope(decision.scope, scope) ||
      !sameScope(waiver.scope, scope) || proof.criterion !== observation.criterion ||
      proof.observation !== observation.observation ||
      !["decisionId", "actor", "actorRole", "limitation", "acceptedRisk", "expires"].every(field => proof[field] === decision[field]) ||
      !["decisionId", "limitation", "acceptedRisk", "expires"].every(field => proof[field] === waiver[field]) ||
      !text(proof.decisionId) || !text(proof.limitation) || !text(proof.acceptedRisk) ||
      proof.limitation !== observation.limitation) return "Unverified waiver authority or scope";
  if (!(time(proof.expires) > now)) return "Expired or unevaluable waiver";
  return null;
}

export function assessEvidence({ expectations, report, authority, now, evidenceRoot }) {
  const scope = expectations.scope;
  assertScope(scope);
  const evaluationTime = time(now);
  if (!Number.isFinite(evaluationTime)) throw new Error("Invalid evaluation time");
  const expected = index(expectations.observations, "expected observations");
  const observations = index(report.observations, "submitted observations");
  const receipts = index(authority.observations, "observed receipts");
  const waivers = index(report.waivers ?? [], "submitted waivers");
  const decisions = index(authority.decisions ?? [], "recorded decisions");
  const issues = [];
  if (!expected.size) throw new Error("Expected observations cannot be empty");
  if (!(text(expectations.author) && text(expectations.verifier) && expectations.author !== expectations.verifier &&
    authority.verifier?.actor === expectations.verifier && authority.verifier?.role === "Verifier" &&
    text(authority.verifier?.session) && report.actor?.name === expectations.verifier &&
    report.actor.role === "Verifier" && report.actor.session === authority.verifier.session &&
    sameScope(authority.verifier.scope, scope))) issues.push("Unverified independent Verifier assignment");
  if (!sameScope(report.scope, scope)) issues.push("Stale or mismatched report scope");
  if (!Array.isArray(report.environments) || report.environments.length === 0 || !report.environments.every(text) ||
      !text(report.limits) || !["PASS", "FAIL"].includes(report.verdict) ||
      !hosts.every(host => ["Verified", "Unverified"].includes(report.hostCoverage?.[host])) ||
      Object.keys(report.hostCoverage ?? {}).length !== hosts.length) issues.push("Incomplete Verifier report fields");
  if (Object.keys(authority.hostCoverage ?? {}).length !== hosts.length ||
    !hosts.every(host => ["Verified", "Unverified"].includes(authority.hostCoverage?.[host]) &&
      report.hostCoverage?.[host] === authority.hostCoverage[host])) issues.push("Unverified or contradictory host coverage");
  for (const [id, row] of [...observations, ...waivers]) {
    if (!expected.has(id)) issues.push(`Unexpected observation ${row.criterion}/${row.observation}`);
  }

  const results = [];
  for (const [id, requirement] of expected) {
    if (typeof requirement.required !== "boolean" || !text(requirement.environment) || !text(requirement.evidenceType)) {
      throw new Error("Invalid independently supplied expectations");
    }
    const row = observations.get(id);
    const receipt = receipts.get(id);
    const waiver = waivers.get(id);
    let status = "NOT_RUN", reason = "Missing observation";
    if (row && (!receipt || !outcomes.includes(row.status) || receipt.status !== row.status ||
        !sameScope(receipt.scope, scope) || receipt.actor !== expectations.verifier ||
        receipt.environment !== requirement.environment || row.environment !== receipt.environment ||
        row.evidenceType !== requirement.evidenceType || receipt.evidenceType !== row.evidenceType ||
        (row.required !== undefined && row.required !== requirement.required) ||
        !report.environments?.includes?.(row.environment) || receipt.result !== row.result || !text(row.result) ||
        !text(receipt.evidence) || receipt.evidence !== row.evidence || row.evidenceSha256 !== receipt.evidenceSha256 ||
        !artifactText(evidenceRoot, receipt.evidence, receipt.evidenceSha256) ||
        (row.status !== "PASS" && (!text(receipt.limitation) || row.limitation !== receipt.limitation)))) {
      status = "BLOCKED";
      reason = "Unverified or contradictory observation";
    } else if (row) {
      status = row.status;
      reason = row.limitation ?? row.result;
      if (waiver && !requirement.required && status === "BLOCKED" && unavailable(receipt, evidenceRoot)) {
        const rejected = waiverReason(waiver, decisions.get(id), receipt, scope, evaluationTime, evidenceRoot);
        if (rejected) issues.push(`${row.criterion}/${row.observation}: ${rejected}`);
        else status = "WAIVER";
      } else if (waiver) {
        issues.push(`${row.criterion}/${row.observation}: observation ineligible for waiver`);
      }
    }
    results.push({ ...requirement, status, reason, ...(status === "WAIVER" && {
      waiver: { source: decisions.get(id).source, acceptedRisk: waiver.acceptedRisk, expires: waiver.expires },
    }) });
  }
  for (const host of hosts) {
    if (report.hostCoverage?.[host] === "Verified" &&
      !results.some(row => row.host === host && row.status === "PASS")) issues.push(`No passing observation for verified host ${host}`);
  }
  const complete = issues.length === 0 && results.every(row => row.status === "PASS");
  if ((report.verdict === "PASS") !== complete) issues.push("Submitted verdict does not match the evidence");
  return { ok: issues.length === 0 && complete, scope, observations: results, issues };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: {
      expectations: { type: "string" }, report: { type: "string" }, authority: { type: "string" }, "evidence-root": { type: "string" },
    } });
    const read = path => JSON.parse(readFileSync(path, "utf8"));
    const result = assessEvidence({ expectations: read(values.expectations), report: read(values.report),
      authority: read(values.authority), evidenceRoot: values["evidence-root"], now: new Date().toISOString() });
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
