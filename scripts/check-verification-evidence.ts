import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HOSTS = ["Codex", "Claude Code", "Cursor", "Antigravity"] as const;
const OUTCOMES = ["PASS", "FAIL", "BLOCKED", "NOT_RUN"] as const;

type HostName = (typeof HOSTS)[number];
type CoverageState = "Verified" | "Unverified";
type EvidenceStatus = (typeof OUTCOMES)[number];

interface VerificationScope {
  head: string;
  base: string;
  spec: string;
  bodySha256: string;
  manifestSha256: string;
}

interface ObservationKey {
  criterion: string;
  observation: string;
}

interface ExpectedObservation extends ObservationKey {
  required: boolean;
  environment: string;
  evidenceType: string;
  host?: HostName;
}

interface SubmittedObservation extends ObservationKey {
  status: EvidenceStatus;
  environment: string;
  evidenceType: string;
  required?: boolean;
  result: string;
  evidence: string;
  evidenceSha256: string;
  limitation?: string;
}

interface AuthorityReceipt extends ObservationKey {
  scope: VerificationScope;
  actor: string;
  status: EvidenceStatus;
  environment: string;
  evidenceType: string;
  result: string;
  evidence: string;
  evidenceSha256: string;
  limitation?: string;
}

interface WaiverRow extends ObservationKey {
  scope: VerificationScope;
  decisionId: string;
  limitation: string;
  acceptedRisk: string;
  expires: string;
}

interface DecisionRow extends WaiverRow {
  source: string;
  responseSha256: string;
  actor: string;
  actorRole: string;
}

interface DecisionProof {
  grant: string;
  originalResponse: string;
  responseSource: string;
  actorRole: string;
  actor: string;
  scope: VerificationScope;
  criterion: string;
  observation: string;
  decisionId: string;
  limitation: string;
  acceptedRisk: string;
  expires: string;
}

interface UnavailableProof {
  scope: VerificationScope;
  criterion: string;
  observation: string;
  environment: string;
  limitation: string;
  actor: string;
  diagnostic: string;
  outcome: string;
  kind: "prerequisite" | "attempt";
  prerequisite?: string;
  exitCode?: number;
  argv?: string[];
}

export interface EvidenceExpectations {
  scope: VerificationScope;
  author: string;
  verifier: string;
  observations: ExpectedObservation[];
}

export interface EvidenceReport {
  scope: VerificationScope;
  actor: {
    name: string;
    role: string;
    session: string;
  };
  environments: string[];
  limits: string;
  verdict: "PASS" | "FAIL";
  hostCoverage: Record<string, CoverageState>;
  observations: SubmittedObservation[];
  waivers?: WaiverRow[];
}

export interface EvidenceAuthority {
  verifier: {
    actor: string;
    role: string;
    session: string;
    scope: VerificationScope;
  };
  hostCoverage: Record<string, CoverageState>;
  observations: AuthorityReceipt[];
  decisions?: DecisionRow[];
}

export interface AssessedObservation extends ExpectedObservation {
  status: EvidenceStatus | "WAIVER";
  reason: string;
  waiver?: {
    source: string;
    acceptedRisk: string;
    expires: string;
  };
}

export interface AssessEvidenceInput {
  expectations: EvidenceExpectations;
  report: EvidenceReport;
  authority: EvidenceAuthority;
  now: string;
  evidenceRoot: string | undefined;
}

export interface AssessEvidenceResult {
  ok: boolean;
  scope: VerificationScope;
  observations: AssessedObservation[];
  issues: string[];
}

const sha = (value: unknown, length = 40): value is string =>
  typeof value === "string" && value.length === length && /^[a-f0-9]+$/u.test(value);
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const key = (row: ObservationKey): string => JSON.stringify([row.criterion, row.observation]);

function time(value: unknown): number {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(value)) return NaN;
  const parsed = Date.parse(value);
  const normalized = value.includes(".") ? value : value.replace(/Z$/u, ".000Z");
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === normalized ? parsed : NaN;
}

function index<T extends ObservationKey>(rows: readonly T[] | undefined, name: string): Map<string, T> {
  if (!Array.isArray(rows)) throw new Error(`Missing ${name}`);
  const result = new Map<string, T>();
  for (const row of rows) {
    if (!(row && text(row.criterion) && text(row.observation)) || result.has(key(row))) {
      throw new Error(`Malformed or duplicate ${name} row`);
    }
    result.set(key(row), row);
  }
  return result;
}

