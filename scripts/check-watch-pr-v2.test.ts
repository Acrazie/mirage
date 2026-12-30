import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { assessTransition, assertReadOnlyGh, runCli } from "../mirage/scripts/watch-pr.mts";
import { base, check, commit, connection, delivery, depend, hazard, head, installFakeGh, pullRequest, repo } from "./verify-watch-pr-v2-live.ts";

const observerUrl = new URL("./verify-plugin-v2-readonly.ts", import.meta.url).href;
const script = fileURLToPath(new URL("../mirage/scripts/watch-pr.mts", import.meta.url));
const inspectArgs = ["inspect", "--repo", repo, "--pr", "101"];
const mergedFields = { state: "MERGED", mergedAt: "2026-12-25T00:00:00Z", mergeCommit: { oid: commit } };
const pending = { ...check(null), status: "IN_PROGRESS" };
const watchArgs = (until: string): string[] => ["--watch", "--until", until];

interface WatchCliResult {
  usage?: boolean;
  report: Record<string, unknown> & {
    ok?: boolean;
    polls?: number;
    conditionMet?: boolean | null;
    pollingEnded?: boolean;
    watched?: boolean;
    stopReason?: string;
    elapsedSeconds?: number;
    humanConsentRequired?: boolean;
    mergedAtDestination?: boolean;
    technicallyReady?: boolean;
    checksGreen?: boolean;
    members?: Array<Record<string, unknown>>;
    command?: string;
  };
}

interface AssessPrResult {
  ok: boolean;
  errors: string[];
  criterionErrors: Array<{ reason: string }>;
  groupDecision: { objectiveClosed: boolean };
  perPr: Array<{
    number?: number;
    ok: boolean;
    drift?: string;
    dependencies?: string;
    recommendation?: string;
    errors: string[];
    postDraftChecks?: string[];
    checksDueNow: { localProofComplete: boolean };
  }>;
}

const exit = (result: WatchCliResult): number => (result.usage ? 2 : result.report.ok ? 0 : 1);

interface TestClock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  advance: (ms: number) => void;
  delays: number[];
}

function clock(): TestClock {
  let now = 0;
  const delays: number[] = [];
  return {
    now: () => now,
    sleep: async (ms) => {
      now += ms;
      delays.push(ms);
    },
    advance: (ms) => {
      now += ms;
    },
    delays,
  };
}

function payload(pr: unknown) {
  return { data: { repository: { pullRequest: pr, outOfScope: pullRequest(999) } } };
}

async function observeFixtures(
  fixture: (number: number, calls: number, args: readonly string[]) => unknown,
  extra: readonly string[] = [],
  timer: TestClock = clock(),
) {
  const calls: Array<{ number: number; timeoutMs: number; args: readonly string[] }> = [];
  const result = (await runCli([...inspectArgs, ...extra], {
    clock: timer,
    ghRunner: async (args: readonly string[], { timeoutMs }: { timeoutMs: number }) => {
      const number = Number(args.find((arg) => arg.startsWith("pr="))?.slice(3));
      calls.push({ number, timeoutMs, args });
      return payload(fixture(number, calls.length, args));
    },
  })) as WatchCliResult;
  return { ...result, calls };
}

function withDirectory<T>(callback: (root: string) => T | Promise<T>): Promise<T> {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "mirage-watch-pr-test-"));
  return Promise.resolve()
    .then(() => callback(root))
    .finally(() => rmSync(root, { recursive: true, force: true }));
}

function markMerged(pr: Record<string, unknown>): void {
  const snapshot = (pr.snapshot ?? {}) as Record<string, unknown>;
  pr.snapshot = { ...snapshot, draft: false, merge: "merged_expected", mergeCommitOid: commit };
  pr.postMergeReadback = { verified: true, repo, baseRefName: pr.baseRefName, mergeCommitOid: commit };
  pr.postIntegrationVerified = true;
}

const assess = (args: Parameters<typeof assessTransition>[0]): AssessPrResult =>
  assessTransition(args) as unknown as AssessPrResult;

