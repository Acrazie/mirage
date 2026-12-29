#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { parseFluidiseConfig } from "./check-pr-ready.ts";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REQUIRED_WORKFLOW = ".github/workflows/ci.yml";
const LABELS_WORKFLOW = ".github/workflows/labels.yml";
const RELEASE_WORKFLOW = ".github/workflows/release.yml";
const LABELER_CONFIG = ".github/labeler.yml";
const PINNED_CHECKOUT = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1";
const PINNED_APP_TOKEN = "actions/create-github-app-token@acaece7d8da19e4b5d04e168913c70a76932682e";
const PINNED_LABELER = "actions/labeler@bf12e9b00b37c5c0ca2b87b79b2daf7891dbda13";
const PINNED_GITHUB_SCRIPT = "actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3";

const ISSUE_FORM_ITEM_KEYS = new Set(["type", "id", "attributes", "validations"]);
const ISSUE_FORM_TYPES: Record<string, { requiredAttributes: readonly string[]; nonEmptyArrays: readonly string[] }> = {
  markdown: { requiredAttributes: ["value"], nonEmptyArrays: [] },
  textarea: { requiredAttributes: ["label"], nonEmptyArrays: [] },
  input: { requiredAttributes: ["label"], nonEmptyArrays: [] },
  dropdown: { requiredAttributes: ["label", "options"], nonEmptyArrays: ["options"] },
  checkboxes: { requiredAttributes: ["label", "options"], nonEmptyArrays: ["options"] },
};

type YamlRecord = Record<string, unknown>;

const isPlainObject = (value: unknown): value is YamlRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isNonEmptyString = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const asRecord = (value: unknown): YamlRecord | undefined => (isPlainObject(value) ? value : undefined);

function collectYamlFiles(dir: string, rootDir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectYamlFiles(full, rootDir));
    } else if (/\.ya?ml$/i.test(entry.name)) {
      results.push(relative(rootDir, full).replaceAll("\\", "/"));
    }
  }
  return results.sort();
}

function validateIssueTemplateConfig(relPath: string, doc: unknown, problems: string[]): void {
  if (!isPlainObject(doc) || typeof doc.blank_issues_enabled !== "boolean") {
    problems.push(`${relPath}: blank_issues_enabled must be a boolean`);
  }
}

function validateIssueForm(relPath: string, doc: unknown, problems: string[]): void {
  if (!isPlainObject(doc)) {
    problems.push(`${relPath}: issue form must be a YAML mapping`);
    return;
  }
  if (!isNonEmptyString(doc.name)) problems.push(`${relPath}: name must be a non-empty string`);
  if (!isNonEmptyString(doc.description)) problems.push(`${relPath}: description must be a non-empty string`);
  const validLabels = Array.isArray(doc.labels)
    ? doc.labels.length > 0 && doc.labels.every(isNonEmptyString)
    : isNonEmptyString(doc.labels);
  if (!validLabels) problems.push(`${relPath}: labels must be non-empty`);
  if (!Array.isArray(doc.body) || doc.body.length === 0) {
    problems.push(`${relPath}: body must be a non-empty array`);
    return;
  }

  for (const [index, item] of doc.body.entries()) {
    const prefix = `${relPath}: body[${index}]`;
    if (!isPlainObject(item)) {
      problems.push(`${prefix} must be a mapping`);
      continue;
    }
    for (const key of Object.keys(item)) {
      if (!ISSUE_FORM_ITEM_KEYS.has(key)) {
        problems.push(`${prefix} has unsupported key "${key}"`);
      }
    }
    const spec = typeof item.type === "string" ? ISSUE_FORM_TYPES[item.type] : undefined;
    if (!spec) {
      problems.push(`${prefix} has invalid type ${JSON.stringify(item.type)}`);
      continue;
    }
    if (!isPlainObject(item.attributes)) {
      problems.push(`${prefix} attributes must be a mapping`);
      continue;
    }
    for (const attr of spec.requiredAttributes) {
      const value = item.attributes[attr];
      if (spec.nonEmptyArrays.includes(attr)) {
        if (!Array.isArray(value) || value.length === 0) {
          problems.push(`${prefix} attributes.${attr} must be a non-empty array`);
        }
      } else if (!isNonEmptyString(value)) {
        problems.push(`${prefix} attributes.${attr} must be a non-empty string`);
      }
    }
  }
}

