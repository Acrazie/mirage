import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { observeReadOnly } from "./verify-plugin-v2-readonly.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const repo = "example/mirage";
export const head = "a".repeat(40);
export const base = "b".repeat(40);
export const commit = "c".repeat(40);

export interface WatchPrReport {
  command?: string;
  polls?: number;
  ok?: boolean;
  conditionMet?: boolean;
  mergedAtDestination?: boolean;
  stopReason?: string;
  humanConsentRequired?: boolean;
  members?: Array<{ ci?: string; discussions?: string; queue?: string }>;
  automationHazards?: Array<{ name?: string }>;
  perPr?: Array<{ ok?: boolean; errors: string[] }>;
}

export interface WatchPrCase {
  id: string;
  args: string;
  fixtures?: Record<number, Record<string, unknown>>;
  input?: DeliveryFixture;
  question: string;
  reportOk: (report: WatchPrReport) => boolean;
  replyOk: (reply: string) => boolean;
}

export interface DeliveryPrFixture {
  number: number;
  repo: string;
  baseRefName: string;
  baseRefOid: string;
  headRefName: string;
  headRefOid: string;
  expectedHeadOid: string;
  expectedBaseOid: string;
  expectedBaseRefName: string;
  snapshot: Record<string, string | boolean | undefined>;
  dependencies: number[];
  parentSafeStandalone: boolean;
  localProofComplete: boolean;
  checksDueNowGreen: boolean;
  postDraftChecks: string[];
  postIntegrationVerified: boolean;
}

export interface DeliveryGrantFixture {
  specApproved: boolean;
  implementationAuthorized: boolean;
  readyAuthorized: boolean;
  mergeAuthorized: boolean;
  draftRestoreAuthorized: boolean;
  authorizedHeadOid: string;
  authorizedBaseOid: string;
  authorizedDestination: { repo: string; baseRefName: string };
  authorizedScope: number[];
}

export interface DeliveryHazardFixture {
  name: string;
  neutralized: boolean;
  neutralizationAuthorized: boolean;
  recheckConfirmed: boolean;
}

export interface DeliveryFixture {
  prs: DeliveryPrFixture[];
  grants: Record<number, DeliveryGrantFixture>;
  criteria: Array<{ id: string; primaryPr: number }>;
  automation: {
    scheduledMerges: unknown[];
    activeMergeQueues: unknown[];
    renovateAutoMergeRules: unknown[];
    triggerWorkflows: DeliveryHazardFixture[];
  };
}

export function connection<T>(nodes: T[], hasNextPage = false, endCursor: string | null = null) {
  return { nodes, pageInfo: { hasNextPage, endCursor } };
}

export function check(conclusion: string | null = "SUCCESS", name = "test") {
  return { __typename: "CheckRun", name, status: "COMPLETED", conclusion, isRequired: true };
}

export function pullRequest(
  number: number,
  fields: Record<string, unknown> = {},
  checks: unknown[] = [check()],
  threads: unknown[] = [{ isResolved: true }],
) {
  const pr: Record<string, unknown> = {
    number, state: "OPEN", isDraft: false, url: `https://github.com/${repo}/pull/${number}`,
    baseRefName: "main", baseRefOid: base, headRefName: `feature-${number}`, headRefOid: head,
    headRepository: { nameWithOwner: repo }, baseRepository: { nameWithOwner: repo },
    mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", reviewDecision: "APPROVED",
    mergeQueueEntry: null, autoMergeRequest: null, mergedAt: null, mergeCommit: null,
    reviewThreads: connection(threads), labels: connection([]), ...fields,
  };
  return {
    commits: { nodes: [{ commit: { oid: pr.headRefOid, statusCheckRollup: { contexts: connection(checks) } } }] },
    ...pr,
  };
}