function assertScope(scope: VerificationScope | undefined): asserts scope is VerificationScope {
  if (
    !(
      scope &&
      sha(scope.head) &&
      sha(scope.base) &&
      text(scope.spec) &&
      sha(scope.bodySha256, 64) &&
      sha(scope.manifestSha256, 64)
    )
  ) {
    throw new Error("Missing exact verification scope");
  }
}

function sameScope(left: VerificationScope | undefined, right: VerificationScope | undefined): boolean {
  if (!left || !right) return false;
  return (["head", "base", "spec", "bodySha256", "manifestSha256"] as const).every(
    (field) => left[field] === right[field],
  );
}

function artifactText(root: string | undefined, path: string | undefined, digest: string | undefined): string | null {
  if (
    !root ||
    !text(path) ||
    isAbsolute(path) ||
    path.includes("\\") ||
    path.split("/").some((part) => part === ".." || part === "." || part === "") ||
    !sha(digest, 64)
  ) {
    return null;
  }
  try {
    const file = resolve(realpathSync(root), path);
    if (realpathSync(file) !== file) return null;
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size === 0 || stat.size > 1_000_000) return null;
    const bytes = readFileSync(file);
    return createHash("sha256").update(bytes).digest("hex") === digest
      ? new TextDecoder("utf-8", { fatal: true }).decode(bytes)
      : null;
  } catch {
    return null;
  }
}