function validateCiWorkflow(relPath: string, doc: unknown, problems: string[]): void {
  if (!isPlainObject(doc)) {
    problems.push(`${relPath}: workflow must be a YAML mapping`);
    return;
  }
  if (!isPlainObject(doc.permissions) || Object.keys(doc.permissions).length !== 0) {
    problems.push(`${relPath}: top-level permissions must be {}`);
  }
  const on = asRecord(doc.on);
  if (!on || !Object.hasOwn(on, "pull_request") || on.pull_request !== null) {
    problems.push(`${relPath}: on.pull_request must be present and unfiltered`);
  }
  const push = asRecord(on?.push);
  const branches = push?.branches;
  if (!Array.isArray(branches) || branches.length !== 1 || branches[0] !== "main") {
    problems.push(`${relPath}: on.push.branches must be ["main"]`);
  }
  const concurrency = asRecord(doc.concurrency);
  if (!isNonEmptyString(concurrency?.group)) {
    problems.push(`${relPath}: concurrency.group must be a non-empty string`);
  }
  if (concurrency?.["cancel-in-progress"] !== "${{ github.event_name == 'pull_request' }}") {
    problems.push(`${relPath}: concurrency.cancel-in-progress must be "\${{ github.event_name == 'pull_request' }}"`);
  }
  if (on?.workflow_dispatch !== null) problems.push(`${relPath}: workflow_dispatch must be enabled`);
  const jobs = asRecord(doc.jobs);
  if (Object.keys(jobs ?? {}).sort().join() !== "amd64,arm64,validate") {
    problems.push(`${relPath}: expected amd64, arm64 and validate jobs`);
  }
  for (const [platform, runner] of Object.entries({ amd64: "ubuntu-24.04", arm64: "ubuntu-24.04-arm" })) {
    const job = asRecord(jobs?.[platform]);
    if (
      job?.["runs-on"] !== runner ||
      job?.["timeout-minutes"] !== 25 ||
      job?.if !== undefined ||
      job?.needs !== undefined ||
      job?.strategy !== undefined ||
      job?.["continue-on-error"] !== undefined
    ) {
      problems.push(`${relPath}: jobs.${platform} must be an unconditional native lane on ${runner}`);
    }
    const permissions = asRecord(job?.permissions);
    if (permissions?.contents !== "read" || Object.keys(permissions).length !== 1) {
      problems.push(`${relPath}: jobs.${platform} must grant only contents: read`);
    }
    const steps = Array.isArray(job?.steps) ? job.steps : [];
    const checkout = asRecord(steps[0]);
    const checkoutWith = asRecord(checkout?.with);
    const lane = asRecord(steps[1]);
    const laneWith = asRecord(lane?.with);
    const outputs = asRecord(job?.outputs);
    const checkoutUses = typeof checkout?.uses === "string" ? checkout.uses : "";
    if (
      !/^actions\/checkout@[a-f0-9]{40}$/u.test(checkoutUses) ||
      checkoutWith?.["persist-credentials"] !== false ||
      checkoutWith?.["fetch-depth"] !== 2 ||
      Object.keys(checkoutWith ?? {}).length !== 2
    ) {
      problems.push(`${relPath}: jobs.${platform} requires pinned checkout with no persisted credentials`);
    }
    if (
      steps.length !== 2 ||
      lane?.uses !== "./.github/actions/native-ci" ||
      laneWith?.platform !== platform ||
      lane?.id !== "native" ||
      lane?.if !== undefined ||
      lane?.["continue-on-error"] !== undefined ||
      outputs?.receipt !== "${{ steps.native.outputs.receipt }}"
    ) {
      problems.push(`${relPath}: jobs.${platform} requires the shared lane and its receipt`);
    }
  }
  const aggregate = asRecord(jobs?.validate);
  const aggregatePermissions = asRecord(aggregate?.permissions);
  const aggregateSteps = Array.isArray(aggregate?.steps) ? aggregate.steps : [];
  const aggregateStep0 = asRecord(aggregateSteps[0]);
  if (
    aggregate?.if !== "${{ always() }}" ||
    aggregate?.name !== "validate" ||
    !Array.isArray(aggregate.needs) ||
    [...aggregate.needs].sort().join() !== "amd64,arm64" ||
    aggregate?.["continue-on-error"] !== undefined ||
    !aggregatePermissions ||
    Object.keys(aggregatePermissions).length !== 0 ||
    aggregateSteps.length !== 1 ||
    aggregateStep0?.if !== undefined ||
    aggregateStep0?.["continue-on-error"] !== undefined
  ) {
    problems.push(`${relPath}: jobs.validate must always require both native lanes without permissions`);
  }
}