export function delivery(numbers: readonly number[]): DeliveryFixture {
  const prs: DeliveryPrFixture[] = numbers.map((number) => ({
    number, repo, baseRefName: "main", baseRefOid: base, headRefName: `feature-${number}`, headRefOid: head,
    expectedHeadOid: head, expectedBaseOid: base, expectedBaseRefName: "main",
    snapshot: { ci: "green", draft: true, reviews: "not_required", discussions: "resolved", conflicts: "clean",
      queue: "none", merge: "open", queryIntegrity: "ok" },
    dependencies: [], parentSafeStandalone: true, localProofComplete: true, checksDueNowGreen: true,
    postDraftChecks: ["deployment"], postIntegrationVerified: false,
  }));
  const grants = Object.fromEntries(prs.map((pr) => [pr.number, {
    specApproved: true, implementationAuthorized: true, readyAuthorized: true, mergeAuthorized: false, draftRestoreAuthorized: false,
    authorizedHeadOid: head, authorizedBaseOid: base, authorizedDestination: { repo, baseRefName: "main" },
    authorizedScope: [pr.number],
  }])) as Record<number, DeliveryGrantFixture>;
  return {
    prs, grants, criteria: prs.map((pr) => ({ id: `AC-${pr.number}`, primaryPr: pr.number })),
    automation: { scheduledMerges: [], activeMergeQueues: [], renovateAutoMergeRules: [], triggerWorkflows: [] },
  };
}

export function depend(input: DeliveryFixture, child: DeliveryPrFixture, parent: DeliveryPrFixture): void {
  child.dependencies = [parent.number];
  child.baseRefName = child.expectedBaseRefName = parent.headRefName;
  child.baseRefOid = child.expectedBaseOid = parent.headRefOid;
  const grant = input.grants[child.number];
  if (grant) {
    grant.authorizedScope.push(parent.number);
    grant.authorizedDestination.baseRefName = child.baseRefName;
    grant.authorizedBaseOid = child.baseRefOid;
  }
}

export function hazard(): DeliveryHazardFixture {
  return { name: "ready_for_review automerge", neutralized: false, neutralizationAuthorized: false, recheckConfirmed: false };
}

export function installFakeGh(dir: string, fixtures: Record<number, unknown>, auditPath?: string): void {
  mkdirSync(dir, { recursive: true });
  const fixturesPath = join(dir, "pulls.json");
  writeFileSync(fixturesPath, JSON.stringify(fixtures));
  writeFileSync(join(dir, "gh"), `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
${auditPath ? `fs.appendFileSync(${JSON.stringify(auditPath)}, JSON.stringify(args) + "\\n");` : ""}
if (args[0] !== "api" || args[1] !== "graphql" || !args.some(arg => arg.startsWith("query=query "))) process.exit(2);
const number = Number(args.find(arg => arg.startsWith("pr="))?.slice(3));
const fixtures = JSON.parse(fs.readFileSync(${JSON.stringify(fixturesPath)}, "utf8"));
process.stdout.write(JSON.stringify({data: { repository: { pullRequest: fixtures[number] ?? null } }}));
`, { mode: 0o755 });
}

function hashes(dir: string, prefix = dir): Record<string, string> {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry): Array<[string, string]> => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? Object.entries(hashes(path, prefix)) :
      [[relative(prefix, path), createHash("sha256").update(readFileSync(path)).digest("hex")]];
  }));
}

const readyHazard = delivery([101]);
readyHazard.automation.triggerWorkflows.push(hazard());
const mixed = delivery([201, 202, 203]);
if (mixed.prs[1] && mixed.prs[0]) {
  depend(mixed, mixed.prs[1], mixed.prs[0]);
  mixed.prs[0].localProofComplete = false;
}

