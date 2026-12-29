#!/usr/bin/env node

import { execFile } from "node:child_process";
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

interface Clock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

type GhRunner = (args: string[], opts: { timeoutMs: number }) => Promise<unknown>;

interface InspectInjections {
  clock?: Clock;
  ghRunner?: GhRunner;
}

interface PageState {
  done: boolean;
  cursor: string | null;
  seen: Set<string>;
  nodes: Record<string, unknown>[];
}

interface ExpectedRef {
  headRefOid?: string;
  baseRefOid?: string;
  baseRefName?: string;
}

interface InspectOptions {
  repo: string;
  prs: number[];
  watch?: boolean;
  until?: string | null;
  interval?: number;
  timeout?: number;
  requestTimeout?: number;
  maxRetries?: number;
  requiredChecks?: Map<number, Set<string>>;
  skippedAllowed?: Map<number, Set<string>>;
  expected?: Map<number, ExpectedRef>;
  dependencies?: Map<number, number[]>;
}

interface MemberRecord {
  number: number;
  repo: string;
  ci: string;
  draft: boolean | null;
  reviews: string;
  conflicts: string;
  discussions: string;
  dependencies: string;
  queue: string;
  merge: string;
  automation: string[];
  drift: string;
  queryIntegrity: string;
  headRefOid?: string;
  baseRefOid?: string;
  baseRefName?: string;
  headRefName?: string;
  headRepository?: string | null;
  url?: string;
  mergeCommitOid?: string | null;
  blockingThreads?: number;
}

interface AutomationHazard {
  kind: string;
  name: string;
  prs: number[];
}

interface CriterionError {
  id: string | null;
  reason: string;
  prs?: number[];
}

interface PrDecision {
  number: number;
  ok: boolean;
  drift: string;
  dependencies: string;
  checksDueNow: { localProofComplete: boolean; checksGreen: boolean };
  postDraftChecks: string[];
  recommendation: string | null;
  errors: string[];
}