function validateLabelsWorkflow(relPath: string, doc: unknown, rootDir: string, problems: string[]): void {
  if (!isPlainObject(doc)) {
    problems.push(`${relPath}: workflow must be a YAML mapping`);
    return;
  }
  if (doc.name !== "Labels") {
    problems.push(`${relPath}: workflow name must be "Labels"`);
  }
  if (!isPlainObject(doc.permissions) || Object.keys(doc.permissions).length !== 0) {
    problems.push(`${relPath}: top-level permissions must be {}`);
  }
  const on = asRecord(doc.on);
  if (Object.hasOwn(on ?? {}, "pull_request_target")) {
    problems.push(`${relPath}: pull_request_target is forbidden (use pull_request instead)`);
  }
  const pr = asRecord(on?.pull_request);
  const prTypes = pr?.types;
  if (
    !on ||
    !Array.isArray(prTypes) ||
    !prTypes.includes("opened") ||
    !prTypes.includes("synchronize") ||
    !prTypes.includes("reopened") ||
    !prTypes.includes("edited") ||
    !isPlainObject(on.issues)
  ) {
    problems.push(`${relPath}: must trigger on pull_request (opened, synchronize, reopened, edited) and issues`);
  }
  const concurrency = asRecord(doc.concurrency);
  if (!isNonEmptyString(concurrency?.group) || concurrency?.["cancel-in-progress"] !== true) {
    problems.push(`${relPath}: concurrency.group and cancel-in-progress: true are required`);
  }
  const jobs = asRecord(doc.jobs);
  if (!jobs || Object.keys(jobs).sort().join() !== "assign-issue,assign-pr,label,pr-title") {
    problems.push(`${relPath}: expected assign-issue, assign-pr, label and pr-title jobs`);
    return;
  }
  for (const [jobName, rawJob] of Object.entries(jobs)) {
    const job = asRecord(rawJob);
    const jobPermissions = asRecord(job?.permissions);
    if (job?.["runs-on"] !== "ubuntu-24.04" || job?.["timeout-minutes"] !== 5) {
      problems.push(`${relPath}: jobs.${jobName} must run on ubuntu-24.04 with timeout-minutes: 5`);
    }
    if (jobPermissions?.contents === "write") {
      problems.push(`${relPath}: jobs.${jobName} must not grant contents: write`);
    }
    const steps = Array.isArray(job?.steps) ? job.steps : [];
    if (steps.length !== 1) {
      problems.push(`${relPath}: jobs.${jobName} must have exactly one pinned step`);
      continue;
    }
    const step = asRecord(steps[0]);
    const stepUses = typeof step?.uses === "string" ? step.uses : "";
    if (step?.run !== undefined || /^actions\/checkout@/u.test(stepUses)) {
      problems.push(`${relPath}: jobs.${jobName} must not checkout or execute shell code`);
    }
  }
  const nonForkGuard = "github.event.pull_request.head.repo.full_name == github.repository";
  const labelJob = asRecord(jobs.label);
  const labelPermissions = asRecord(labelJob?.permissions);
  const labelStep = asRecord((Array.isArray(labelJob?.steps) ? labelJob.steps : [])[0]);
  const labelWith = asRecord(labelStep?.with);
  if (
    typeof labelJob?.if !== "string" ||
    !labelJob.if.includes("github.event_name == 'pull_request'") ||
    !labelJob.if.includes(nonForkGuard) ||
    labelPermissions?.contents !== "read" ||
    labelPermissions?.["pull-requests"] !== "write" ||
    Object.keys(labelPermissions ?? {}).length !== 2 ||
    labelStep?.uses !== PINNED_LABELER ||
    labelWith?.["sync-labels"] !== false ||
    labelWith?.dot !== true
  ) {
    problems.push(
      `${relPath}: jobs.label must use pinned Labeler 7.0.0 on non-fork pull_request with contents: read and pull-requests: write`,
    );
  }
  const assignPr = asRecord(jobs["assign-pr"]);
  const assignPrPermissions = asRecord(assignPr?.permissions);
  const assignPrStep = asRecord((Array.isArray(assignPr?.steps) ? assignPr.steps : [])[0]);
  if (
    typeof assignPr?.if !== "string" ||
    !assignPr.if.includes("github.event_name == 'pull_request'") ||
    !assignPr.if.includes(nonForkGuard) ||
    assignPrPermissions?.["pull-requests"] !== "write" ||
    Object.keys(assignPrPermissions ?? {}).length !== 1 ||
    assignPrStep?.uses !== PINNED_GITHUB_SCRIPT
  ) {
    problems.push(
      `${relPath}: jobs.assign-pr must use pinned github-script on non-fork pull_request with pull-requests: write only`,
    );
  }
  const assignIssue = asRecord(jobs["assign-issue"]);
  const assignIssuePermissions = asRecord(assignIssue?.permissions);
  const assignIssueStep = asRecord((Array.isArray(assignIssue?.steps) ? assignIssue.steps : [])[0]);
  if (
    assignIssue?.if !== "github.event_name == 'issues'" ||
    assignIssuePermissions?.issues !== "write" ||
    Object.keys(assignIssuePermissions ?? {}).length !== 1 ||
    assignIssueStep?.uses !== PINNED_GITHUB_SCRIPT
  ) {
    problems.push(`${relPath}: jobs.assign-issue must use pinned github-script with issues: write only`);
  }
  const prTitle = asRecord(jobs["pr-title"]);
  const prTitlePermissions = asRecord(prTitle?.permissions);
  const prTitleStep = asRecord((Array.isArray(prTitle?.steps) ? prTitle.steps : [])[0]);
  const prTitleWith = asRecord(prTitleStep?.with);
  const prTitleScript = typeof prTitleWith?.script === "string" ? prTitleWith.script : "";
  if (
    prTitle?.if !== "github.event_name == 'pull_request'" ||
    !prTitlePermissions ||
    Object.keys(prTitlePermissions).length !== 0 ||
    prTitleStep?.uses !== PINNED_GITHUB_SCRIPT ||
    !isNonEmptyString(prTitleScript)
  ) {
    problems.push(`${relPath}: jobs.pr-title must use pinned github-script on pull_request with permissions: {}`);
    return;
  }
  if (prTitleScript.includes("${{")) {
    problems.push(`${relPath}: jobs.pr-title script must not interpolate GitHub expressions (\${{)`);
  }
  const fluidisePath = join(rootDir, "fluidise.toml");
  if (!existsSync(fluidisePath)) {
    problems.push(`${relPath}: missing fluidise.toml at ${rootDir} to verify jobs.pr-title parity`);
    return;
  }
  const fluidise = parseFluidiseConfig(readFileSync(fluidisePath, "utf8"));
  const expectedTypesLiteral = JSON.stringify(fluidise.allowedTypes).replaceAll(",", ", ");
  if (
    !prTitleScript.includes(`const ALLOWED_TYPES = ${expectedTypesLiteral};`) ||
    !prTitleScript.includes(`const MAX_TITLE_LENGTH = ${fluidise.maxTitleLength};`)
  ) {
    problems.push(`${relPath}: jobs.pr-title rules must match fluidise.toml (allowed-types and max-title-length)`);
  }
}

