import { execFile } from "node:child_process";
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const defaults = { interval: 60, timeout: 1800, requestTimeout: 30, maxRetries: 3 };
const clockDefaults = { now: () => performance.now(), sleep: ms => new Promise(resolve => setTimeout(resolve, ms)) };
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = value => typeof value === "string" && value.trim().length > 0;
const isNumber = value => Number.isInteger(value) && value > 0 && value <= 2147483647;
const isOid = value => typeof value === "string" && /^[a-f0-9]{40}$/i.test(value);
const isRepo = value => typeof value === "string" && /^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(value) &&
  ![".", ".."].includes(value.split("/")[1]);
const sameRepo = (a, b) => a.toLowerCase() === b.toLowerCase();
const allowedUntil = ["checks", "ready", "merged"];
const allowedTransitions = ["ready", "merge"];
const reviewStates = { APPROVED: "approved", REVIEW_REQUIRED: "review_required", CHANGES_REQUESTED: "changes_requested" };
const ciStates = ["green", "pending", "failing", "missing", "unknown", "skipped_unproven", "not_observed_already_merged"];

class UsageError extends Error {}
class ReadError extends Error {
  constructor(kind, transient = false) {
    super(kind);
    this.kind = kind;
    this.transient = transient;
  }
}

function requireUsage(condition, message) {
  if (!condition) throw new UsageError(message);
}

export function assertReadOnlyGh(args) {
  const [command, endpoint, ...flags] = args;
  if (command === "pr" && endpoint === "view" && flags.length === 5 &&
      isNumber(Number(flags[0])) && flags[1] === "--repo" && isRepo(flags[2]) &&
      flags[3] === "--json" && /^[a-zA-Z]+(?:,[a-zA-Z]+)*$/.test(flags[4])) return;
  if (command === "api" && endpoint === "graphql" && flags.length % 2 === 0) {
    const seen = new Set();
    for (let i = 0; i < flags.length; i += 2) {
      const [key, ...parts] = flags[i + 1].split("=");
      const value = parts.join("=");
      const raw = ["-f", "--raw-field"].includes(flags[i]);
      const typed = ["-F", "--field"].includes(flags[i]);
      if (seen.has(key) || !value) throw new ReadError("unsafe_gh_command");
      if (key === "query" && raw && /^query\s/.test(value) && !/\bmutation\b/i.test(value)) {
        seen.add(key);
      } else if ((raw && ["owner", "repo", "threads", "labels", "checks"].includes(key)) ||
                 (typed && key === "pr" && /^\d+$/.test(value))) {
        seen.add(key);
      } else {
        throw new ReadError("unsafe_gh_command");
      }
    }
    if (seen.has("query")) return;
  }
  if (command === "api" && /^(?:\/?repos\/[\w.-]+\/[\w.-]+)(?:\/[\w.-]+)*$/.test(endpoint) &&
      (flags.length === 0 || (flags.length === 2 && ["-X", "--method"].includes(flags[0]) && flags[1] === "GET"))) return;
  throw new ReadError("unsafe_gh_command");
}

function classifyRequestFailure(message, timedOut) {
  if (timedOut) return new ReadError("request_timeout", true);
  if (/HTTP (?:401|403|404)\b|\b(?:FORBIDDEN|UNAUTHORIZED|NOT_FOUND)\b|rate limit|resolve to a (?:repository|pullrequest)/i.test(message)) {
    return new ReadError("access_denied");
  }
  if (/HTTP (?:408|429|5\d\d)\b|ECONNRESET|ETIMEDOUT|connection (?:reset|refused)|i\/o timeout|temporary failure|unexpected EOF|TLS handshake timeout/i.test(message)) {
    return new ReadError("transient_error", true);
  }
  return new ReadError("query_error");
}

function runGh(args, { timeoutMs }) {
  return new Promise((resolve, reject) => {
    execFile(process.env.MIRAGE_GH_BIN || "gh", args, {
      env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", GH_NO_EXTENSION_UPDATE_NOTIFIER: "1" },
      timeout: timeoutMs,
      killSignal: "SIGKILL",
      maxBuffer: 8 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (error) reject(classifyRequestFailure(`${error.code} ${stderr} ${stdout}`, error.killed));
      else resolve(stdout);
    });
  });
}

async function request(args, { clock, deadline, ghRunner, requestTimeout, maxRetries }) {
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
      const response = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (response?.errors?.length) throw classifyRequestFailure(JSON.stringify(response.errors), false);
      if (!isObject(response?.data)) throw new ReadError("query_error");
      return response.data;
    } catch (error) {
      if (clock.now() >= deadline) throw new ReadError("timeout");
      const failure = error instanceof ReadError ? error :
        classifyRequestFailure(`${error?.code ?? ""} ${error?.message ?? ""}`, false);
      if (!failure.transient || attempt >= maxRetries) throw failure;
    }
  }
}