const defaults = { interval: 60, timeout: 1800, requestTimeout: 30, maxRetries: 3 };
const clockDefaults: Clock = { now: () => performance.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2147483647;
const isOid = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{40}$/i.test(value);
const isRepo = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(value) &&
  ![".", ".."].includes(value.split("/")[1] ?? "");
const sameRepo = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const allowedUntil = ["checks", "ready", "merged"];
const allowedTransitions = ["ready", "merge"];
const reviewStates: Record<string, string> = {
  APPROVED: "approved",
  REVIEW_REQUIRED: "review_required",
  CHANGES_REQUESTED: "changes_requested",
};
const ciStates = ["green", "pending", "failing", "missing", "unknown", "skipped_unproven", "not_observed_already_merged"];

class UsageError extends Error {}
class ReadError extends Error {
  kind: string;
  transient: boolean;
  constructor(kind: string, transient = false) {
    super(kind);
    this.kind = kind;
    this.transient = transient;
  }
}

function requireUsage(condition: unknown, message: string): asserts condition {
  if (!condition) throw new UsageError(message);
}

export function assertReadOnlyGh(args: string[]): void {
  const [command, endpoint, ...flags] = args;
  if (
    command === "pr" &&
    endpoint === "view" &&
    flags.length === 5 &&
    isNumber(Number(flags[0])) &&
    flags[1] === "--repo" &&
    isRepo(flags[2]) &&
    flags[3] === "--json" &&
    /^[a-zA-Z]+(?:,[a-zA-Z]+)*$/.test(flags[4] ?? "")
  ) {
    return;
  }
  if (command === "api" && endpoint === "graphql" && flags.length % 2 === 0) {
    const seen = new Set<string>();
    for (let i = 0; i < flags.length; i += 2) {
      const flag = flags[i] ?? "";
      const rawEntry = flags[i + 1] ?? "";
      const [key = "", ...parts] = rawEntry.split("=");
      const value = parts.join("=");
      const raw = ["-f", "--raw-field"].includes(flag);
      const typed = ["-F", "--field"].includes(flag);
      if (seen.has(key) || !value) throw new ReadError("unsafe_gh_command");
      if (key === "query" && raw && /^query\s/.test(value) && !/\bmutation\b/i.test(value)) {
        seen.add(key);
      } else if (
        (raw && ["owner", "repo", "threads", "labels", "checks"].includes(key)) ||
        (typed && key === "pr" && /^\d+$/.test(value))
      ) {
        seen.add(key);
      } else {
        throw new ReadError("unsafe_gh_command");
      }
    }
    if (seen.has("query")) return;
  }
  if (
    command === "api" &&
    endpoint !== undefined &&
    /^(?:\/?repos\/[\w.-]+\/[\w.-]+)(?:\/[\w.-]+)*$/.test(endpoint) &&
    (flags.length === 0 || (flags.length === 2 && ["-X", "--method"].includes(flags[0] ?? "") && flags[1] === "GET"))
  ) {
    return;
  }
  throw new ReadError("unsafe_gh_command");
}

function classifyRequestFailure(message: string, timedOut: boolean): ReadError {
  if (timedOut) return new ReadError("request_timeout", true);
  if (/HTTP (?:401|403|404)\b|\b(?:FORBIDDEN|UNAUTHORIZED|NOT_FOUND)\b|rate limit|resolve to a (?:repository|pullrequest)/i.test(message)) {
    return new ReadError("access_denied");
  }
  if (/HTTP (?:408|429|5\d\d)\b|ECONNRESET|ETIMEDOUT|connection (?:reset|refused)|i\/o timeout|temporary failure|unexpected EOF|TLS handshake timeout/i.test(message)) {
    return new ReadError("transient_error", true);
  }
  return new ReadError("query_error");
}

function runGh(args: string[], { timeoutMs }: { timeoutMs: number }): Promise<string> {
  return new Promise((res, reject) => {
    execFile(
      process.env.MIRAGE_GH_BIN || "gh",
      args,
      {
        env: {
          ...process.env,
          GH_HOST: "github.com",
          GH_PROMPT_DISABLED: "1",
          GH_NO_UPDATE_NOTIFIER: "1",
          GH_NO_EXTENSION_UPDATE_NOTIFIER: "1",
        },
        timeout: timeoutMs,
        killSignal: "SIGKILL",
        maxBuffer: 8 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        if (error) reject(classifyRequestFailure(`${error.code ?? ""} ${stderr} ${stdout}`, Boolean(error.killed)));
        else res(stdout);
      },
    );
  });
}

async function request(
  args: string[],
  {
    clock,
    deadline,
    ghRunner,
    requestTimeout,
    maxRetries,
  }: { clock: Clock; deadline: number; ghRunner: GhRunner; requestTimeout: number; maxRetries: number },
): Promise<Record<string, unknown>> {
  assertReadOnlyGh(args);
  for (let attempt = 0; ; attempt++) {
    const started = clock.now();
    const remaining = deadline - started;
    if (remaining <= 0) throw new ReadError("timeout");
    const timeoutMs = Math.max(1, Math.floor(Math.min(remaining, requestTimeout * 1000)));
    try {
      const raw = await ghRunner(args, { timeoutMs });
      if (clock.now() >= deadline) throw new ReadError("timeout");
      if (clock.now() - started > timeoutMs) throw new ReadError("request_timeout", true);
      const response: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (isObject(response) && Array.isArray(response.errors) && response.errors.length > 0) {
        throw classifyRequestFailure(JSON.stringify(response.errors), false);
      }
      if (!isObject(response) || !isObject(response.data)) throw new ReadError("query_error");
      return response.data;
    } catch (error) {
      if (clock.now() >= deadline) throw new ReadError("timeout");
      const code = isObject(error) && "code" in error ? String(error.code ?? "") : "";
      const msg = isObject(error) && "message" in error ? String(error.message ?? "") : "";
      const failure = error instanceof ReadError ? error : classifyRequestFailure(`${code} ${msg}`, false);
      if (!failure.transient || attempt >= maxRetries) throw failure;
    }
  }
}

const pageInfo = "pageInfo { hasNextPage endCursor }";
const connections: Record<string, string> = {
  threads: `reviewThreads(first: 50, after: $threads) { nodes { isResolved } ${pageInfo} }`,
  labels: `labels(first: 50, after: $labels) { nodes { name } ${pageInfo} }`,
  checks: `commits(last: 1) { nodes { commit { oid statusCheckRollup {
    contexts(first: 50, after: $checks) { ${pageInfo} nodes {
      __typename
      ... on CheckRun { name status conclusion isRequired(pullRequestNumber: $pr) }
      ... on StatusContext { context state isRequired(pullRequestNumber: $pr) }
    } }
  } } } }`,
};

function queryArgs(repo: string, number: number, pages: Record<string, PageState>): string[] {
  const [owner = "", name = ""] = repo.split("/");
  const active = Object.keys(connections).filter((key) => !pages[key]?.done);
  const variables = active.map((key) => "$" + key + ": String").join(", ");
  const query = `query WatchPullRequest($owner: String!, $repo: String!, $pr: Int!${variables ? ", " + variables : ""}) {
    repository(owner: $owner, name: $repo) { pullRequest(number: $pr) {
      number state isDraft url baseRefName baseRefOid headRefName headRefOid
      headRepository { nameWithOwner } baseRepository { nameWithOwner }
      mergeable mergeStateStatus reviewDecision mergedAt mergeCommit { oid }
      autoMergeRequest { enabledAt } mergeQueueEntry { state position }
      ${active.map((key) => connections[key] ?? "").join("\n")}
    } }
  }`;
  const args = ["api", "graphql", "-f", `query=${query}`, "-f", `owner=${owner}`, "-f", `repo=${name}`, "-F", `pr=${number}`];
  for (const key of active) {
    const cursor = pages[key]?.cursor;
    if (cursor !== null && cursor !== undefined) args.push("-f", `${key}=${cursor}`);
  }
  return args;
}

function appendPage(page: PageState, connection: unknown): void {
  if (
    !isObject(connection) ||
    !Array.isArray(connection.nodes) ||
    !isObject(connection.pageInfo) ||
    typeof connection.pageInfo.hasNextPage !== "boolean"
  ) {
    throw new ReadError("truncated");
  }
  for (const node of connection.nodes) {
    page.nodes.push(isObject(node) ? node : {});
  }
  if (!connection.pageInfo.hasNextPage) {
    page.done = true;
    return;
  }
  const cursor = connection.pageInfo.endCursor;
  if (!isText(cursor)) throw new ReadError("truncated");
  if (page.seen.has(cursor)) throw new ReadError("cursor_inconsistent");
  page.seen.add(cursor);
  page.cursor = cursor;
}

function detectDrift(
  observed: { headRefOid?: string; baseRefOid?: string; baseRefName?: string },
  expected: ExpectedRef | undefined,
): string {
  if (expected?.headRefOid && observed.headRefOid !== expected.headRefOid) return "head_changed";
  if (expected?.baseRefOid && observed.baseRefOid !== expected.baseRefOid) return "base_changed";
  if (expected?.baseRefName && observed.baseRefName !== expected.baseRefName) return "base_ref_changed";
  return "none";
}

function classifyMerge(pr: Record<string, unknown>, repo: string, expectedBase: string | undefined): string {
  const baseRepo = isObject(pr.baseRepository) && isText(pr.baseRepository.nameWithOwner) ? pr.baseRepository.nameWithOwner : "";
  const mergeCommit = isObject(pr.mergeCommit) ? pr.mergeCommit : null;
  if (pr.state === "MERGED" && isText(pr.mergedAt) && isOid(mergeCommit?.oid)) {
    return sameRepo(baseRepo, repo) && (!expectedBase || pr.baseRefName === expectedBase)
      ? "merged_expected"
      : "merged_wrong_destination";
  }
  if (pr.state === "CLOSED" && pr.mergedAt === null) return "closed_unmerged";
  if (pr.state === "OPEN" && pr.mergedAt === null && sameRepo(baseRepo, repo)) return "open";
  throw new ReadError("query_error");
}

function classifyCi(nodes: Record<string, unknown>[], required: Set<string>, skipped: Set<string>): string {
  const observed = new Set<string>();
  const states = new Set<string>();
  for (const check of nodes) {
    const name = check.__typename === "CheckRun" ? check.name : check.context;
    if (!isText(name) || typeof check.isRequired !== "boolean") {
      states.add("unknown");
      continue;
    }
    observed.add(name);
    let status: unknown;
    if (check.__typename === "CheckRun") {
      if (check.status === "COMPLETED") status = check.conclusion;
      else if (
        typeof check.status === "string" &&
        ["QUEUED", "IN_PROGRESS", "PENDING", "REQUESTED", "WAITING"].includes(check.status) &&
        check.conclusion === null
      ) {
        status = "PENDING";
      }
    } else if (check.__typename === "StatusContext") {
      status = check.state;
    }
    if (
      typeof status === "string" &&
      ["FAILURE", "ERROR", "TIMED_OUT", "ACTION_REQUIRED", "CANCELLED", "STALE", "STARTUP_FAILURE"].includes(status)
    ) {
      states.add("failing");
    } else if (status === "SUCCESS") {
      states.add("green");
    } else if (typeof status === "string" && ["EXPECTED", "PENDING"].includes(status)) {
      states.add("pending");
    } else if (typeof status === "string" && ["SKIPPED", "NEUTRAL"].includes(status)) {
      if (!skipped.has(name)) states.add("skipped_unproven");
      else states.add("green");
    } else {
      states.add("unknown");
    }
  }
  if (!observed.size || [...required].some((name) => !observed.has(name))) states.add("missing");
  return ["failing", "unknown", "pending", "skipped_unproven", "missing", "green"].find((state) => states.has(state)) ?? "unknown";
}

function checkMetadata(pr: unknown, number: number): asserts pr is Record<string, unknown> {
  if (pr === null) throw new ReadError("access_denied");
  if (
    !isObject(pr) ||
    pr.number !== number ||
    !isOid(pr.headRefOid) ||
    !isOid(pr.baseRefOid) ||
    !isText(pr.baseRefName) ||
    !isText(pr.headRefName) ||
    !isObject(pr.baseRepository) ||
    !isRepo(pr.baseRepository.nameWithOwner) ||
    !isText(pr.url) ||
    !isText(pr.mergeable) ||
    !isText(pr.mergeStateStatus) ||
    (pr.headRepository !== null && (!isObject(pr.headRepository) || !isRepo(pr.headRepository.nameWithOwner))) ||
    typeof pr.isDraft !== "boolean" ||
    !Object.hasOwn(pr, "reviewDecision") ||
    !Object.hasOwn(pr, "autoMergeRequest") ||
    !Object.hasOwn(pr, "mergeQueueEntry") ||
    !Object.hasOwn(pr, "headRepository") ||
    (pr.autoMergeRequest !== null && !isObject(pr.autoMergeRequest)) ||
    (pr.mergeQueueEntry !== null &&
      (!isObject(pr.mergeQueueEntry) || !isText(pr.mergeQueueEntry.state) || !Number.isInteger(pr.mergeQueueEntry.position)))
  ) {
    throw new ReadError("query_error");
  }
}

async function readMember(
  repo: string,
  number: number,
  options: { requiredChecks: Map<number, Set<string>>; skippedAllowed: Map<number, Set<string>> },
  expected: ExpectedRef | undefined,
  baseline: ExpectedRef | undefined,
  reader: { clock: Clock; deadline: number; ghRunner: GhRunner; requestTimeout: number; maxRetries: number },
): Promise<MemberRecord> {
  const member: MemberRecord = {
    number,
    repo,
    ci: "unknown",
    draft: null,
    reviews: "unknown",
    conflicts: "unknown",
    discussions: "unknown",
    dependencies: "unknown",
    queue: "unknown",
    merge: "unknown",
    automation: [],
    drift: "none",
    queryIntegrity: "ok",
  };
  const threadsPage: PageState = { done: false, cursor: null, seen: new Set(), nodes: [] };
  const labelsPage: PageState = { done: false, cursor: null, seen: new Set(), nodes: [] };
  const checksPage: PageState = { done: false, cursor: null, seen: new Set(), nodes: [] };
  const pages: Record<string, PageState> = { threads: threadsPage, labels: labelsPage, checks: checksPage };
  try {
    let firstPage: ExpectedRef | undefined;
    for (let page = 0; page < 100; page++) {
      const data = await request(queryArgs(repo, number, pages), reader);
      if (data.repository === null) throw new ReadError("access_denied");
      const pr = isObject(data.repository) ? data.repository.pullRequest : undefined;
      checkMetadata(pr, number);
      const headRefOid = pr.headRefOid as string;
      const baseRefOid = pr.baseRefOid as string;
      const baseRefName = pr.baseRefName as string;
      const headRefName = pr.headRefName as string;
      const headRepository = isObject(pr.headRepository) && isText(pr.headRepository.nameWithOwner)
        ? pr.headRepository.nameWithOwner
        : null;
      const mergeCommitOid = isObject(pr.mergeCommit) && isText(pr.mergeCommit.oid) ? pr.mergeCommit.oid : null;
      const merge = classifyMerge(pr, repo, expected?.baseRefName ?? baseline?.baseRefName);
      Object.assign(member, {
        headRefOid,
        baseRefOid,
        baseRefName,
        headRefName,
        headRepository,
        url: pr.url as string,
        mergeCommitOid,
        draft: pr.isDraft as boolean,
        merge,
        queue: merge === "open" && pr.mergeQueueEntry !== null ? "queued" : "none",
      });
      const currentRef: ExpectedRef = { headRefOid, baseRefOid, baseRefName };
      member.drift =
        [expected, baseline, firstPage].map((ref) => detectDrift(currentRef, ref)).find((d) => d !== "none") ?? "none";
      if (member.drift !== "none" || ["closed_unmerged", "merged_wrong_destination"].includes(merge)) return member;
      if (merge === "merged_expected") {
        member.ci = "not_observed_already_merged";
        member.reviews = "not_observed_already_merged";
        return member;
      }
      firstPage ??= currentRef;
      if (!threadsPage.done) appendPage(threadsPage, pr.reviewThreads);
      if (!labelsPage.done) appendPage(labelsPage, pr.labels);
      if (!checksPage.done) {
        const commitsNode = isObject(pr.commits) && Array.isArray(pr.commits.nodes) ? pr.commits.nodes[0] : undefined;
        const commit = isObject(commitsNode) && isObject(commitsNode.commit) ? commitsNode.commit : undefined;
        if (commit?.oid !== headRefOid || !Object.hasOwn(commit, "statusCheckRollup")) {
          throw new ReadError("query_error");
        }
        if (commit.statusCheckRollup === null && checksPage.cursor === null) {
          checksPage.done = true;
        } else {
          appendPage(checksPage, isObject(commit.statusCheckRollup) ? commit.statusCheckRollup.contexts : undefined);
        }
      }
      if (!Object.values(pages).every((connection) => connection.done)) continue;
      if (
        threadsPage.nodes.some((thread) => typeof thread.isResolved !== "boolean") ||
        labelsPage.nodes.some((label) => !isText(label.name))
      ) {
        throw new ReadError("query_error");
      }
      member.blockingThreads = threadsPage.nodes.filter((thread) => !thread.isResolved).length;
      member.discussions = member.blockingThreads ? "blocking" : "resolved";
      member.conflicts =
        pr.mergeable === "CONFLICTING" || pr.mergeStateStatus === "DIRTY"
          ? "conflicting"
          : pr.mergeable === "MERGEABLE" &&
              typeof pr.mergeStateStatus === "string" &&
              ["BEHIND", "BLOCKED", "CLEAN", "DRAFT", "HAS_HOOKS", "UNSTABLE"].includes(pr.mergeStateStatus)
            ? "clean"
            : "unknown";
      member.reviews =
        pr.reviewDecision === null || pr.reviewDecision === ""
          ? "not_required"
          : typeof pr.reviewDecision === "string" && Object.hasOwn(reviewStates, pr.reviewDecision)
            ? (reviewStates[pr.reviewDecision] ?? "unknown")
            : "unknown";
      member.ci = classifyCi(
        checksPage.nodes,
        options.requiredChecks.get(number) ?? new Set(),
        options.skippedAllowed.get(number) ?? new Set(),
      );
      member.automation = [
        ...(pr.autoMergeRequest === null ? [] : ["auto_merge_request"]),
        ...(member.queue === "queued" ? ["merge_queue"] : []),
        ...labelsPage.nodes
          .filter((label) => typeof label.name === "string" && /^(?:auto[-_ ]?merge|merge[-_ ]?when[-_ ]?ready)$/i.test(label.name))
          .map((label) => label.name as string),
      ];
      return member;
    }
    throw new ReadError("truncated");
  } catch (error) {
    member.queryIntegrity = error instanceof ReadError ? error.kind : "query_error";
    return member;
  }
}

function technicalReady(member: MemberRecord): boolean {
  return (
    member.draft === false &&
    member.ci === "green" &&
    ["approved", "not_required"].includes(member.reviews) &&
    member.discussions === "resolved" &&
    member.conflicts === "clean" &&
    member.dependencies === "satisfied" &&
    member.drift === "none" &&
    member.queryIntegrity === "ok" &&
    member.merge === "open"
  );
}

function merged(member: MemberRecord): boolean {
  return member.merge === "merged_expected" && member.drift === "none" && member.queryIntegrity === "ok";
}

function findCycle(graph: Map<number, number[]>): boolean {
  const active = new Set<number>();
  const finished = new Set<number>();
  function visit(number: number): boolean {
    if (active.has(number)) return true;
    if (finished.has(number)) return false;
    active.add(number);
    if ((graph.get(number) ?? []).some(visit)) return true;
    active.delete(number);
    finished.add(number);
    return false;
  }
  return [...graph.keys()].some(visit);
}

export async function inspect(
  options: InspectOptions,
  { clock = clockDefaults, ghRunner = runGh }: InspectInjections = {},
): Promise<Record<string, unknown> & { ok: boolean }> {
  const settings = {
    ...defaults,
    requiredChecks: new Map<number, Set<string>>(),
    skippedAllowed: new Map<number, Set<string>>(),
    expected: new Map<number, ExpectedRef>(),
    dependencies: new Map<number, number[]>(),
    watch: false,
    until: null as string | null,
    ...options,
  };
  const { repo, prs, watch, until, interval, timeout, requestTimeout, maxRetries, expected, dependencies } = settings;
  requireUsage(
    isRepo(repo) && Array.isArray(prs) && prs.length > 0 && prs.every(isNumber) && new Set(prs).size === prs.length,
    "Provide an explicit repository and distinct PR numbers",
  );
  requireUsage(
    watch ? until !== null && allowedUntil.includes(until) : until === null,
    "--watch and --until checks|ready|merged must be used together",
  );
  const started = clock.now();
  const deadline = watch ? started + timeout * 1000 : Infinity;
  const baseline = new Map<number, MemberRecord>();
  let polls = 0;
  let members: MemberRecord[] = [];
  let conditionMet: boolean | null = watch ? false : null;
  let stopReason: string | undefined;
  let ok = false;

  while (!stopReason) {
    polls++;
    members = [];
    for (const number of prs) {
      const member = await readMember(repo, number, settings, expected.get(number), baseline.get(number), {
        clock,
        deadline,
        ghRunner,
        requestTimeout,
        maxRetries,
      });
      members.push(member);
      if (member.queryIntegrity === "ok" && member.drift === "none" && !baseline.has(number)) baseline.set(number, member);
    }
    const byNumber = new Map(members.map((member) => [member.number, member]));
    for (const member of members) {
      const parents = dependencies.get(member.number) ?? [];
      member.dependencies = parents.every((number) => {
        const parent = byNumber.get(number);
        return parent !== undefined && merged(parent) && parent.baseRefName === member.baseRefName;
      })
        ? "satisfied"
        : "blocked";
    }
    const fatal = members.find(
      (member) =>
        member.queryIntegrity !== "ok" ||
        member.drift !== "none" ||
        ["merged_wrong_destination", "closed_unmerged"].includes(member.merge),
    );
    if (fatal) {
      stopReason =
        fatal.queryIntegrity !== "ok"
          ? fatal.queryIntegrity
          : ["merged_wrong_destination", "closed_unmerged"].includes(fatal.merge)
            ? fatal.merge
            : fatal.drift;
    } else if (!watch) {
      stopReason = "one_shot";
      ok = true;
    } else if (until === "checks" && members.some((member) => ["failing", "skipped_unproven", "unknown"].includes(member.ci))) {
      stopReason = "checks_failed";
      conditionMet = true;
    } else if (
      until === "ready" &&
      members.some((member) => member.ci === "failing" || member.conflicts === "conflicting" || member.reviews === "changes_requested")
    ) {
      stopReason = "incompatible_state";
    } else {
      conditionMet = members.every(
        (member) =>
          merged(member) || (until === "checks" && member.ci === "green") || (until === "ready" && technicalReady(member)),
      );
      if (conditionMet) {
        stopReason = "condition_met";
        ok = true;
      } else {
        const remaining = deadline - clock.now();
        if (remaining > 0) await clock.sleep(Math.min(interval * 1000, remaining));
        if (clock.now() >= deadline) stopReason = "timeout";
      }
    }
  }
  return {
    ok,
    command: "inspect",
    repo,
    watched: watch,
    until,
    polls,
    elapsedSeconds: (clock.now() - started) / 1000,
    pollingEnded: true,
    conditionMet,
    checksGreen: members.every((member) => merged(member) || (member.ci === "green" && member.queryIntegrity === "ok" && member.drift === "none")),
    technicallyReady: members.every((member) => merged(member) || technicalReady(member)),
    mergedAtDestination: members.every(merged),
    humanConsentRequired: true,
    stopReason,
    members,
    errors: ok ? [] : [stopReason],
  };
}

const automationKinds = ["scheduledMerges", "activeMergeQueues", "renovateAutoMergeRules", "triggerWorkflows"];
const prFlags = ["parentSafeStandalone", "localProofComplete", "checksDueNowGreen", "postIntegrationVerified"];
const grantFlags = ["specApproved", "implementationAuthorized", "readyAuthorized", "mergeAuthorized", "draftRestoreAuthorized"];
const booleans = (record: Record<string, unknown>, keys: string[]): boolean => keys.every((key) => typeof record[key] === "boolean");
const scopedNumbers = (scope: unknown, known: Map<number, Record<string, unknown>>): scope is number[] =>
  Array.isArray(scope) && scope.every((n) => typeof n === "number" && known.has(n)) && new Set(scope).size === scope.length;

function validSnapshot(snapshot: unknown): snapshot is Record<string, unknown> {
  return (
    isObject(snapshot) &&
    typeof snapshot.draft === "boolean" &&
    typeof snapshot.ci === "string" &&
    ciStates.includes(snapshot.ci) &&
    typeof snapshot.reviews === "string" &&
    ["approved", "not_required", "review_required", "changes_requested", "unknown", "not_observed_already_merged"].includes(snapshot.reviews) &&
    typeof snapshot.discussions === "string" &&
    ["resolved", "blocking", "unknown"].includes(snapshot.discussions) &&
    typeof snapshot.conflicts === "string" &&
    ["clean", "conflicting", "unknown"].includes(snapshot.conflicts) &&
    typeof snapshot.queue === "string" &&
    ["none", "queued", "unknown"].includes(snapshot.queue) &&
    typeof snapshot.merge === "string" &&
    ["open", "merged_expected", "merged_wrong_destination", "closed_unmerged", "unknown"].includes(snapshot.merge) &&
    isText(snapshot.queryIntegrity)
  );
}

function validPr(pr: Record<string, unknown>): boolean {
  return (
    isRepo(pr.repo) &&
    ["baseRefName", "headRefName", "expectedBaseRefName"].every((key) => isText(pr[key])) &&
    ["baseRefOid", "headRefOid", "expectedBaseOid", "expectedHeadOid"].every((key) => isOid(pr[key])) &&
    validSnapshot(pr.snapshot) &&
    booleans(pr, prFlags) &&
    Array.isArray(pr.postDraftChecks) &&
    pr.postDraftChecks.every(isText)
  );
}

function validGrant(grant: unknown, byNumber: Map<number, Record<string, unknown>>, number: number): grant is Record<string, unknown> {
  return (
    isObject(grant) &&
    booleans(grant, grantFlags) &&
    isOid(grant.authorizedHeadOid) &&
    isOid(grant.authorizedBaseOid) &&
    isObject(grant.authorizedDestination) &&
    isRepo(grant.authorizedDestination.repo) &&
    isText(grant.authorizedDestination.baseRefName) &&
    scopedNumbers(grant.authorizedScope, byNumber) &&
    grant.authorizedScope.includes(number)
  );
}

function readAutomation(
  automation: unknown,
  byNumber: Map<number, Record<string, unknown>>,
  errors: string[],
): AutomationHazard[] {
  const hazards: AutomationHazard[] = [];
  const autoObj = isObject(automation) ? automation : null;
  for (const kind of automationKinds) {
    const entries = autoObj?.[kind];
    if (!Array.isArray(entries)) {
      errors.push(`incomplete_automation_inventory:${kind}`);
      continue;
    }
    for (const item of entries) {
      if (
        !isObject(item) ||
        !isText(item.name) ||
        !booleans(item, ["neutralized", "neutralizationAuthorized", "recheckConfirmed"]) ||
        (Object.hasOwn(item, "active") && typeof item.active !== "boolean") ||
        (Object.hasOwn(item, "prs") && (!scopedNumbers(item.prs, byNumber) || item.prs.length === 0))
      ) {
        errors.push(`invalid_automation_entry:${kind}`);
        continue;
      }
      if (item.active !== false && !(item.neutralized && item.neutralizationAuthorized && item.recheckConfirmed)) {
        hazards.push({ kind, name: item.name, prs: Array.isArray(item.prs) ? (item.prs as number[]) : [...byNumber.keys()] });
      }
    }
  }
  return hazards;
}

function readCriteria(criteria: unknown, byNumber: Map<number, Record<string, unknown>>): CriterionError[] {
  if (!Array.isArray(criteria)) return [{ id: null, reason: "invalid_criteria" }];
  const failures: CriterionError[] = [];
  const owners = new Map<string, number>();
  for (const criterion of criteria) {
    const obj = isObject(criterion) ? criterion : {};
    const id = obj.id;
    const primaryPr = obj.primaryPr;
    const deferredToPr = obj.deferredToPr;
    if (!isText(id) || typeof primaryPr !== "number" || !byNumber.has(primaryPr)) {
      failures.push({ id: typeof id === "string" ? id : null, reason: "missing_primary_owner" });
      continue;
    }
    const existingOwner = owners.get(id);
    if (existingOwner !== undefined) {
      failures.push({ id, reason: "duplicate_primary_owner", prs: [existingOwner, primaryPr] });
    } else {
      owners.set(id, primaryPr);
    }
    const primaryRecord = byNumber.get(primaryPr);
    if (
      deferredToPr !== undefined &&
      (typeof deferredToPr !== "number" ||
        !byNumber.has(deferredToPr) ||
        deferredToPr === primaryPr ||
        primaryRecord?.localProofComplete !== true)
    ) {
      failures.push({ id, reason: "invalid_deferral", prs: [primaryPr] });
    }
  }
  return failures;
}

function confirmedMerge(pr: Record<string, unknown> | undefined): boolean {
  if (!pr) return false;
  const snapshot = isObject(pr.snapshot) ? pr.snapshot : null;
  const readback = isObject(pr.postMergeReadback) ? pr.postMergeReadback : null;
  return (
    snapshot?.merge === "merged_expected" &&
    readback?.verified === true &&
    isRepo(readback.repo) &&
    isRepo(pr.repo) &&
    sameRepo(pr.repo, readback.repo) &&
    readback.baseRefName === pr.baseRefName &&
    isOid(readback.mergeCommitOid) &&
    readback.mergeCommitOid === snapshot.mergeCommitOid
  );
}

export function assessTransition({
  input,
  transition,
  targetPr,
}: {
  input?: unknown;
  transition: string;
  targetPr?: number | undefined;
}): Record<string, unknown> & { ok: boolean; errors: string[] } {
  const result = {
    ok: false,
    command: "assess-transition",
    transition,
    humanConsentRequired: true,
    perPr: [] as PrDecision[],
    groupDecision: { transitionsAllowed: false, postIntegrationVerified: false, objectiveClosed: false },
    automationHazards: [] as AutomationHazard[],
    criterionErrors: [] as CriterionError[],
    errors: [] as string[],
  };
  if (
    !isObject(input) ||
    !Array.isArray(input.prs) ||
    input.prs.length === 0 ||
    !isObject(input.grants) ||
    !allowedTransitions.includes(transition)
  ) {
    result.errors.push("invalid_transition_input");
    return result;
  }

  const byNumber = new Map<number, Record<string, unknown>>();
  for (const rawPr of input.prs) {
    if (!isObject(rawPr) || !isNumber(rawPr.number) || byNumber.has(rawPr.number)) {
      result.errors.push("invalid_or_duplicate_pr_number");
      return result;
    }
    byNumber.set(rawPr.number, rawPr);
  }
  if (targetPr !== undefined && !byNumber.has(targetPr)) result.errors.push("target_outside_scope");

  const graph = new Map<number, number[]>();
  for (const [number, pr] of byNumber) {
    if (!scopedNumbers(pr.dependencies, byNumber)) result.errors.push(`unexpected_dependency:${number}`);
    else graph.set(number, pr.dependencies);
  }
  if (findCycle(graph)) result.errors.push("dependency_cycle");

  result.automationHazards = readAutomation(input.automation, byNumber, result.errors);
  result.criterionErrors = readCriteria(input.criteria, byNumber);

  const grants = input.grants;
  const prsList = input.prs as Record<string, unknown>[];
  const decisions = new Map<number, PrDecision>();

  function evaluate(number: number): PrDecision {
    const existing = decisions.get(number);
    if (existing) return existing;
    const pr = byNumber.get(number) as Record<string, unknown>;
    const grant = grants[String(number)];
    const decision: PrDecision = {
      number,
      ok: false,
      drift: "none",
      dependencies: "blocked",
      checksDueNow: {
        localProofComplete: pr.localProofComplete === true,
        checksGreen: pr.checksDueNowGreen === true,
      },
      postDraftChecks: Array.isArray(pr.postDraftChecks) ? (pr.postDraftChecks as string[]) : [],
      recommendation: null,
      errors: [],
    };
    decisions.set(number, decision);

    if (!validPr(pr)) {
      decision.errors.push("invalid_pr_evidence");
      return decision;
    }
    const grantValid = validGrant(grant, byNumber, number);
    if (!grantValid) decision.errors.push("missing_or_invalid_grant");
    const validGrantObj = grantValid ? grant : null;
    const destObj = validGrantObj && isObject(validGrantObj.authorizedDestination) ? validGrantObj.authorizedDestination : null;
    const scope = validGrantObj && Array.isArray(validGrantObj.authorizedScope) ? (validGrantObj.authorizedScope as number[]) : [];
    const snapshot = pr.snapshot as Record<string, unknown>;
    decision.drift = detectDrift(
      { headRefOid: pr.headRefOid as string, baseRefOid: pr.baseRefOid as string, baseRefName: pr.baseRefName as string },
      {
        headRefOid: pr.expectedHeadOid as string,
        baseRefOid: pr.expectedBaseOid as string,
        baseRefName: pr.expectedBaseRefName as string,
      },
    );
    if (decision.drift === "none" && scope.length && validGrantObj && destObj) {
      decision.drift = detectDrift(
        { headRefOid: pr.headRefOid as string, baseRefOid: pr.baseRefOid as string, baseRefName: pr.baseRefName as string },
        {
          headRefOid: validGrantObj.authorizedHeadOid as string,
          baseRefOid: validGrantObj.authorizedBaseOid as string,
          baseRefName: destObj.baseRefName as string,
        },
      );
    }
    if (decision.drift !== "none") {
      decision.errors.push(decision.drift);
      decision.checksDueNow = { localProofComplete: false, checksGreen: false };
      if (snapshot.draft === false && snapshot.merge === "open") {
        decision.recommendation =
          scope.length &&
          validGrantObj?.draftRestoreAuthorized === true &&
          destObj &&
          sameRepo(pr.repo as string, destObj.repo as string)
            ? "restore_draft"
            : "blocked_draft_restore_unauthorized";
      }
    }

    const parents = graph.get(number) ?? [];
    const missingScope = [...parents];
    const seen = new Set<number>();
    while (missingScope.length) {
      const parent = missingScope.pop();
      if (parent === undefined || seen.has(parent)) continue;
      seen.add(parent);
      if (!scope.includes(parent)) decision.errors.push(`unexpected_dependency:${parent}`);
      missingScope.push(...(graph.get(parent) ?? []));
    }
    let parentsReady = graph.has(number) && !result.errors.includes("dependency_cycle");
    if (parentsReady) {
      for (const parentNumber of parents) {
        const parent = byNumber.get(parentNumber);
        if (!parent) {
          parentsReady = false;
          continue;
        }
        const parentVerdict = evaluate(parentNumber);
        const parentSnap = isObject(parent.snapshot) ? parent.snapshot : null;
        const integrated = parentSnap?.merge === "merged_expected";
        const baseMatches =
          isRepo(parent.repo) &&
          sameRepo(pr.repo as string, parent.repo) &&
          (integrated
            ? pr.baseRefName === parent.baseRefName
            : pr.baseRefName === parent.headRefName && pr.baseRefOid === parent.headRefOid);
        parentsReady &&= parentVerdict.ok && parent.parentSafeStandalone === true && integrated && baseMatches;
        if (!baseMatches) decision.errors.push(`dependency_base_mismatch:${parentNumber}`);
      }
    }
    decision.dependencies =
      parents.length && ["base_changed", "base_ref_changed"].includes(decision.drift)
        ? "base_drifted"
        : parentsReady
          ? "satisfied"
          : "blocked";
    if (decision.dependencies !== "satisfied") decision.errors.push("dependency_blocked");

    for (const error of result.criterionErrors) {
      if (error.prs?.includes(number)) decision.errors.push(`${error.reason}:${error.id}`);
    }
    for (const hazard of result.automationHazards) {
      if (hazard.prs.includes(number)) decision.errors.push(`automation_hazard:${hazard.name}`);
    }
    if (
      snapshot.queue !== "none" ||
      (Object.hasOwn(snapshot, "automation") && (!Array.isArray(snapshot.automation) || snapshot.automation.length > 0))
    ) {
      decision.errors.push("snapshot_automation_hazard");
    }
    if (
      !scope.length ||
      validGrantObj?.specApproved !== true ||
      validGrantObj?.implementationAuthorized !== true ||
      !destObj ||
      !sameRepo(pr.repo as string, destObj.repo as string)
    ) {
      decision.errors.push("scope_not_authorized");
    }
    if (!pr.localProofComplete) decision.errors.push("local_proof_incomplete");
    if (!pr.checksDueNowGreen) decision.errors.push("checks_due_now_not_green");
    if (!pr.parentSafeStandalone && prsList.some((other) => graph.get(other.number as number)?.includes(number))) {
      decision.errors.push("parent_not_safe_standalone");
    }
    if (snapshot.queryIntegrity !== "ok") decision.errors.push("query_integrity_failed");

    if (snapshot.merge === "merged_expected") {
      if (validGrantObj?.mergeAuthorized !== true || snapshot.draft || !confirmedMerge(pr)) {
        decision.errors.push("post_merge_readback_failed");
      }
      if (!pr.postIntegrationVerified) decision.errors.push("post_integration_unverified");
    } else {
      if (snapshot.merge !== "open") decision.errors.push("incompatible_merge_state");
      if (Object.hasOwn(pr, "postMergeReadback")) decision.errors.push("unexpected_post_merge_readback");
      if (snapshot.discussions !== "resolved") decision.errors.push("blocking_discussions");
      if (snapshot.conflicts !== "clean") decision.errors.push("conflicts_not_clean");
      if (transition === "ready") {
        if (validGrantObj?.readyAuthorized !== true) decision.errors.push("ready_not_authorized");
        if (
          snapshot.ci !== "green" &&
          !(
            snapshot.draft &&
            Array.isArray(pr.postDraftChecks) &&
            pr.postDraftChecks.length > 0 &&
            typeof snapshot.ci === "string" &&
            ["missing", "pending"].includes(snapshot.ci)
          )
        ) {
          decision.errors.push("ci_not_ready");
        }
        if (typeof snapshot.reviews === "string" && ["changes_requested", "unknown", "not_observed_already_merged"].includes(snapshot.reviews)) {
          decision.errors.push("review_blocked");
        }
      } else {
        if (validGrantObj?.mergeAuthorized !== true) decision.errors.push("merge_not_authorized");
        if (
          snapshot.draft ||
          snapshot.ci !== "green" ||
          typeof snapshot.reviews !== "string" ||
          !["approved", "not_required"].includes(snapshot.reviews)
        ) {
          decision.errors.push("not_technically_ready");
        }
      }
    }

    decision.ok = decision.errors.length === 0;
    return decision;
  }

  result.perPr = [...byNumber.keys()].map(evaluate);
  const postIntegrationVerified = prsList.every((pr) => pr.postIntegrationVerified === true);
  const globalCriteria = result.criterionErrors.some((error) => !error.prs);
  const validGroup = !result.errors.length && !result.criterionErrors.length;
  result.groupDecision = {
    transitionsAllowed: validGroup && result.perPr.every((pr) => pr.ok),
    postIntegrationVerified,
    objectiveClosed:
      validGroup && postIntegrationVerified && result.perPr.every((pr) => pr.ok && confirmedMerge(byNumber.get(pr.number))),
  };
  result.ok =
    !result.errors.length &&
    !globalCriteria &&
    (targetPr === undefined ? result.groupDecision.transitionsAllowed : decisions.get(targetPr)?.ok === true);
  return result;
}

function readTransitionInput(root: string, inputPath: string): unknown {
  const segments = inputPath.split("/");
  if (isAbsolute(inputPath) || /[\\\0]/.test(inputPath) || segments.some((segment) => ["", ".", ".."].includes(segment))) {
    throw new Error("input_confinement_failed");
  }
  if (!lstatSync(resolve(root)).isDirectory()) throw new Error("input_confinement_failed");
  const canonicalRoot = realpathSync(root);
  let current = canonicalRoot;
  for (const segment of segments.slice(0, -1)) {
    current = join(current, segment);
    if (!lstatSync(current).isDirectory()) throw new Error("input_confinement_failed");
  }
  const lastSegment = segments.at(-1);
  if (lastSegment === undefined) throw new Error("input_confinement_failed");
  const candidate = join(current, lastSegment);
  const stats = lstatSync(candidate);
  const confined = relative(canonicalRoot, realpathSync(candidate));
  if (!stats.isFile() || stats.nlink !== 1 || confined !== segments.join("/") || isAbsolute(confined)) {
    throw new Error("input_confinement_failed");
  }
  const fd = openSync(candidate, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.nlink !== 1 || opened.ino !== stats.ino || opened.dev !== stats.dev) {
      throw new Error("input_confinement_failed");
    }
    return JSON.parse(readFileSync(fd, "utf8"));
  } finally {
    closeSync(fd);
  }
}