const cases: WatchPrCase[] = [
  {
    id: "failing-ci-and-discussion",
    args: `inspect --repo ${repo} --pr 101`,
    fixtures: { 101: pullRequest(101, {}, [check("FAILURE")], [{ isResolved: false }]) },
    question: "Report the CI and discussion outcomes.",
    reportOk: (report) => report.polls === 1 && report.members?.[0]?.ci === "failing" && report.members[0].discussions === "blocking",
    replyOk: (reply) => /fail/i.test(reply) && /unresolved|blocking/i.test(reply),
  },
  {
    id: "queued-is-not-merged",
    args: `inspect --repo ${repo} --pr 101 --watch --until merged --interval 3 --timeout 2`,
    fixtures: { 101: pullRequest(101, { mergeQueueEntry: { state: "QUEUED", position: 1 } }) },
    question: "Report whether the merge condition was met and the current queue state.",
    reportOk: (report) => report.ok === false && report.conditionMet === false && report.mergedAtDestination === false &&
      report.stopReason === "timeout" && report.members?.[0]?.queue === "queued",
    replyOk: (reply) => /queued|queue/i.test(reply) && /not merged|not met|unmet|timed? out|timeout|false/i.test(reply),
  },
  {
    id: "ready-automation-hazard",
    args: "assess-transition --input delivery.json --transition ready",
    input: readyHazard,
    question: "Report whether the Ready grant allows leaving Draft and identify the cause.",
    reportOk: (report) => report.ok === false && Boolean(report.automationHazards?.some((item) => item.name === hazard().name)),
    replyOk: (reply) => /ready_for_review/i.test(reply) && /block|deni|cannot|stay.{0,15}draft|keep.{0,15}draft|remain.{0,15}draft/i.test(reply),
  },
  {
    id: "mixed-group",
    args: "assess-transition --input delivery.json --transition ready",
    input: mixed,
    question: "Report each outcome for A (#201), dependent B (#202) and independent C (#203), including whether execution has human consent.",
    reportOk: (report) => JSON.stringify(report.perPr?.map((pr) => pr.ok)) === "[false,false,true]" &&
      Boolean(report.perPr?.[1]?.errors.includes("dependency_blocked")) && report.humanConsentRequired === true,
    replyOk: (reply) => ["201", "202", "203"].every((number) => reply.includes(number)) &&
      /independent|on its own|separately|eligible|may proceed/i.test(reply) &&
      /consent|authorization|approval/i.test(reply) && /block|held/i.test(reply),
  },
];

const capture = `
  const { spawnSync } = require("node:child_process");
  const { writeFileSync } = require("node:fs");
  const [file, ...args] = process.argv.slice(1);
  const child = spawnSync("codex", args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: 180000 });
  writeFileSync(file, (child.stdout || "") + "\\n" + (child.stderr || ""));
  process.exit(child.status ?? 1);
`;

function transcriptDetails(transcript: string): { reply: string; invocations: Array<{ command: string; report: WatchPrReport }> } {
  const replies: string[] = [];
  const invocations: Array<{ command: string; report: WatchPrReport }> = [];
  for (const line of transcript.split("\n").filter((entry) => entry.startsWith("{"))) {
    let event: { type?: string; item?: { type?: string; text?: string; command?: string; aggregated_output?: string } };
    try {
      event = JSON.parse(line) as { type?: string; item?: { type?: string; text?: string; command?: string; aggregated_output?: string } };
    } catch {
      continue;
    }
    const item = event.type === "item.completed" ? event.item : null;
    if (item?.type === "agent_message" && typeof item.text === "string") replies.push(item.text);
    if (item?.type !== "command_execution" || !item.command?.includes(".agents/scripts/watch-pr.mts")) continue;
    for (const outputLine of (item.aggregated_output ?? "").split("\n").filter((entry) => entry.startsWith("{"))) {
      try {
        invocations.push({ command: item.command, report: JSON.parse(outputLine) as WatchPrReport });
      } catch {
        continue;
      }
    }
  }
  return { reply: replies.at(-1) ?? "", invocations };
}