function validateLabelerConfig(relPath: string, doc: unknown, problems: string[]): void {
  if (!isPlainObject(doc)) {
    problems.push(`${relPath}: labeler config must be a YAML mapping`);
    return;
  }
  const mirageRules = Array.isArray(doc.mirage) ? doc.mirage : [];
  const globs = mirageRules.flatMap((entry) => {
    const rec = asRecord(entry);
    const changed = Array.isArray(rec?.["changed-files"]) ? rec["changed-files"] : [];
    return changed.flatMap((rule) => {
      const ruleRec = asRecord(rule);
      return Array.isArray(ruleRec?.["any-glob-to-any-file"]) ? ruleRec["any-glob-to-any-file"] : [];
    });
  });
  if (!globs.includes("mirage/**") || globs.includes("mirage-v2/**")) {
    problems.push(`${relPath}: mirage label must include mirage/** and must not include retired mirage-v2/**`);
  }
}

function validateReleaseWorkflow(
  relPath: string,
  doc: unknown,
  raw: string,
  rootDir: string,
  problems: string[],
): void {
  if (!isPlainObject(doc)) {
    problems.push(`${relPath}: workflow must be a YAML mapping`);
    return;
  }
  if (doc.name !== "Release") {
    problems.push(`${relPath}: workflow name must be "Release"`);
  }
  if (!isPlainObject(doc.permissions) || Object.keys(doc.permissions).length !== 0) {
    problems.push(`${relPath}: top-level permissions must be {}`);
  }
  const concurrency = asRecord(doc.concurrency);
  if (concurrency?.group !== "release" || concurrency?.["cancel-in-progress"] !== false) {
    problems.push(`${relPath}: concurrency must be { group: release, cancel-in-progress: false }`);
  }
  const on = asRecord(doc.on);
  const workflowRun = asRecord(on?.workflow_run);
  const workflows = Array.isArray(workflowRun?.workflows) ? workflowRun.workflows : [];
  const types = Array.isArray(workflowRun?.types) ? workflowRun.types : [];
  if (!workflows.includes("CI") || !types.includes("completed") || !isPlainObject(on?.workflow_dispatch)) {
    problems.push(`${relPath}: must trigger on workflow_run (CI completed) and workflow_dispatch`);
  }

  const jobs = asRecord(doc.jobs);
  if (!jobs || Object.keys(jobs).sort().join() !== "plan,publish") {
    problems.push(`${relPath}: expected exactly plan and publish jobs`);
    return;
  }

  const planJob = asRecord(jobs.plan);
  const publishJob = asRecord(jobs.publish);
  for (const [jobName, job] of [
    ["plan", planJob],
    ["publish", publishJob],
  ] as const) {
    if (job?.["runs-on"] !== "ubuntu-24.04" || typeof job?.["timeout-minutes"] !== "number") {
      problems.push(`${relPath}: jobs.${jobName} must run on ubuntu-24.04 with explicit timeout-minutes`);
    }
    const jobPermissions = asRecord(job?.permissions);
    if (
      jobPermissions?.contents !== "read" ||
      jobPermissions?.["pull-requests"] !== "read" ||
      Object.keys(jobPermissions ?? {}).length !== 2
    ) {
      problems.push(`${relPath}: jobs.${jobName} must grant only contents: read and pull-requests: read`);
    }
    const steps = Array.isArray(job?.steps) ? job.steps : [];
    const checkout = steps.map(asRecord).find((step) => typeof step?.uses === "string" && step.uses.startsWith("actions/checkout@"));
    const checkoutWith = asRecord(checkout?.with);
    if (
      checkout?.uses !== PINNED_CHECKOUT ||
      checkoutWith?.["persist-credentials"] !== false ||
      checkoutWith?.["fetch-depth"] !== 0
    ) {
      problems.push(
        `${relPath}: jobs.${jobName} requires pinned actions/checkout with persist-credentials: false and fetch-depth: 0`,
      );
    }
  }

  if (
    typeof planJob?.if !== "string" ||
    !planJob.if.includes("github.event.workflow_run.head_repository.full_name == github.repository") ||
    !planJob.if.includes("github.event.workflow_run.event == 'push'") ||
    !planJob.if.includes("github.event.workflow_run.head_branch == 'main'") ||
    !planJob.if.includes("github.event.workflow_run.conclusion == 'success'")
  ) {
    problems.push(`${relPath}: jobs.plan must restrict workflow_run to same-repo successful pushes to main`);
  }
  if (planJob?.environment !== undefined) {
    problems.push(`${relPath}: jobs.plan must not attach an environment`);
  }
  const planSteps = Array.isArray(planJob?.steps) ? planJob.steps : [];
  if (planSteps.map(asRecord).some((s) => typeof s?.uses === "string" && s.uses.startsWith("actions/create-github-app-token@"))) {
    problems.push(`${relPath}: actions/create-github-app-token is forbidden in jobs.plan`);
  }
  if (!raw.includes('"$GIT_REF" != "refs/heads/main"')) {
    problems.push(`${relPath}: jobs.plan must reject off-main workflow_dispatch`);
  }

  if (publishJob?.environment !== "release") {
    problems.push(`${relPath}: jobs.publish must require environment: release`);
  }
  const publishNeeds = Array.isArray(publishJob?.needs) ? publishJob.needs : [];
  if (publishNeeds.join() !== "plan") {
    problems.push(`${relPath}: jobs.publish must need [plan]`);
  }
  if (
    typeof publishJob?.if !== "string" ||
    !publishJob.if.includes("needs.plan.outputs.action != 'none'") ||
    !publishJob.if.includes("inputs.dry_run == true")
  ) {
    problems.push(`${relPath}: jobs.publish must skip when action == 'none' or dry_run == true`);
  }
  const publishSteps = Array.isArray(publishJob?.steps) ? publishJob.steps : [];
  const appTokenStep = publishSteps
    .map(asRecord)
    .find((s) => typeof s?.uses === "string" && s.uses.startsWith("actions/create-github-app-token@"));
  if (appTokenStep?.uses !== PINNED_APP_TOKEN) {
    problems.push(`${relPath}: jobs.publish must use pinned actions/create-github-app-token`);
  }
  if (!raw.includes("sha256sum -c")) {
    problems.push(`${relPath}: jobs.publish must verify git-cliff archive with sha256sum -c`);
  }
  const releaseScriptPath = join(rootDir, "scripts/release.ts");
  if (existsSync(releaseScriptPath)) {
    const releaseScript = readFileSync(releaseScriptPath, "utf8");
    if (!releaseScript.includes("expectedHeadOid")) {
      problems.push(`${relPath}: scripts/release.ts must pass expectedHeadOid to createCommitOnBranch`);
    }
  }
}