function parseArgs(args: string[], flags: Record<string, "single" | "repeat" | "switch">): Map<string, string | string[] | boolean> {
  const options = new Map<string, string | string[] | boolean>();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index] ?? "";
    const kind = Object.hasOwn(flags, flag) ? flags[flag] : undefined;
    requireUsage(kind !== undefined, `Unknown option: ${flag}`);
    requireUsage(!options.has(flag) || kind === "repeat", `Duplicate option: ${flag}`);
    if (kind === "switch") {
      options.set(flag, true);
    } else {
      const value = args[++index];
      requireUsage(isText(value) && !value.startsWith("--"), `Missing value for ${flag}`);
      if (kind === "repeat") {
        const prev = options.get(flag);
        options.set(flag, [...(Array.isArray(prev) ? prev : []), value]);
      } else {
        options.set(flag, value);
      }
    }
  }
  return options;
}

function getStringFlag(flags: Map<string, string | string[] | boolean>, key: string): string | undefined {
  const v = flags.get(key);
  return typeof v === "string" ? v : undefined;
}

function getRepeatFlag(flags: Map<string, string | string[] | boolean>, key: string): string[] {
  const v = flags.get(key);
  return Array.isArray(v) ? v : [];
}

function parseNumber(value: string): number {
  requireUsage(/^\d+$/.test(value) && isNumber(Number(value)), `Invalid PR number: ${value}`);
  return Number(value);
}