test("AC-16.1 independent Ready verdicts and scoped proof", () => {
  const input = delivery([101, 102]);
  assert.ok(input.prs[0] && input.grants[101]);
  input.prs[0].localProofComplete = false;
  const result = assess({ input, transition: "ready" });
  assert.equal(result.ok, false);
  assert.deepEqual(result.perPr.map((pr) => pr.ok), [false, true]);
  assert.equal(result.perPr[0]?.checksDueNow.localProofComplete, false);
  assert.deepEqual(result.perPr[1]?.postDraftChecks, ["deployment"]);
  input.prs[0].localProofComplete = true;
  input.grants[101].readyAuthorized = false;
  assert.equal(assess({ input, transition: "ready", targetPr: 101 }).ok, false);
  assert.equal(assess({ input, transition: "ready", targetPr: 102 }).ok, true);
  assert.equal(assess({ input, transition: "ready", targetPr: 999 }).ok, false);
});

test("AC-17.1 stack holds child until safe parent integration and fresh base proof", () => {
  const input = delivery([201, 202]);
  const [parent, child] = input.prs;
  assert.ok(parent && child && input.grants[201] && input.grants[202]);
  depend(input, child, parent);
  const evaluate = () => assess({ input, transition: "ready" });
  parent.parentSafeStandalone = false;
  assert.deepEqual(evaluate().perPr.map((pr) => pr.ok), [false, false]);
  parent.parentSafeStandalone = true;
  assert.deepEqual(evaluate().perPr.map((pr) => pr.ok), [true, false]);
  markMerged(parent as unknown as Record<string, unknown>);
  input.grants[201].mergeAuthorized = true;
  child.baseRefOid = commit;
  child.baseRefName = "main";
  let result = evaluate();
  assert.equal(result.perPr[1]?.drift, "base_changed");
  assert.equal(result.perPr[1]?.dependencies, "base_drifted");
  assert.equal(result.perPr[1]?.checksDueNow.localProofComplete, false);
  assert.equal(result.ok, false);
  child.expectedBaseOid = input.grants[202].authorizedBaseOid = child.baseRefOid;
  child.expectedBaseRefName = input.grants[202].authorizedDestination.baseRefName = child.baseRefName;
  result = evaluate();
  assert.equal(result.ok, true);
  assert.equal(result.groupDecision.objectiveClosed, false);
  parent.dependencies = [child.number];
  assert.ok(evaluate().errors.includes("dependency_cycle"));
});

test("AC-17.1 inspection holds a child still targeting the merged parent's old branch", async () => {
  const result = await observeFixtures(
    (number) => pullRequest(number, number === 102 ? mergedFields : { baseRefName: "feature-102" }),
    ["--pr", "102", ...watchArgs("ready"), "--dep", "101:102", "--timeout", "1"],
  );
  assert.equal(exit(result), 1);
  assert.equal(result.report.members?.[0]?.dependencies, "blocked");
  assert.equal(result.report.members?.[1]?.merge, "merged_expected");
  assert.equal(result.report.technicallyReady, false);
});

test("AC-18.1 group criteria, abusive deferral, and integrated readback", () => {
  const input = delivery([201, 202, 203]);
  const [parent, child] = input.prs;
  assert.ok(parent && child && input.grants[202] && input.criteria[0]);
  depend(input, child, parent);
  const evaluate = () => assess({ input, transition: "ready" });
  const criteria = input.criteria as Array<Record<string, unknown>>;
  criteria.push({ id: "unowned" });
  assert.equal(evaluate().criterionErrors[0]?.reason, "missing_primary_owner");
  assert.deepEqual(evaluate().perPr.map((pr) => pr.ok), [true, false, true]);
  assert.equal(evaluate().ok, false);
  criteria.pop();
  criteria.push({ id: "AC-201", primaryPr: 202 });
  assert.equal(evaluate().criterionErrors[0]?.reason, "duplicate_primary_owner");
  assert.equal(evaluate().ok, false);
  criteria.pop();
  criteria[0]!.deferredToPr = 202;
  parent.localProofComplete = false;
  assert.equal(evaluate().criterionErrors[0]?.reason, "invalid_deferral");
  assert.equal(evaluate().ok, false);
  assert.equal(assess({ input, transition: "ready", targetPr: 203 }).ok, true);
  parent.localProofComplete = true;
  criteria[0]!.deferredToPr = undefined;
  child.baseRefOid = child.expectedBaseOid = input.grants[202].authorizedBaseOid = commit;
  child.baseRefName = child.expectedBaseRefName = input.grants[202].authorizedDestination.baseRefName = "main";
  for (const pr of input.prs) {
    markMerged(pr as unknown as Record<string, unknown>);
    const grant = input.grants[pr.number];
    if (grant) grant.mergeAuthorized = true;
  }
  child.postIntegrationVerified = false;
  assert.equal(evaluate().ok, false);
  assert.equal(evaluate().groupDecision.objectiveClosed, false);
  assert.ok(evaluate().perPr[1]?.errors.includes("post_integration_unverified"));
  assert.equal(evaluate().perPr[2]?.ok, true);
  child.postIntegrationVerified = true;
  assert.equal(evaluate().groupDecision.objectiveClosed, true);
});