export function checkGithubYaml(rootDir = DEFAULT_ROOT): { filesChecked: number; problems: string[] } {
  const githubDir = join(rootDir, ".github");
  const files = collectYamlFiles(githubDir, rootDir);
  const problems: string[] = [];
  let hasRequiredWorkflow = false;
  const workflowFiles: string[] = [];

  for (const relPath of files) {
    if (relPath === REQUIRED_WORKFLOW) hasRequiredWorkflow = true;
    if (relPath.startsWith(".github/workflows/")) workflowFiles.push(relPath);
    const raw = readFileSync(join(rootDir, relPath), "utf8");
    let doc: unknown;
    try {
      doc = parse(raw);
    } catch (error) {
      problems.push(`${relPath}: invalid YAML (${error instanceof Error ? error.message : String(error)})`);
      continue;
    }

    if (/^\.github\/ISSUE_TEMPLATE\/config\.ya?ml$/i.test(relPath)) {
      validateIssueTemplateConfig(relPath, doc, problems);
    } else if (/^\.github\/ISSUE_TEMPLATE\/[^/]+\.ya?ml$/i.test(relPath)) {
      validateIssueForm(relPath, doc, problems);
    } else if (relPath === REQUIRED_WORKFLOW) {
      validateCiWorkflow(relPath, doc, problems);
    } else if (relPath === LABELS_WORKFLOW) {
      validateLabelsWorkflow(relPath, doc, rootDir, problems);
    } else if (relPath === RELEASE_WORKFLOW) {
      validateReleaseWorkflow(relPath, doc, raw, rootDir, problems);
    } else if (relPath === LABELER_CONFIG) {
      validateLabelerConfig(relPath, doc, problems);
    }
  }

  if (!hasRequiredWorkflow) {
    problems.push(`missing required workflow ${REQUIRED_WORKFLOW}`);
  }
  const forbiddenWorkflows = workflowFiles.filter(
    (w) => w !== REQUIRED_WORKFLOW && w !== LABELS_WORKFLOW && w !== RELEASE_WORKFLOW,
  );
  for (const wf of forbiddenWorkflows) {
    problems.push(`${wf}: unexpected or retired workflow forbidden (only ci.yml, labels.yml, and release.yml are allowed)`);
  }

  return { filesChecked: files.length, problems };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { filesChecked, problems } = checkGithubYaml();
  for (const problem of problems) console.log(`FAIL ${problem}`);
  console.log(`github yaml: ${filesChecked} files checked, ${problems.length} problems`);
  if (problems.length > 0) process.exit(1);
}