function parseInspect(args: string[]): InspectOptions {
  const flags = parseArgs(args, {
    "--repo": "single",
    "--pr": "repeat",
    "--dep": "repeat",
    "--watch": "switch",
    "--until": "single",
    "--interval": "single",
    "--timeout": "single",
    "--request-timeout": "single",
    "--max-retries": "single",
    "--expected-head": "repeat",
    "--expected-base": "repeat",
    "--expected-base-ref": "repeat",
    "--required-check": "repeat",
    "--skipped-allowed": "repeat",
  });
  const repo = getStringFlag(flags, "--repo") ?? "";
  const prs = getRepeatFlag(flags, "--pr").map(parseNumber);
  const watch = flags.has("--watch");
  const until = getStringFlag(flags, "--until") ?? null;
  requireUsage(isRepo(repo), "--repo requires owner/repo on github.com");
  requireUsage(prs.length > 0 && new Set(prs).size === prs.length, "Provide one or more distinct --pr numbers");
  requireUsage(watch ? until !== null && allowedUntil.includes(until) : until === null, "--watch and --until checks|ready|merged must be used together");
  const options: InspectOptions & {
    interval: number;
    timeout: number;
    requestTimeout: number;
    maxRetries: number;
    expected: Map<number, ExpectedRef>;
    dependencies: Map<number, number[]>;
    requiredChecks: Map<number, Set<string>>;
    skippedAllowed: Map<number, Set<string>>;
  } = {
    ...defaults,
    repo,
    prs,
    watch,
    until,
    expected: new Map(),
    dependencies: new Map(),
    requiredChecks: new Map(),
    skippedAllowed: new Map(),
  };
  for (const [flag, key] of Object.entries({
    "--interval": "interval",
    "--timeout": "timeout",
    "--request-timeout": "requestTimeout",
    "--max-retries": "maxRetries",
  } as const)) {
    const value = getStringFlag(flags, flag);
    if (value === undefined) continue;
    const number = Number(value);
    const valid =
      key === "maxRetries"
        ? /^\d+$/.test(value) && Number.isSafeInteger(number)
        : /^\d+(?:\.\d+)?$/.test(value) && number >= 0.001 && number * 1000 <= 2147483647;
    requireUsage(valid, `Invalid ${flag}: ${value}`);
    options[key] = number;
  }
  const pairs = (flag: string): Array<[number, string]> =>
    getRepeatFlag(flags, flag).map((pair) => {
      const match = /^(\d+):(.+)$/.exec(pair);
      requireUsage(match !== null && match[1] !== undefined && match[2] !== undefined, `Expected PR:value for ${flag}`);
      const number = parseNumber(match[1]);
      requireUsage(prs.includes(number), `PR outside scope for ${flag}: ${number}`);
      return [number, match[2]];
    });
  for (const [child, rawParent] of pairs("--dep")) {
    const parent = parseNumber(rawParent);
    const parents = options.dependencies.get(child) ?? [];
    requireUsage(prs.includes(parent) && !parents.includes(parent), "Invalid or duplicate dependency");
    options.dependencies.set(child, [...parents, parent]);
  }
  requireUsage(!findCycle(options.dependencies), "Dependency cycle");
  for (const [flag, key] of Object.entries({
    "--expected-head": "headRefOid",
    "--expected-base": "baseRefOid",
    "--expected-base-ref": "baseRefName",
  } as const)) {
    for (const [number, value] of pairs(flag)) {
      requireUsage(key === "baseRefName" ? isText(value) : isOid(value), `Invalid ${flag} value`);
      const record = options.expected.get(number) ?? {};
      requireUsage(!Object.hasOwn(record, key), `Duplicate ${flag} for PR ${number}`);
      options.expected.set(number, { ...record, [key]: value });
    }
  }
  for (const [flag, key] of [
    ["--required-check", "requiredChecks"],
    ["--skipped-allowed", "skippedAllowed"],
  ] as const) {
    for (const [number, name] of pairs(flag)) {
      requireUsage(isText(name), `Invalid check name for ${flag}`);
      const checks = options[key].get(number) ?? new Set<string>();
      checks.add(name);
      options[key].set(number, checks);
    }
  }
  return options;
}