const pageInfo = "pageInfo { hasNextPage endCursor }";
const connections = {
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

function queryArgs(repo, number, pages) {
  const [owner, name] = repo.split("/");
  const active = Object.keys(connections).filter(key => !pages[key].done);
  const variables = active.map(key => "$" + key + ": String").join(", ");
  const query = `query WatchPullRequest($owner: String!, $repo: String!, $pr: Int!${variables ? ", " + variables : ""}) {
    repository(owner: $owner, name: $repo) { pullRequest(number: $pr) {
      number state isDraft url baseRefName baseRefOid headRefName headRefOid
      headRepository { nameWithOwner } baseRepository { nameWithOwner }
      mergeable mergeStateStatus reviewDecision mergedAt mergeCommit { oid }
      autoMergeRequest { enabledAt } mergeQueueEntry { state position }
      ${active.map(key => connections[key]).join("\n")}
    } }
  }`;
  const args = ["api", "graphql", "-f", `query=${query}`, "-f", `owner=${owner}`, "-f", `repo=${name}`, "-F", `pr=${number}`];
  for (const key of active) {
    if (pages[key].cursor !== null) args.push("-f", `${key}=${pages[key].cursor}`);
  }
  return args;
}

function appendPage(page, connection) {
  if (!Array.isArray(connection?.nodes) || typeof connection.pageInfo?.hasNextPage !== "boolean") {
    throw new ReadError("truncated");
  }
  page.nodes.push(...connection.nodes);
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

function detectDrift(observed, expected) {
  if (expected?.headRefOid && observed.headRefOid !== expected.headRefOid) return "head_changed";
  if (expected?.baseRefOid && observed.baseRefOid !== expected.baseRefOid) return "base_changed";
  if (expected?.baseRefName && observed.baseRefName !== expected.baseRefName) return "base_ref_changed";
  return "none";
}

function classifyMerge(pr, repo, expectedBase) {
  if (pr.state === "MERGED" && isText(pr.mergedAt) && isOid(pr.mergeCommit?.oid)) {
    return sameRepo(pr.baseRepository.nameWithOwner, repo) && (!expectedBase || pr.baseRefName === expectedBase)
      ? "merged_expected" : "merged_wrong_destination";
  }
  if (pr.state === "CLOSED" && pr.mergedAt === null) return "closed_unmerged";
  if (pr.state === "OPEN" && pr.mergedAt === null && sameRepo(pr.baseRepository.nameWithOwner, repo)) return "open";
  throw new ReadError("query_error");
}

function classifyCi(nodes, required, skipped) {
  const observed = new Set();
  const states = new Set();
  for (const check of nodes) {
    const name = check?.__typename === "CheckRun" ? check.name : check?.context;
    if (!isText(name) || typeof check.isRequired !== "boolean") {
      states.add("unknown");
      continue;
    }
    observed.add(name);
    let status;
    if (check.__typename === "CheckRun") {
      if (check.status === "COMPLETED") status = check.conclusion;
      else if (["QUEUED", "IN_PROGRESS", "PENDING", "REQUESTED", "WAITING"].includes(check.status) && check.conclusion === null) status = "PENDING";
    } else if (check.__typename === "StatusContext") {
      status = check.state;
    }
    if (["FAILURE", "ERROR", "TIMED_OUT", "ACTION_REQUIRED", "CANCELLED", "STALE", "STARTUP_FAILURE"].includes(status)) {
      states.add("failing");
    } else if (status === "SUCCESS") {
      states.add("green");
    } else if (["EXPECTED", "PENDING"].includes(status)) {
      states.add("pending");
    } else if (["SKIPPED", "NEUTRAL"].includes(status)) {
      if (!skipped.has(name)) states.add("skipped_unproven");
      else states.add("green");
    } else {
      states.add("unknown");
    }
  }
  if (!observed.size || [...required].some(name => !observed.has(name))) states.add("missing");
  return ["failing", "unknown", "pending", "skipped_unproven", "missing", "green"].find(state => states.has(state));
}

function checkMetadata(pr, number) {
  if (pr === null) throw new ReadError("access_denied");
  if (pr?.number !== number || !isOid(pr.headRefOid) || !isOid(pr.baseRefOid) ||
      !isText(pr.baseRefName) || !isText(pr.headRefName) || !isRepo(pr.baseRepository?.nameWithOwner) ||
      !isText(pr.url) || !isText(pr.mergeable) || !isText(pr.mergeStateStatus) ||
      (pr.headRepository !== null && !isRepo(pr.headRepository?.nameWithOwner)) ||
      typeof pr.isDraft !== "boolean" || !Object.hasOwn(pr, "reviewDecision") || !Object.hasOwn(pr, "autoMergeRequest") ||
      !Object.hasOwn(pr, "mergeQueueEntry") || !Object.hasOwn(pr, "headRepository") ||
      (pr.autoMergeRequest !== null && !isObject(pr.autoMergeRequest)) ||
      (pr.mergeQueueEntry !== null && (!isText(pr.mergeQueueEntry?.state) || !Number.isInteger(pr.mergeQueueEntry?.position)))) {
    throw new ReadError("query_error");
  }
}

async function readMember(repo, number, options, expected, baseline, reader) {
  const member = {
    number, repo, ci: "unknown", draft: null, reviews: "unknown", conflicts: "unknown", discussions: "unknown",
    dependencies: "unknown", queue: "unknown", merge: "unknown", automation: [], drift: "none", queryIntegrity: "ok",
  };
  const pages = Object.fromEntries(Object.keys(connections).map(key => [key, { done: false, cursor: null, seen: new Set(), nodes: [] }]));
  try {
    let firstPage;
    for (let page = 0; page < 100; page++) {
      const data = await request(queryArgs(repo, number, pages), reader);
      if (data.repository === null) throw new ReadError("access_denied");
      const pr = data.repository?.pullRequest;
      checkMetadata(pr, number);
      const merge = classifyMerge(pr, repo, expected?.baseRefName ?? baseline?.baseRefName);
      Object.assign(member, {
        headRefOid: pr.headRefOid, baseRefOid: pr.baseRefOid, baseRefName: pr.baseRefName,
        headRefName: pr.headRefName, headRepository: pr.headRepository?.nameWithOwner ?? null, url: pr.url,
        mergeCommitOid: pr.mergeCommit?.oid ?? null, draft: pr.isDraft, merge,
        queue: merge === "open" && pr.mergeQueueEntry !== null ? "queued" : "none",
      });
      member.drift = [expected, baseline, firstPage].map(reference => detectDrift(pr, reference)).find(drift => drift !== "none") ?? "none";
      if (member.drift !== "none" || ["closed_unmerged", "merged_wrong_destination"].includes(merge)) return member;
      if (merge === "merged_expected") {
        member.ci = "not_observed_already_merged";
        member.reviews = "not_observed_already_merged";
        return member;
      }
      firstPage ??= pr;
      if (!pages.threads.done) appendPage(pages.threads, pr.reviewThreads);
      if (!pages.labels.done) appendPage(pages.labels, pr.labels);
      if (!pages.checks.done) {
        const commit = pr.commits?.nodes?.[0]?.commit;
        if (commit?.oid !== pr.headRefOid || !Object.hasOwn(commit, "statusCheckRollup")) throw new ReadError("query_error");
        if (commit.statusCheckRollup === null && pages.checks.cursor === null) pages.checks.done = true;
        else appendPage(pages.checks, commit.statusCheckRollup?.contexts);
      }
      if (!Object.values(pages).every(connection => connection.done)) continue;
      if (pages.threads.nodes.some(thread => typeof thread?.isResolved !== "boolean") ||
          pages.labels.nodes.some(label => !isText(label?.name))) throw new ReadError("query_error");
      member.blockingThreads = pages.threads.nodes.filter(thread => !thread.isResolved).length;
      member.discussions = member.blockingThreads ? "blocking" : "resolved";
      member.conflicts = pr.mergeable === "CONFLICTING" || pr.mergeStateStatus === "DIRTY" ? "conflicting" :
        pr.mergeable === "MERGEABLE" && ["BEHIND", "BLOCKED", "CLEAN", "DRAFT", "HAS_HOOKS", "UNSTABLE"].includes(pr.mergeStateStatus) ? "clean" : "unknown";
      member.reviews = pr.reviewDecision === null || pr.reviewDecision === "" ? "not_required" :
        typeof pr.reviewDecision === "string" && Object.hasOwn(reviewStates, pr.reviewDecision) ? reviewStates[pr.reviewDecision] : "unknown";
      member.ci = classifyCi(pages.checks.nodes, options.requiredChecks.get(number) ?? new Set(), options.skippedAllowed.get(number) ?? new Set());
      member.automation = [
        ...(pr.autoMergeRequest === null ? [] : ["auto_merge_request"]),
        ...(member.queue === "queued" ? ["merge_queue"] : []),
        ...pages.labels.nodes.filter(label => /^(?:auto[-_ ]?merge|merge[-_ ]?when[-_ ]?ready)$/i.test(label.name)).map(label => label.name),
      ];
      return member;
    }
    throw new ReadError("truncated");
  } catch (error) {
    member.queryIntegrity = error instanceof ReadError ? error.kind : "query_error";
    return member;
  }
}

function technicalReady(member) {
  return member.draft === false && member.ci === "green" && ["approved", "not_required"].includes(member.reviews) &&
    member.discussions === "resolved" && member.conflicts === "clean" && member.dependencies === "satisfied" &&
    member.drift === "none" && member.queryIntegrity === "ok" && member.merge === "open";
}

function merged(member) {
  return member.merge === "merged_expected" && member.drift === "none" && member.queryIntegrity === "ok";
}

function findCycle(graph) {
  const active = new Set();
  const finished = new Set();
  function visit(number) {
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

export async function inspect(options, { clock = clockDefaults, ghRunner = runGh } = {}) {
  const settings = { ...defaults, requiredChecks: new Map(), skippedAllowed: new Map(), expected: new Map(),
    dependencies: new Map(), watch: false, until: null, ...options };
  const { repo, prs, watch, until, interval, timeout, requestTimeout, maxRetries, expected, dependencies } = settings;
  requireUsage(isRepo(repo) && Array.isArray(prs) && prs.length > 0 &&
    prs.every(isNumber) && new Set(prs).size === prs.length, "Provide an explicit repository and distinct PR numbers");
  requireUsage(watch ? allowedUntil.includes(until) : until === null, "--watch and --until checks|ready|merged must be used together");
  const started = clock.now();
  const deadline = watch ? started + timeout * 1000 : Infinity;
  const baseline = new Map();
  let polls = 0;
  let members = [];
  let conditionMet = watch ? false : null;
  let stopReason;
  let ok = false;

  while (!stopReason) {
    polls++;
    members = [];
    for (const number of prs) {
      const member = await readMember(repo, number, settings, expected.get(number), baseline.get(number),
        { clock, deadline, ghRunner, requestTimeout, maxRetries });
      members.push(member);
      if (member.queryIntegrity === "ok" && member.drift === "none" && !baseline.has(number)) baseline.set(number, member);
    }
    const byNumber = new Map(members.map(member => [member.number, member]));
    for (const member of members) {
      const parents = dependencies.get(member.number) ?? [];
      member.dependencies = parents.every(number => {
        const parent = byNumber.get(number);
        return parent && merged(parent) && parent.baseRefName === member.baseRefName;
      }) ? "satisfied" : "blocked";
    }
    const fatal = members.find(member => member.queryIntegrity !== "ok" || member.drift !== "none" ||
      ["merged_wrong_destination", "closed_unmerged"].includes(member.merge));
    if (fatal) {
      stopReason = fatal.queryIntegrity !== "ok" ? fatal.queryIntegrity :
        ["merged_wrong_destination", "closed_unmerged"].includes(fatal.merge) ? fatal.merge : fatal.drift;
    } else if (!watch) {
      stopReason = "one_shot";
      ok = true;
    } else if (until === "checks" && members.some(member => ["failing", "skipped_unproven", "unknown"].includes(member.ci))) {
      stopReason = "checks_failed";
      conditionMet = true;
    } else if (until === "ready" && members.some(member => member.ci === "failing" || member.conflicts === "conflicting" || member.reviews === "changes_requested")) {
      stopReason = "incompatible_state";
    } else {
      conditionMet = members.every(member => merged(member) ||
        (until === "checks" && member.ci === "green") || (until === "ready" && technicalReady(member)));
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
    ok, command: "inspect", repo, watched: watch, until, polls, elapsedSeconds: (clock.now() - started) / 1000,
    pollingEnded: true, conditionMet,
    checksGreen: members.every(member => merged(member) || (member.ci === "green" && member.queryIntegrity === "ok" && member.drift === "none")),
    technicallyReady: members.every(member => merged(member) || technicalReady(member)),
    mergedAtDestination: members.every(merged), humanConsentRequired: true, stopReason, members,
    errors: ok ? [] : [stopReason],
  };
}

const automationKinds = ["scheduledMerges", "activeMergeQueues", "renovateAutoMergeRules", "triggerWorkflows"];
const prFlags = ["parentSafeStandalone", "localProofComplete", "checksDueNowGreen", "postIntegrationVerified"];
const grantFlags = ["specApproved", "implementationAuthorized", "readyAuthorized", "mergeAuthorized", "draftRestoreAuthorized"];
const booleans = (record, keys) => keys.every(key => typeof record[key] === "boolean");
const scopedNumbers = (scope, known) => Array.isArray(scope) && scope.every(number => known.has(number)) && new Set(scope).size === scope.length;

function validSnapshot(snapshot) {
  return isObject(snapshot) && typeof snapshot.draft === "boolean" && ciStates.includes(snapshot.ci) &&
    ["approved", "not_required", "review_required", "changes_requested", "unknown", "not_observed_already_merged"].includes(snapshot.reviews) &&
    ["resolved", "blocking", "unknown"].includes(snapshot.discussions) &&
    ["clean", "conflicting", "unknown"].includes(snapshot.conflicts) &&
    ["none", "queued", "unknown"].includes(snapshot.queue) &&
    ["open", "merged_expected", "merged_wrong_destination", "closed_unmerged", "unknown"].includes(snapshot.merge) &&
    isText(snapshot.queryIntegrity);
}

function validPr(pr) {
  return isRepo(pr.repo) && ["baseRefName", "headRefName", "expectedBaseRefName"].every(key => isText(pr[key])) &&
    ["baseRefOid", "headRefOid", "expectedBaseOid", "expectedHeadOid"].every(key => isOid(pr[key])) &&
    validSnapshot(pr.snapshot) && booleans(pr, prFlags) && Array.isArray(pr.postDraftChecks) && pr.postDraftChecks.every(isText);
}

function validGrant(grant, byNumber, number) {
  return isObject(grant) && booleans(grant, grantFlags) &&
    isOid(grant.authorizedHeadOid) && isOid(grant.authorizedBaseOid) &&
    isRepo(grant.authorizedDestination?.repo) && isText(grant.authorizedDestination?.baseRefName) &&
    scopedNumbers(grant.authorizedScope, byNumber) && grant.authorizedScope.includes(number);
}

function readAutomation(automation, byNumber, errors) {
  const hazards = [];
  for (const kind of automationKinds) {
    if (!Array.isArray(automation?.[kind])) {
      errors.push(`incomplete_automation_inventory:${kind}`);
      continue;
    }
    for (const item of automation[kind]) {
      if (!isObject(item) || !isText(item.name) ||
          !booleans(item, ["neutralized", "neutralizationAuthorized", "recheckConfirmed"]) ||
          (Object.hasOwn(item, "active") && typeof item.active !== "boolean") ||
          (Object.hasOwn(item, "prs") && (!scopedNumbers(item.prs, byNumber) || !item.prs.length))) {
        errors.push(`invalid_automation_entry:${kind}`);
        continue;
      }
      if (item.active !== false && !(item.neutralized && item.neutralizationAuthorized && item.recheckConfirmed)) {
        hazards.push({ kind, name: item.name, prs: item.prs ?? [...byNumber.keys()] });
      }
    }
  }
  return hazards;
}

function readCriteria(criteria, byNumber) {
  if (!Array.isArray(criteria)) return [{ reason: "invalid_criteria" }];
  const failures = [];
  const owners = new Map();
  for (const criterion of criteria) {
    const { id, primaryPr, deferredToPr } = isObject(criterion) ? criterion : {};
    if (!isText(id) || !byNumber.has(primaryPr)) {
      failures.push({ id: id ?? null, reason: "missing_primary_owner" });
      continue;
    }
    if (owners.has(id)) failures.push({ id, reason: "duplicate_primary_owner", prs: [owners.get(id), primaryPr] });
    else owners.set(id, primaryPr);
    if (deferredToPr !== undefined &&
        (!byNumber.has(deferredToPr) || deferredToPr === primaryPr || byNumber.get(primaryPr).localProofComplete !== true)) {
      failures.push({ id, reason: "invalid_deferral", prs: [primaryPr] });
    }
  }
  return failures;
}

function confirmedMerge(pr) {
  const readback = pr.postMergeReadback;
  return pr.snapshot.merge === "merged_expected" && readback?.verified === true &&
    isRepo(readback.repo) && sameRepo(pr.repo, readback.repo) && readback.baseRefName === pr.baseRefName &&
    isOid(readback.mergeCommitOid) && readback.mergeCommitOid === pr.snapshot.mergeCommitOid;
}

export function assessTransition({ input, transition, targetPr }) {
  const result = {
    ok: false, command: "assess-transition", transition, humanConsentRequired: true, perPr: [],
    groupDecision: { transitionsAllowed: false, postIntegrationVerified: false, objectiveClosed: false },
    automationHazards: [], criterionErrors: [], errors: [],
  };
  if (!isObject(input) || !Array.isArray(input.prs) || !input.prs.length || !isObject(input.grants) ||
      !allowedTransitions.includes(transition)) {
    result.errors.push("invalid_transition_input");
    return result;
  }

  const byNumber = new Map();
  for (const pr of input.prs) {
    if (!isNumber(pr?.number) || byNumber.has(pr.number)) {
      result.errors.push("invalid_or_duplicate_pr_number");
      return result;
    }
    byNumber.set(pr.number, pr);
  }
  if (targetPr !== undefined && !byNumber.has(targetPr)) result.errors.push("target_outside_scope");

  const graph = new Map();
  for (const [number, pr] of byNumber) {
    if (!scopedNumbers(pr.dependencies, byNumber)) result.errors.push(`unexpected_dependency:${number}`);
    else graph.set(number, pr.dependencies);
  }
  if (findCycle(graph)) result.errors.push("dependency_cycle");

  result.automationHazards = readAutomation(input.automation, byNumber, result.errors);
  result.criterionErrors = readCriteria(input.criteria, byNumber);

  const decisions = new Map();
  function evaluate(number) {
    if (decisions.has(number)) return decisions.get(number);
    const pr = byNumber.get(number);
    const grant = input.grants[number];
    const decision = {
      number, ok: false, drift: "none", dependencies: "blocked", checksDueNow: {
        localProofComplete: pr.localProofComplete === true, checksGreen: pr.checksDueNowGreen === true,
      },
      postDraftChecks: Array.isArray(pr.postDraftChecks) ? pr.postDraftChecks : [],
      recommendation: null, errors: [],
    };
    decisions.set(number, decision);

    if (!validPr(pr)) {
      decision.errors.push("invalid_pr_evidence");
      return decision;
    }
    const grantValid = validGrant(grant, byNumber, number);
    if (!grantValid) decision.errors.push("missing_or_invalid_grant");
    const scope = grantValid ? grant.authorizedScope : [];
    const { snapshot } = pr;
    decision.drift = detectDrift(pr, { headRefOid: pr.expectedHeadOid, baseRefOid: pr.expectedBaseOid, baseRefName: pr.expectedBaseRefName });
    if (decision.drift === "none" && scope.length) {
      decision.drift = detectDrift(pr, {
        headRefOid: grant.authorizedHeadOid, baseRefOid: grant.authorizedBaseOid, baseRefName: grant.authorizedDestination.baseRefName,
      });
    }
    if (decision.drift !== "none") {
      decision.errors.push(decision.drift);
      decision.checksDueNow = { localProofComplete: false, checksGreen: false };
      if (snapshot.draft === false && snapshot.merge === "open") {
        decision.recommendation = scope.length && grant.draftRestoreAuthorized === true &&
          sameRepo(pr.repo, grant.authorizedDestination.repo) ? "restore_draft" : "blocked_draft_restore_unauthorized";
      }
    }

    const parents = graph.get(number) ?? [];
    const missingScope = [...parents];
    const seen = new Set();
    while (missingScope.length) {
      const parent = missingScope.pop();
      if (seen.has(parent)) continue;
      seen.add(parent);
      if (!scope.includes(parent)) decision.errors.push(`unexpected_dependency:${parent}`);
      missingScope.push(...(graph.get(parent) ?? []));
    }
    let parentsReady = graph.has(number) && !result.errors.includes("dependency_cycle");
    if (parentsReady) {
      for (const parentNumber of parents) {
        const parent = byNumber.get(parentNumber);
        const parentVerdict = evaluate(parentNumber);
        const integrated = parent.snapshot?.merge === "merged_expected";
        const baseMatches = isRepo(parent.repo) && sameRepo(pr.repo, parent.repo) &&
          (integrated ? pr.baseRefName === parent.baseRefName :
            pr.baseRefName === parent.headRefName && pr.baseRefOid === parent.headRefOid);
        parentsReady &&= parentVerdict.ok && parent.parentSafeStandalone === true && integrated && baseMatches;
        if (!baseMatches) decision.errors.push(`dependency_base_mismatch:${parentNumber}`);
      }
    }
    decision.dependencies = parents.length && ["base_changed", "base_ref_changed"].includes(decision.drift) ?
      "base_drifted" : parentsReady ? "satisfied" : "blocked";
    if (decision.dependencies !== "satisfied") decision.errors.push("dependency_blocked");

    for (const error of result.criterionErrors) {
      if (error.prs?.includes(number)) decision.errors.push(`${error.reason}:${error.id}`);
    }
    for (const hazard of result.automationHazards) {
      if (hazard.prs.includes(number)) decision.errors.push(`automation_hazard:${hazard.name}`);
    }
    if (snapshot.queue !== "none" || (Object.hasOwn(snapshot, "automation") &&
        (!Array.isArray(snapshot.automation) || snapshot.automation.length))) decision.errors.push("snapshot_automation_hazard");
    if (!scope.length || grant.specApproved !== true || grant.implementationAuthorized !== true ||
        !sameRepo(pr.repo, grant.authorizedDestination.repo)) decision.errors.push("scope_not_authorized");
    if (!pr.localProofComplete) decision.errors.push("local_proof_incomplete");
    if (!pr.checksDueNowGreen) decision.errors.push("checks_due_now_not_green");
    if (!pr.parentSafeStandalone && input.prs.some(other => graph.get(other.number)?.includes(number))) {
      decision.errors.push("parent_not_safe_standalone");
    }
    if (snapshot.queryIntegrity !== "ok") decision.errors.push("query_integrity_failed");

    if (snapshot.merge === "merged_expected") {
      if (grant?.mergeAuthorized !== true || snapshot.draft || !confirmedMerge(pr)) decision.errors.push("post_merge_readback_failed");
      if (!pr.postIntegrationVerified) decision.errors.push("post_integration_unverified");
    } else {
      if (snapshot.merge !== "open") decision.errors.push("incompatible_merge_state");
      if (Object.hasOwn(pr, "postMergeReadback")) decision.errors.push("unexpected_post_merge_readback");
      if (snapshot.discussions !== "resolved") decision.errors.push("blocking_discussions");
      if (snapshot.conflicts !== "clean") decision.errors.push("conflicts_not_clean");
      if (transition === "ready") {
        if (grant?.readyAuthorized !== true) decision.errors.push("ready_not_authorized");
        if (snapshot.ci !== "green" && !(snapshot.draft && pr.postDraftChecks.length && ["missing", "pending"].includes(snapshot.ci))) {
          decision.errors.push("ci_not_ready");
        }
        if (["changes_requested", "unknown", "not_observed_already_merged"].includes(snapshot.reviews)) decision.errors.push("review_blocked");
      } else {
        if (grant?.mergeAuthorized !== true) decision.errors.push("merge_not_authorized");
        if (snapshot.draft || snapshot.ci !== "green" || !["approved", "not_required"].includes(snapshot.reviews)) {
          decision.errors.push("not_technically_ready");
        }
      }
    }

    decision.ok = decision.errors.length === 0;
    return decision;
  }

  result.perPr = [...byNumber.keys()].map(evaluate);
  const postIntegrationVerified = input.prs.every(pr => pr.postIntegrationVerified === true);
  const globalCriteria = result.criterionErrors.some(error => !error.prs);
  const validGroup = !result.errors.length && !result.criterionErrors.length;
  result.groupDecision = {
    transitionsAllowed: validGroup && result.perPr.every(pr => pr.ok),
    postIntegrationVerified,
    objectiveClosed: validGroup && postIntegrationVerified && result.perPr.every(pr => pr.ok && confirmedMerge(byNumber.get(pr.number))),
  };
  result.ok = !result.errors.length && !globalCriteria &&
    (targetPr === undefined ? result.groupDecision.transitionsAllowed : decisions.get(targetPr)?.ok === true);
  return result;
}

function readTransitionInput(root, inputPath) {
  const segments = inputPath.split("/");
  if (isAbsolute(inputPath) || /[\\\0]/.test(inputPath) || segments.some(segment => ["", ".", ".."].includes(segment))) {
    throw new Error("input_confinement_failed");
  }
  if (!lstatSync(resolve(root)).isDirectory()) throw new Error("input_confinement_failed");
  const canonicalRoot = realpathSync(root);
  let current = canonicalRoot;
  for (const segment of segments.slice(0, -1)) {
    current = join(current, segment);
    if (!lstatSync(current).isDirectory()) throw new Error("input_confinement_failed");
  }
  const candidate = join(current, segments.at(-1));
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

function parseArgs(args, flags) {
  const options = new Map();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    const kind = flags[flag];
    requireUsage(Object.hasOwn(flags, flag), `Unknown option: ${flag}`);
    requireUsage(!options.has(flag) || kind === "repeat", `Duplicate option: ${flag}`);
    if (kind === "switch") {
      options.set(flag, true);
    } else {
      const value = args[++index];
      requireUsage(isText(value) && !value.startsWith("--"), `Missing value for ${flag}`);
      if (kind === "repeat") options.set(flag, [...(options.get(flag) ?? []), value]);
      else options.set(flag, value);
    }
  }
  return options;
}

function parseNumber(value) {
  requireUsage(/^\d+$/.test(value) && isNumber(Number(value)), `Invalid PR number: ${value}`);
  return Number(value);
}

function parseInspect(args) {
  const flags = parseArgs(args, {
    "--repo": "single", "--pr": "repeat", "--dep": "repeat", "--watch": "switch", "--until": "single",
    "--interval": "single", "--timeout": "single", "--request-timeout": "single", "--max-retries": "single",
    "--expected-head": "repeat", "--expected-base": "repeat", "--expected-base-ref": "repeat",
    "--required-check": "repeat", "--skipped-allowed": "repeat",
  });
  const repo = flags.get("--repo");
  const prs = (flags.get("--pr") ?? []).map(parseNumber);
  const watch = flags.has("--watch");
  const until = flags.get("--until") ?? null;
  requireUsage(isRepo(repo), "--repo requires owner/repo on github.com");
  requireUsage(prs.length && new Set(prs).size === prs.length, "Provide one or more distinct --pr numbers");
  requireUsage(watch ? allowedUntil.includes(until) : until === null, "--watch and --until checks|ready|merged must be used together");
  const options = { ...defaults, repo, prs, watch, until, expected: new Map(), dependencies: new Map(),
    requiredChecks: new Map(), skippedAllowed: new Map() };
  for (const [flag, key] of Object.entries({
    "--interval": "interval", "--timeout": "timeout", "--request-timeout": "requestTimeout", "--max-retries": "maxRetries",
  })) {
    if (!flags.has(flag)) continue;
    const value = flags.get(flag);
    const number = Number(value);
    const valid = key === "maxRetries" ? /^\d+$/.test(value) && Number.isSafeInteger(number) :
      /^\d+(?:\.\d+)?$/.test(value) && number >= 0.001 && number * 1000 <= 2147483647;
    requireUsage(valid, `Invalid ${flag}: ${value}`);
    options[key] = number;
  }
  const pairs = flag => (flags.get(flag) ?? []).map(pair => {
    const match = /^(\d+):(.+)$/.exec(pair);
    requireUsage(match, `Expected PR:value for ${flag}`);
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
    "--expected-head": "headRefOid", "--expected-base": "baseRefOid", "--expected-base-ref": "baseRefName",
  })) {
    for (const [number, value] of pairs(flag)) {
      requireUsage(key === "baseRefName" ? isText(value) : isOid(value), `Invalid ${flag} value`);
      const record = options.expected.get(number) ?? {};
      requireUsage(!Object.hasOwn(record, key), `Duplicate ${flag} for PR ${number}`);
      options.expected.set(number, { ...record, [key]: value });
    }
  }
  for (const [flag, key] of [["--required-check", "requiredChecks"], ["--skipped-allowed", "skippedAllowed"]]) {
    for (const [number, name] of pairs(flag)) {
      requireUsage(isText(name), `Invalid check name for ${flag}`);
      const checks = options[key].get(number) ?? new Set();
      checks.add(name);
      options[key].set(number, checks);
    }
  }
  return options;
}

export async function runCli([command, ...args], injections) {
  try {
    if (command === "inspect") return { report: await inspect(parseInspect(args), injections) };
    requireUsage(command === "assess-transition", "Expected inspect or assess-transition");
    const flags = parseArgs(args, { "--transition": "single", "--input": "single", "--root": "single", "--target-pr": "single" });
    const transition = flags.get("--transition");
    requireUsage(allowedTransitions.includes(transition), "--transition requires ready or merge");
    requireUsage(flags.has("--input"), "--input is required");
    const targetPr = flags.has("--target-pr") ? parseNumber(flags.get("--target-pr")) : undefined;
    let input;
    try {
      input = readTransitionInput(flags.get("--root") ?? process.cwd(), flags.get("--input"));
    } catch (error) {
      const report = assessTransition({ transition });
      report.errors = [error instanceof SyntaxError ? "malformed_input_json" : "input_confinement_failed"];
      return { report };
    }
    return { report: assessTransition({ input, transition, targetPr }) };
  } catch (error) {
    return {
      usage: error instanceof UsageError,
      report: { ok: false, command: command ?? null, humanConsentRequired: true,
        errors: [error instanceof UsageError ? error.message : "evaluation_error"] },
    };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { report, usage } = await runCli(process.argv.slice(2));
  process.stdout.write(JSON.stringify(report) + "\n");
  process.exitCode = usage ? 2 : report.ok ? 0 : 1;
}