test("AC-19.1 command guard blocks mutations, REST fields, and GitHub host overrides", () => {
  for (const args of [
    ["pr", "merge", "101"],
    ["auth", "login"],
    ["api", "graphql", "-f", "query=mutation { mergePullRequest }"],
    ["api", "graphql", "-f", "query=query Q { viewer { login } } mutation M { dismissReview }"],
    ["api", "graphql", "--hostname", "example.com", "-f", "query=query Q { viewer { login } }"],
    ["api", "graphql", "-f", "query=query Q { viewer { login } }", "-f", "query=mutation { dismissReview }"],
    ["api", "repos/example/mirage", "-X", "POST"],
    ["api", "repos/example/mirage", "--method=PATCH"],
    ["api", "repos/example/mirage", "-f", "name=mirage"],
    ["api", "repos/example/mirage", "--input=payload.json"],
    ["api", "repos/example/mirage", "--method", "GET", "--field", "name=mirage"],
  ]) assert.throws(() => assertReadOnlyGh(args), /unsafe_gh_command/);
  assert.doesNotThrow(() => assertReadOnlyGh(["api", "repos/example/mirage", "--method", "GET"]));
});

test("AC-19.1 Node and Bun observer captures every one-shot and watch gh invocation", { timeout: 30000 }, async () => withDirectory(async root => {
  const fakeBin = join(root, "fake-bin");
  const project = join(root, "project");
  mkdirSync(project);
  installFakeGh(fakeBin, { 101: pullRequest(101), 102: pullRequest(102, { mergeQueueEntry: { state: "QUEUED", position: 1 } }) });
  const previous = process.env.PATH;
  const override = process.env.MIRAGE_GH_BIN;
  try {
    process.env.PATH = `${fakeBin}:${previous}`;
    delete process.env.MIRAGE_GH_BIN;
    for (const runtime of ["node", "bun"]) {
      const scenarios = [
        { args: inspectArgs, code: 0 },
        { args: [...inspectArgs.slice(0, -1), "102", ...watchArgs("merged"), "--interval", "0.05", "--timeout", "2"], code: 1 },
      ];
      for (const [index, scenario] of scenarios.entries()) {
        const options = {
          watchRoots: [project, fakeBin], shimDir: join(root, `shim-${runtime}-${index}`), cwd: project,
          command: [runtime, script, ...scenario.args],
        };
        const child = spawnSync("node", ["--input-type=module", "-e",
          `import { observeReadOnly } from ${JSON.stringify(observerUrl)};
          const observed = await observeReadOnly(JSON.parse(process.argv[1]));
          console.log(JSON.stringify(observed));`, JSON.stringify(options)], { encoding: "utf8", timeout: 10000 });
        assert.ifError(child.error);
        assert.equal(child.status, 0, child.stderr);
        const observed = JSON.parse(child.stdout) as {
          report: {
            verdict: string;
            reasons: string[];
            childExitCode: number;
            externalCommands: Array<{ tool: string; reason: string; mutating: boolean; argv: string[] }>;
          };
        };
        assert.equal(observed.report.verdict, "PASS", JSON.stringify(observed.report.reasons));
        assert.equal(observed.report.childExitCode, scenario.code);
        const commands = observed.report.externalCommands;
        assert.ok(commands.length >= (index ? 2 : 1));
        if (!index) assert.equal(commands.length, 1);
        assert.ok(commands.every(entry => entry.tool === "gh" && entry.reason === "gh-api-graphql-query" && !entry.mutating));
        commands.forEach(entry => assert.doesNotThrow(() => assertReadOnlyGh(entry.argv)));
      }
    }
  } finally {
    process.env.PATH = previous;
    if (override !== undefined) process.env.MIRAGE_GH_BIN = override;
  }
}));