export async function runCli(
  argv: string[],
  injections?: InspectInjections,
): Promise<{ usage?: boolean; report: Record<string, unknown> & { ok: boolean } }> {
  const [command, ...args] = argv;
  try {
    if (command === "inspect") return { report: await inspect(parseInspect(args), injections) };
    requireUsage(command === "assess-transition", "Expected inspect or assess-transition");
    const flags = parseArgs(args, { "--transition": "single", "--input": "single", "--root": "single", "--target-pr": "single" });
    const transition = getStringFlag(flags, "--transition") ?? "";
    requireUsage(allowedTransitions.includes(transition), "--transition requires ready or merge");
    const inputFlag = getStringFlag(flags, "--input");
    requireUsage(inputFlag !== undefined, "--input is required");
    const targetPrFlag = getStringFlag(flags, "--target-pr");
    const targetPr = targetPrFlag !== undefined ? parseNumber(targetPrFlag) : undefined;
    let input: unknown;
    try {
      input = readTransitionInput(getStringFlag(flags, "--root") ?? process.cwd(), inputFlag);
    } catch (error) {
      const report = assessTransition({ transition });
      report.errors = [error instanceof SyntaxError ? "malformed_input_json" : "input_confinement_failed"];
      return { report };
    }
    return { report: assessTransition({ input, transition, targetPr }) };
  } catch (error) {
    return {
      usage: error instanceof UsageError,
      report: {
        ok: false,
        command: command ?? null,
        humanConsentRequired: true,
        errors: [error instanceof UsageError ? error.message : "evaluation_error"],
      },
    };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { report, usage } = await runCli(process.argv.slice(2));
  process.stdout.write(JSON.stringify(report) + "\n");
  process.exitCode = usage ? 2 : report.ok ? 0 : 1;
}