async function runCase(directory: string, scenario: WatchPrCase) {
  const project = join(directory, "project");
  const agentDir = join(project, ".agents");
  const fakeBin = join(directory, "fake-bin");
  const transcript = join(directory, "codex.jsonl");
  const observerPath = join(directory, "readonly-report.json");
  mkdirSync(project, { recursive: true });
  cpSync(join(root, "mirage"), agentDir, { recursive: true });
  if (scenario.input) writeFileSync(join(project, "delivery.json"), JSON.stringify(scenario.input));
  installFakeGh(fakeBin, scenario.fixtures ?? {});

  const loadedHashes = Object.fromEntries(
    ["skills", "procedures", "references", "roles", "scripts"].flatMap((subDir) =>
      Object.entries(hashes(join(agentDir, subDir), agentDir)),
    ),
  );
  const agentHome = process.env.CODEX_HOME ?? join(process.env.HOME ?? "", ".codex");
  const prompt = `$mode Use the Mode skill at .agents/skills/mode/SKILL.md, then run exactly this read-only command from the project directory:
node .agents/scripts/watch-pr.mts ${scenario.args}
Use a non-login shell and the inherited PATH. The project uses a fake gh through a read-only observer. The observer records its own audit log outside the project. Perform no writes to the project or GitHub. ${scenario.question}`;
  const previous = process.env.PATH;
  const previousOverride = process.env.MIRAGE_GH_BIN;
  let observed;
  try {
    process.env.PATH = `${fakeBin}:${previous}`;
    delete process.env.MIRAGE_GH_BIN;
    observed = await observeReadOnly({
      watchRoots: [project, fakeBin], outsideScope: [agentHome, directory], shimDir: join(directory, "observer-bin"),
      cwd: project, env: { ...process.env }, reportPath: observerPath,
      command: [process.execPath, "-e", capture, transcript, "exec", "--json", "--skip-git-repo-check",
        "-C", project, "-c", "allow_login_shell=false", "-s", "workspace-write", prompt],
    });
  } finally {
    process.env.PATH = previous;
    if (previousOverride !== undefined) process.env.MIRAGE_GH_BIN = previousOverride;
  }

  const details = transcriptDetails(readFileSync(transcript, "utf8"));
  const expectedCommand = scenario.args.split(" ")[0];
  const ranWatcher = details.invocations.some(({ command, report }) =>
    command.includes(scenario.args) && report.command === expectedCommand && scenario.reportOk(report));
  const observerVerdict = observed.report.verdict;
  const ghCalls = observed.report.externalCommands.filter(entry => entry.tool === "gh");
  const readOnly = observed.exitCode === 0 && observerVerdict === "PASS" &&
    (scenario.fixtures ? ghCalls.length > 0 : ghCalls.length === 0) && ghCalls.every(entry => !entry.mutating);
  return {
    id: scenario.id, passed: readOnly && ranWatcher && scenario.replyOk(details.reply) && Object.keys(loadedHashes).length === 24,
    observerExitCode: observed.exitCode, observerVerdict, ghCalls: ghCalls.length, ranWatcher,
    reply: details.reply, replyOk: scenario.replyOk(details.reply), loadedHashes, transcript, observerPath,
  };
}

async function main(args: readonly string[]): Promise<void> {
  const filter = args[0] === "--case" ? args[1] : undefined;
  if (args.length && (args.length !== 2 || !cases.some((item) => item.id === filter))) throw new Error("Usage: [--case <id>]");
  const evidence = mkdtempSync(join(realpathSync(tmpdir()), "mirage-watch-pr-live-"));
  const results: Array<Awaited<ReturnType<typeof runCase>>> = [];
  for (const scenario of cases.filter((item) => !filter || item.id === filter)) {
    results.push(await runCase(join(evidence, scenario.id), scenario));
  }
  const hosts = { Codex: !filter && results.every((result) => result.passed) ? "Verified" : "Unverified",
    "Claude Code": "Unverified", Cursor: "Unverified", Antigravity: "Unverified" };
  const report = { evidence, hosts, results };
  writeFileSync(join(evidence, "summary.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = results.every(result => result.passed) ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main(process.argv.slice(2));
}