test("AC-20.1 one pass, exact defaults, fixed scope, deadline, and surpassed stages", async () => {
  const one = await observeFixtures(number => pullRequest(number, {}, [check("FAILURE")]));
  assert.equal(exit(one), 0);
  assert.equal(one.report.polls, 1);
  assert.equal(one.calls.length, 1);
  assert.equal(one.report.conditionMet, null);
  assert.equal(one.report.pollingEnded, true);
  assert.equal(one.report.watched, false);
  const timer = clock();
  const waiting = await observeFixtures(number => pullRequest(number, {}, [pending]), watchArgs("checks"), timer);
  assert.equal(exit(waiting), 1);
  assert.equal(waiting.report.stopReason, "timeout");
  assert.equal(waiting.report.conditionMet, false);
  assert.equal(waiting.report.elapsedSeconds, 1800);
  assert.equal(waiting.report.polls, 30);
  assert.deepEqual(timer.delays, Array(30).fill(60000));
  assert.ok(waiting.calls.every(call => call.timeoutMs === 30000));

  for (const until of ["checks", "ready", "merged"]) {
    const mixed = await observeFixtures(number => pullRequest(number, number === 102 || until === "merged" ? mergedFields : {}),
      ["--pr", "102", ...watchArgs(until), "--dep", "101:102"]);
    assert.equal(exit(mixed), 0);
    assert.deepEqual(mixed.report.members?.map(member => member.number), [101, 102]);
    assert.equal(mixed.report.members?.[1]?.ci, "not_observed_already_merged");
    assert.equal(mixed.report.members?.[1]?.reviews, "not_observed_already_merged");
    assert.equal(mixed.report.humanConsentRequired, true);
    assert.equal(mixed.report.mergedAtDestination, until === "merged");
  }
  const held = await observeFixtures(number => pullRequest(number),
    ["--pr", "102", ...watchArgs("ready"), "--dep", "101:102", "--timeout", "1"]);
  assert.equal(held.report.members?.[0]?.dependencies, "blocked");
  assert.equal(held.report.members?.[1]?.dependencies, "satisfied");
  assert.equal(held.report.technicallyReady, false);
});

test("AC-20.1 transient retry limits, elapsed requests, and remaining watch budget", async () => {
  for (const transient of [3, 4]) {
    const timer = clock();
    let attempts = 0;
    const result = (await runCli([...inspectArgs, ...watchArgs("checks")], {
      clock: timer,
      ghRunner: async () => {
        attempts++;
        timer.advance(2000);
        if (attempts <= transient) throw new Error("HTTP 502");
        return payload(pullRequest(101));
      },
    })) as WatchCliResult;
    assert.equal(attempts, 4);
    assert.equal(result.report.polls, 1);
    assert.equal(exit(result), transient === 3 ? 0 : 1);
    assert.equal(result.report.stopReason, transient === 3 ? "condition_met" : "transient_error");
  }
  const timer = clock();
  const timeouts: number[] = [];
  const result = (await runCli([...inspectArgs, ...watchArgs("checks"), "--timeout", "35", "--request-timeout", "10"], {
    clock: timer,
    ghRunner: async (_args: readonly string[], { timeoutMs }: { timeoutMs: number }) => {
      timeouts.push(timeoutMs);
      timer.advance(timeoutMs + 1);
      return payload(pullRequest(101));
    },
  })) as WatchCliResult;
  assert.equal(exit(result), 1);
  assert.equal(result.report.stopReason, "timeout");
  assert.deepEqual(timeouts, [10000, 10000, 10000, 4997]);
  const out = (await runCli([...inspectArgs, "--max-retries", "0"], {
    clock: timer,
    ghRunner: async () => { timer.advance(30001); return payload(pullRequest(101)); },
  })) as WatchCliResult;
  assert.equal(out.report.stopReason, "request_timeout");
});