function artifactRecord<T>(root: string | undefined, path: string | undefined, digest: string | undefined): T | null {
  const value = artifactText(root, path, digest);
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function unavailable(receipt: AuthorityReceipt, evidenceRoot: string | undefined): boolean {
  const proof = artifactRecord<UnavailableProof>(evidenceRoot, receipt.evidence, receipt.evidenceSha256);
  if (
    !proof ||
    !sameScope(proof.scope, receipt.scope) ||
    proof.criterion !== receipt.criterion ||
    proof.observation !== receipt.observation ||
    proof.environment !== receipt.environment ||
    proof.limitation !== receipt.limitation ||
    proof.actor !== receipt.actor ||
    !text(proof.diagnostic) ||
    proof.outcome !== "UNAVAILABLE"
  ) {
    return false;
  }
  if (proof.kind === "prerequisite") return text(proof.prerequisite);
  return (
    proof.kind === "attempt" &&
    Number.isInteger(proof.exitCode) &&
    proof.exitCode !== 0 &&
    Array.isArray(proof.argv) &&
    proof.argv.length > 0 &&
    proof.argv.every(text)
  );
}

function waiverReason(
  waiver: WaiverRow | undefined,
  decision: DecisionRow | undefined,
  observation: AuthorityReceipt,
  scope: VerificationScope,
  now: number,
  evidenceRoot: string | undefined,
): string | null {
  const proof = decision ? artifactRecord<DecisionProof>(evidenceRoot, decision.source, decision.responseSha256) : null;
  if (
    !waiver ||
    !decision ||
    !proof ||
    proof.grant !== "waive-optional-observation" ||
    !text(proof.originalResponse) ||
    !text(proof.responseSource) ||
    proof.actorRole !== "Human" ||
    !text(proof.actor) ||
    !sameScope(proof.scope, scope) ||
    !sameScope(decision.scope, scope) ||
    !sameScope(waiver.scope, scope) ||
    proof.criterion !== observation.criterion ||
    proof.observation !== observation.observation ||
    !(["decisionId", "actor", "actorRole", "limitation", "acceptedRisk", "expires"] as const).every(
      (field) => proof[field] === decision[field],
    ) ||
    !(["decisionId", "limitation", "acceptedRisk", "expires"] as const).every(
      (field) => proof[field] === waiver[field],
    ) ||
    !text(proof.decisionId) ||
    !text(proof.limitation) ||
    !text(proof.acceptedRisk) ||
    proof.limitation !== observation.limitation
  ) {
    return "Unverified waiver authority or scope";
  }
  if (!(time(proof.expires) > now)) return "Expired or unevaluable waiver";
  return null;
}

export function assessEvidence({
  expectations,
  report,
  authority,
  now,
  evidenceRoot,
}: AssessEvidenceInput): AssessEvidenceResult {
  const scope = expectations.scope;
  assertScope(scope);
  const evaluationTime = time(now);
  if (!Number.isFinite(evaluationTime)) throw new Error("Invalid evaluation time");
  const expected = index(expectations.observations, "expected observations");
  const observations = index(report.observations, "submitted observations");
  const receipts = index(authority.observations, "observed receipts");
  const waivers = index(report.waivers ?? [], "submitted waivers");
  const decisions = index(authority.decisions ?? [], "recorded decisions");
  const issues: string[] = [];
  if (!expected.size) throw new Error("Expected observations cannot be empty");
  if (
    !(
      text(expectations.author) &&
      text(expectations.verifier) &&
      expectations.author !== expectations.verifier &&
      authority.verifier?.actor === expectations.verifier &&
      authority.verifier?.role === "Verifier" &&
      text(authority.verifier?.session) &&
      report.actor?.name === expectations.verifier &&
      report.actor.role === "Verifier" &&
      report.actor.session === authority.verifier.session &&
      sameScope(authority.verifier.scope, scope)
    )
  ) {
    issues.push("Unverified independent Verifier assignment");
  }
  if (!sameScope(report.scope, scope)) issues.push("Stale or mismatched report scope");
  if (
    !Array.isArray(report.environments) ||
    report.environments.length === 0 ||
    !report.environments.every(text) ||
    !text(report.limits) ||
    !["PASS", "FAIL"].includes(report.verdict) ||
    !HOSTS.every((host) => ["Verified", "Unverified"].includes(report.hostCoverage?.[host] ?? "")) ||
    Object.keys(report.hostCoverage ?? {}).length !== HOSTS.length
  ) {
    issues.push("Incomplete Verifier report fields");
  }
  if (
    Object.keys(authority.hostCoverage ?? {}).length !== HOSTS.length ||
    !HOSTS.every(
      (host) =>
        ["Verified", "Unverified"].includes(authority.hostCoverage?.[host] ?? "") &&
        report.hostCoverage?.[host] === authority.hostCoverage[host],
    )
  ) {
    issues.push("Unverified or contradictory host coverage");
  }
  for (const [id, row] of [...observations, ...waivers]) {
    if (!expected.has(id)) issues.push(`Unexpected observation ${row.criterion}/${row.observation}`);
  }

  const results: AssessedObservation[] = [];
  for (const [id, requirement] of expected) {
    if (typeof requirement.required !== "boolean" || !text(requirement.environment) || !text(requirement.evidenceType)) {
      throw new Error("Invalid independently supplied expectations");
    }
    const row = observations.get(id);
    const receipt = receipts.get(id);
    const waiver = waivers.get(id);
    let status: EvidenceStatus | "WAIVER" = "NOT_RUN";
    let reason = "Missing observation";
    if (
      row &&
      (!receipt ||
        !OUTCOMES.includes(row.status) ||
        receipt.status !== row.status ||
        !sameScope(receipt.scope, scope) ||
        receipt.actor !== expectations.verifier ||
        receipt.environment !== requirement.environment ||
        row.environment !== receipt.environment ||
        row.evidenceType !== requirement.evidenceType ||
        receipt.evidenceType !== row.evidenceType ||
        (row.required !== undefined && row.required !== requirement.required) ||
        !report.environments?.includes?.(row.environment) ||
        receipt.result !== row.result ||
        !text(row.result) ||
        !text(receipt.evidence) ||
        receipt.evidence !== row.evidence ||
        row.evidenceSha256 !== receipt.evidenceSha256 ||
        !artifactText(evidenceRoot, receipt.evidence, receipt.evidenceSha256) ||
        (row.status !== "PASS" && (!text(receipt.limitation) || row.limitation !== receipt.limitation)))
    ) {
      status = "BLOCKED";
      reason = "Unverified or contradictory observation";
    } else if (row && receipt) {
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
    const decision = decisions.get(id);
    results.push({
      ...requirement,
      status,
      reason,
      ...(status === "WAIVER" && decision && waiver
        ? { waiver: { source: decision.source, acceptedRisk: waiver.acceptedRisk, expires: waiver.expires } }
        : {}),
    });
  }
  for (const host of HOSTS) {
    if (report.hostCoverage?.[host] === "Verified" && !results.some((row) => row.host === host && row.status === "PASS")) {
      issues.push(`No passing observation for verified host ${host}`);
    }
  }
  const complete = issues.length === 0 && results.every((row) => row.status === "PASS");
  if ((report.verdict === "PASS") !== complete) issues.push("Submitted verdict does not match the evidence");
  return { ok: issues.length === 0 && complete, scope, observations: results, issues };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({
      options: {
        expectations: { type: "string" },
        report: { type: "string" },
        authority: { type: "string" },
        "evidence-root": { type: "string" },
      },
    });
    if (!values.expectations || !values.report || !values.authority) {
      throw new Error("Missing required --expectations, --report, or --authority flag");
    }
    const read = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
    const result = assessEvidence({
      expectations: read<EvidenceExpectations>(values.expectations),
      report: read<EvidenceReport>(values.report),
      authority: read<EvidenceAuthority>(values.authority),
      evidenceRoot: values["evidence-root"],
      now: new Date().toISOString(),
    });
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