test("AC-21.1 each kind of drift invalidates read and authorized Draft recovery", async () => {
  const driftCases: Array<readonly ["headRefOid" | "baseRefOid" | "baseRefName", string, string]> = [
    ["headRefOid", commit, "head_changed"],
    ["baseRefOid", commit, "base_changed"],
    ["baseRefName", "new", "base_ref_changed"],
  ];
  for (const [field, value, drift] of driftCases) {
    const observation = await observeFixtures((number, calls) => pullRequest(number, calls === 1 ? {} : { [field]: value }, [pending]),
      watchArgs("checks"));
    assert.equal(exit(observation), 1);
    assert.equal(observation.report.polls, 2);
    assert.equal(observation.report.members?.[0]?.drift, drift);
    assert.equal(observation.report.members?.[0]?.ci, "unknown");
    assert.equal(observation.report.members?.[0]?.reviews, "unknown");
    const input = delivery([101]);
    assert.ok(input.prs[0] && input.grants[101]);
    input.prs[0].snapshot.draft = false;
    input.prs[0][field] = value;
    for (const authorized of [false, true]) {
      input.grants[101].draftRestoreAuthorized = authorized;
      const result = assess({ input, transition: "ready" });
      assert.equal(result.ok, false);
      assert.equal(result.perPr[0]?.drift, drift);
      assert.equal(result.perPr[0]?.checksDueNow.localProofComplete, false);
      assert.equal(result.perPr[0]?.recommendation, authorized ? "restore_draft" : "blocked_draft_restore_unauthorized");
    }
  }
});

type StateCase = readonly [string, () => unknown, readonly string[], string, string, readonly number[]];
const states: StateCase[] = [
  ["failure", () => pullRequest(101, {}, [check("FAILURE")]), [], "ci", "failing", [1, 1, 1]],
  ["cancelled", () => pullRequest(101, {}, [check("CANCELLED")]), [], "ci", "failing", [1, 1, 1]],
  ["missing", () => pullRequest(101), ["--required-check", "101:other"], "ci", "missing", [1, 1, 1]],
  ["skipped", () => pullRequest(101, {}, [check("SKIPPED")]), [], "ci", "skipped_unproven", [1, 1, 1]],
  ["allowed skip", () => pullRequest(101, {}, [check("SKIPPED")]), ["--skipped-allowed", "101:test"], "ci", "green", [0, 0, 1]],
  ["unknown conclusion", () => pullRequest(101, {}, [check("OTHER")]), [], "ci", "unknown", [1, 1, 1]],
  ["invalid review", () => pullRequest(101, { reviewDecision: ["APPROVED"] }), [], "reviews", "unknown", [0, 1, 1]],
  ["missing review", () => pullRequest(101, { reviewDecision: "REVIEW_REQUIRED" }), [], "reviews", "review_required", [0, 1, 1]],
  ["conflict", () => pullRequest(101, { mergeable: "CONFLICTING", mergeStateStatus: "DIRTY" }), [], "conflicts", "conflicting", [0, 1, 1]],
  ["inaccessible", () => null, [], "queryIntegrity", "access_denied", [1, 1, 1]],
  ["truncated", () => pullRequest(101, { reviewThreads: connection([], true) }), [], "queryIntegrity", "truncated", [1, 1, 1]],
  ["cursor loop", () => pullRequest(101, { reviewThreads: connection([], true, "next") }), [], "queryIntegrity", "cursor_inconsistent", [1, 1, 1]],
  ["queued", () => pullRequest(101, { mergeQueueEntry: { state: "QUEUED", position: 1 } }), [], "queue", "queued", [0, 0, 1]],
  ["closed", () => pullRequest(101, { state: "CLOSED" }), [], "merge", "closed_unmerged", [1, 1, 1]],
  ["wrong destination", () => pullRequest(101, { ...mergedFields, baseRefName: "other" }), ["--expected-base-ref", "101:main"],
    "merge", "merged_wrong_destination", [1, 1, 1]],
  ["merged", () => pullRequest(101, mergedFields), [], "merge", "merged_expected", [0, 0, 0]],
];

test("AC-22.1 all three conditions distinguish independent states and terminal failures", async () => {
  for (const [name, fixture, flags, key, value, codes] of states) {
    for (const [index, until] of ["checks", "ready", "merged"].entries()) {
      const result = await observeFixtures(fixture, [...flags, ...watchArgs(until), "--timeout", "1"]);
      assert.equal(result.report.members?.[0]?.[key], value, `${name} / ${until}`);
      assert.equal(exit(result), codes[index], `${name} / ${until}`);
      if (until === "checks" && ["failing", "skipped_unproven", "unknown"].includes(value) && key === "ci") {
        assert.equal(result.report.conditionMet, true);
        assert.equal(result.report.checksGreen, false);
      }
    }
  }
  const closed = await observeFixtures(() => pullRequest(101, { state: "CLOSED" }));
  assert.equal(exit(closed), 1);
  assert.equal(closed.report.stopReason, "closed_unmerged");
  assert.equal(closed.report.conditionMet, null);
  const denied = (await runCli(inspectArgs, { ghRunner: () => { throw new Error("HTTP 403"); } })) as WatchCliResult;
  assert.equal(denied.report.stopReason, "access_denied");
});

test("AC-22.1 paginates threads, labels and head checks independently", async () => {
  const result = await observeFixtures((number, calls, args) => {
    const first = calls === 1;
    const pr = pullRequest(number, {
      reviewThreads: first ? connection([{ isResolved: true }], true, "thread") : connection([{ isResolved: false }]),
      labels: first ? connection([], true, "label") : connection([{ name: "automerge" }]),
    }) as { commits: { nodes: Array<{ commit: { statusCheckRollup: { contexts: unknown } } }> } };
    const firstCommit = pr.commits.nodes[0];
    assert.ok(firstCommit);
    const rollup = firstCommit.commit.statusCheckRollup;
    rollup.contexts = first ? connection([check()], true, "check") :
      connection([{ __typename: "StatusContext", context: "legacy", state: "SUCCESS", isRequired: true }]);
    if (!first) {
      for (const pair of ["threads=thread", "labels=label", "checks=check"]) assert.ok(args.includes(pair));
    }
    return pr;
  }, ["--required-check", "101:legacy"]);
  assert.equal(exit(result), 0);
  assert.equal(result.calls.length, 2);
  assert.equal(result.report.members?.[0]?.ci, "green");
  assert.equal(result.report.members?.[0]?.discussions, "blocking");
  assert.deepEqual(result.report.members?.[0]?.automation, ["automerge"]);
});

test("AC-23.1 scope, hazards, Ready, pre-merge and post-merge gates", () => {
  const input = delivery([101]);
  const [pr] = input.prs;
  assert.ok(pr && input.grants[101]);
  const evaluate = (transition: string) => assess({ input, transition });
  input.automation.triggerWorkflows.push(hazard());
  assert.deepEqual(evaluate("ready").perPr[0]?.errors, ["automation_hazard:ready_for_review automerge"]);
  assert.ok(input.automation.triggerWorkflows[0]);
  Object.assign(input.automation.triggerWorkflows[0], { neutralized: true, neutralizationAuthorized: true });
  assert.equal(evaluate("ready").ok, false);
  input.automation.triggerWorkflows[0].recheckConfirmed = true;
  assert.equal(evaluate("ready").ok, true);
  pr.dependencies = [999];
  assert.ok(evaluate("ready").errors.includes("unexpected_dependency:101"));
  pr.dependencies = [];
  const automation = input.automation as Partial<typeof input.automation>;
  delete automation.activeMergeQueues;
  assert.equal(evaluate("ready").ok, false);
  input.automation.activeMergeQueues = [];
  pr.snapshot.discussions = "blocking";
  assert.equal(evaluate("ready").ok, false);
  pr.snapshot.discussions = "resolved";
  pr.snapshot.draft = false;
  assert.equal(evaluate("merge").ok, false);
  input.grants[101].mergeAuthorized = true;
  input.grants[101].authorizedDestination.repo = "other/repo";
  assert.equal(evaluate("merge").ok, false);
  input.grants[101].authorizedDestination.repo = repo;
  assert.equal(evaluate("merge").ok, true);
  const prRec = pr as unknown as Record<string, unknown>;
  markMerged(prRec);
  (prRec.postMergeReadback as { mergeCommitOid: string }).mergeCommitOid = base;
  assert.equal(evaluate("merge").ok, false);
  (prRec.postMergeReadback as { mergeCommitOid: string }).mergeCommitOid = commit;
  pr.postIntegrationVerified = false;
  assert.equal(evaluate("merge").ok, false);
  pr.postIntegrationVerified = true;
  assert.equal(evaluate("merge").groupDecision.objectiveClosed, true);
});

test("AC-23.1 transition inputs are checked before reading", async () => withDirectory(async (root) => {
  const project = join(root, "project");
  mkdirSync(project);
  const original = join(project, "valid.json");
  writeFileSync(original, JSON.stringify(delivery([101])));
  const args = ["assess-transition", "--transition", "ready", "--root", project, "--input"];
  assert.equal(exit((await runCli([...args, "valid.json"])) as WatchCliResult), 0);
  symlinkSync(project, join(root, "root-link"));
  symlinkSync(project, join(project, "parent-link"));
  symlinkSync(original, join(project, "file-link"));
  linkSync(original, join(project, "hardlink"));
  mkdirSync(join(project, "directory"));
  writeFileSync(join(project, "malformed.json"), "{");
  for (const badPath of [original, "./valid.json", "../valid.json", "parent-link/valid.json", "file-link", "hardlink",
    "directory", "valid.json", "invalid\\path", "malformed.json"]) {
    assert.equal(exit((await runCli([...args, badPath])) as WatchCliResult), 1, badPath);
  }
  const linkedRoot = [...args, "valid.json"];
  linkedRoot[linkedRoot.indexOf(project)] = join(root, "root-link") + "/";
  assert.equal(exit((await runCli(linkedRoot)) as WatchCliResult), 1);
}));

test("Node 26 and Bun 1.5.0 CLI output and exit parity for all verdicts", { timeout: 60000 }, async () => withDirectory((root) => {
  const bin = join(root, "bin");
  const env = { ...process.env, MIRAGE_GH_BIN: join(bin, "gh") };
  const input = delivery([101]);
  writeFileSync(join(root, "input.json"), JSON.stringify(input));
  const run = (runtime: string, args: readonly string[]) => {
    const child = spawnSync(runtime, [script, ...args], { cwd: root, env, encoding: "utf8", timeout: 5000 });
    assert.ifError(child.error);
    assert.equal(child.stderr, "");
    assert.notEqual(child.status, null);
    const report = JSON.parse(child.stdout) as {
      command?: string;
      elapsedSeconds?: number;
      members?: Array<Record<string, unknown>>;
    };
    if (report.command === "inspect" && Object.hasOwn(report, "elapsedSeconds")) {
      assert.ok((report.elapsedSeconds ?? -1) >= 0);
      delete report.elapsedSeconds;
    }
    return { status: child.status, report };
  };
  for (const [name, fixture, flags, key, value] of states) {
    installFakeGh(bin, { 101: fixture() });
    const args = [...inspectArgs, ...flags];
    const node = run("node", args);
    assert.equal(node.report.members?.[0]?.[key], value, name);
    assert.deepEqual(run("bun", args), node, name);
  }
  const untilCases: Array<readonly [string, unknown, number]> = [
    ["checks", pullRequest(101, {}, [check("FAILURE")]), 1],
    ["ready", pullRequest(101), 0],
    ["merged", pullRequest(101, mergedFields), 0],
  ];
  for (const [until, fixture, status] of untilCases) {
    installFakeGh(bin, { 101: fixture });
    const args = [...inspectArgs, ...watchArgs(until), "--timeout", "3"];
    const node = run("node", args);
    assert.equal(node.status, status);
    assert.deepEqual(run("bun", args), node);
  }
  const cliExitCases: Array<readonly [readonly string[], number]> = [
    [["assess-transition", "--input", "input.json", "--transition", "ready"], 0],
    [["assess-transition", "--input", "input.json", "--transition", "merge"], 1],
    [["assess-transition", "--input", "input.json", "--transition", "ready", "--target-pr", "999"], 1],
    [[...inspectArgs, "--until", "ready"], 2],
    [[...inspectArgs, "--watch"], 2],
    [[...inspectArgs, "--dep", "101:999"], 2],
    [[...inspectArgs, "--timeout", "0"], 2],
    [[...inspectArgs, "--request-timeout", "-1"], 2],
    [[...inspectArgs, "--max-retries", "-1"], 2],
    [["inspect", "--repo", "github.example/owner/name", "--pr", "101"], 2],
    [["inspect", "--repo", repo, "--pr", "0"], 2],
  ];
  for (const [args, status] of cliExitCases) {
    const node = run("node", args);
    assert.equal(node.status, status);
    assert.deepEqual(run("bun", args), node);
  }
}));

test("W1-01: watch-pr assess-transition rejects POSIX FIFO input without hanging", () => withDirectory(async (root) => {
  const fifoPath = join(root, "input.fifo");
  const mk = spawnSync("mkfifo", [fifoPath]);
  if (mk.status === 0) {
    const out = await runCli(["assess-transition", "--root", root, "--input", "input.fifo", "--transition", "ready"]);
    assert.equal(out.report.ok, false);
    assert.deepEqual(out.report.errors, ["input_confinement_failed"]);
  }
}));
