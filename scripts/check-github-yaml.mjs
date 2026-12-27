#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { parseFluidiseConfig } from "./check-pr-ready.mjs";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REQUIRED_WORKFLOW = ".github/workflows/ci.yml";
const LABELS_WORKFLOW = ".github/workflows/labels.yml";
const LABELER_CONFIG = ".github/labeler.yml";
const PINNED_LABELER = "actions/labeler@bf12e9b00b37c5c0ca2b87b79b2daf7891dbda13";
const PINNED_GITHUB_SCRIPT = "actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3";

const ISSUE_FORM_ITEM_KEYS = new Set(["type", "id", "attributes", "validations"]);
const ISSUE_FORM_TYPES = {
  markdown: { requiredAttributes: ["value"], nonEmptyArrays: [] },
  textarea: { requiredAttributes: ["label"], nonEmptyArrays: [] },
  input: { requiredAttributes: ["label"], nonEmptyArrays: [] },
  dropdown: { requiredAttributes: ["label", "options"], nonEmptyArrays: ["options"] },
  checkboxes: { requiredAttributes: ["label", "options"], nonEmptyArrays: ["options"] },
};

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;

function collectYamlFiles(dir, rootDir) {
  if (!existsSync(dir)) return [];
  const results = [];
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

function validateIssueTemplateConfig(relPath, doc, problems) {
  if (!isPlainObject(doc) || typeof doc.blank_issues_enabled !== "boolean") {
    problems.push(`${relPath}: blank_issues_enabled must be a boolean`);
  }
}

function validateIssueForm(relPath, doc, problems) {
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
    const spec = ISSUE_FORM_TYPES[item.type];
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

function validateCiWorkflow(relPath, doc, problems) {
  if (!isPlainObject(doc)) {
    problems.push(`${relPath}: workflow must be a YAML mapping`);
    return;
  }
  if (!isPlainObject(doc.permissions) || Object.keys(doc.permissions).length !== 0) {
    problems.push(`${relPath}: top-level permissions must be {}`);
  }
  if (!isPlainObject(doc.on) || !Object.hasOwn(doc.on, "pull_request") || doc.on.pull_request !== null) {
    problems.push(`${relPath}: on.pull_request must be present and unfiltered`);
  }
  const branches = doc.on?.push?.branches;
  if (!Array.isArray(branches) || branches.length !== 1 || branches[0] !== "main") {
    problems.push(`${relPath}: on.push.branches must be ["main"]`);
  }
  if (!isNonEmptyString(doc.concurrency?.group)) {
    problems.push(`${relPath}: concurrency.group must be a non-empty string`);
  }
  if (doc.concurrency?.["cancel-in-progress"] !== "${{ github.event_name == 'pull_request' }}") {
    problems.push(`${relPath}: concurrency.cancel-in-progress must be "\${{ github.event_name == 'pull_request' }}"`);
  }
  if (doc.on?.workflow_dispatch !== null) problems.push(`${relPath}: workflow_dispatch must be enabled`);
  if (Object.keys(doc.jobs ?? {}).sort().join() !== "amd64,arm64,validate") {
    problems.push(`${relPath}: expected amd64, arm64 and validate jobs`);
  }
  for (const [platform, runner] of Object.entries({ amd64: "ubuntu-24.04", arm64: "ubuntu-24.04-arm" })) {
    const job = doc.jobs?.[platform];
    if (job?.["runs-on"] !== runner || job?.["timeout-minutes"] !== 25 ||
        job?.if !== undefined || job?.needs !== undefined || job?.strategy !== undefined ||
        job?.["continue-on-error"] !== undefined) {
      problems.push(`${relPath}: jobs.${platform} must be an unconditional native lane on ${runner}`);
    }
    if (job?.permissions?.contents !== "read" || Object.keys(job.permissions).length !== 1) {
      problems.push(`${relPath}: jobs.${platform} must grant only contents: read`);
    }
    const [checkout, lane] = Array.isArray(job?.steps) ? job.steps : [];
    if (!/^actions\/checkout@[a-f0-9]{40}$/u.test(checkout?.uses ?? "") ||
        checkout?.with?.["persist-credentials"] !== false || checkout?.with?.["fetch-depth"] !== 2 ||
        Object.keys(checkout?.with ?? {}).length !== 2) {
      problems.push(`${relPath}: jobs.${platform} requires pinned checkout with no persisted credentials`);
    }
    if (job?.steps?.length !== 2 || lane?.uses !== "./.github/actions/native-ci" ||
        lane?.with?.platform !== platform || lane.id !== "native" ||
        lane?.if !== undefined || lane?.["continue-on-error"] !== undefined ||
        job?.outputs?.receipt !== "${{ steps.native.outputs.receipt }}") {
      problems.push(`${relPath}: jobs.${platform} requires the shared lane and its receipt`);
    }
  }
  const aggregate = doc.jobs?.validate;
  if (aggregate?.if !== "${{ always() }}" || aggregate?.name !== "validate" ||
      !Array.isArray(aggregate.needs) || [...aggregate.needs].sort().join() !== "amd64,arm64" ||
      aggregate?.["continue-on-error"] !== undefined || !isPlainObject(aggregate.permissions) ||
      Object.keys(aggregate.permissions).length !== 0 || aggregate?.steps?.length !== 1 ||
      aggregate.steps[0]?.if !== undefined || aggregate.steps[0]?.["continue-on-error"] !== undefined) {
    problems.push(`${relPath}: jobs.validate must always require both native lanes without permissions`);
  }
}

function validateLabelsWorkflow(relPath, doc, rootDir, problems) {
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
  if (Object.hasOwn(doc.on ?? {}, "pull_request_target")) {
    problems.push(`${relPath}: pull_request_target is forbidden (use pull_request instead)`);
  }
  const prTypes = doc.on?.pull_request?.types;
  if (!isPlainObject(doc.on) || !Array.isArray(prTypes) || !prTypes.includes("opened") ||
      !prTypes.includes("synchronize") || !prTypes.includes("reopened") || !prTypes.includes("edited") ||
      !isPlainObject(doc.on.issues)) {
    problems.push(`${relPath}: must trigger on pull_request (opened, synchronize, reopened, edited) and issues`);
  }
  if (!isNonEmptyString(doc.concurrency?.group) || doc.concurrency?.["cancel-in-progress"] !== true) {
    problems.push(`${relPath}: concurrency.group and cancel-in-progress: true are required`);
  }
  if (Object.keys(doc.jobs ?? {}).sort().join() !== "assign-issue,assign-pr,label,pr-title") {
    problems.push(`${relPath}: expected assign-issue, assign-pr, label and pr-title jobs`);
    return;
  }
  for (const [jobName, job] of Object.entries(doc.jobs)) {
    if (job?.["runs-on"] !== "ubuntu-24.04" || job?.["timeout-minutes"] !== 5) {
      problems.push(`${relPath}: jobs.${jobName} must run on ubuntu-24.04 with timeout-minutes: 5`);
    }
    if (job?.permissions?.contents === "write") {
      problems.push(`${relPath}: jobs.${jobName} must not grant contents: write`);
    }
    const steps = Array.isArray(job?.steps) ? job.steps : [];
    if (steps.length !== 1) {
      problems.push(`${relPath}: jobs.${jobName} must have exactly one pinned step`);
      continue;
    }
    const step = steps[0];
    if (step?.run !== undefined || /^actions\/checkout@/u.test(step?.uses ?? "")) {
      problems.push(`${relPath}: jobs.${jobName} must not checkout or execute shell code`);
    }
  }
  const nonForkGuard = "github.event.pull_request.head.repo.full_name == github.repository";
  const labelJob = doc.jobs.label;
  if (typeof labelJob?.if !== "string" || !labelJob.if.includes("github.event_name == 'pull_request'") ||
      !labelJob.if.includes(nonForkGuard) ||
      labelJob?.permissions?.contents !== "read" ||
      labelJob?.permissions?.["pull-requests"] !== "write" ||
      Object.keys(labelJob?.permissions ?? {}).length !== 2 ||
      labelJob?.steps?.[0]?.uses !== PINNED_LABELER ||
      labelJob?.steps?.[0]?.with?.["sync-labels"] !== false ||
      labelJob?.steps?.[0]?.with?.dot !== true) {
    problems.push(`${relPath}: jobs.label must use pinned Labeler 7.0.0 on non-fork pull_request with contents: read and pull-requests: write`);
  }
  const assignPr = doc.jobs["assign-pr"];
  if (typeof assignPr?.if !== "string" || !assignPr.if.includes("github.event_name == 'pull_request'") ||
      !assignPr.if.includes(nonForkGuard) ||
      assignPr?.permissions?.["pull-requests"] !== "write" ||
      Object.keys(assignPr?.permissions ?? {}).length !== 1 ||
      assignPr?.steps?.[0]?.uses !== PINNED_GITHUB_SCRIPT) {
    problems.push(`${relPath}: jobs.assign-pr must use pinned github-script on non-fork pull_request with pull-requests: write only`);
  }
  const assignIssue = doc.jobs["assign-issue"];
  if (assignIssue?.if !== "github.event_name == 'issues'" ||
      assignIssue?.permissions?.issues !== "write" ||
      Object.keys(assignIssue?.permissions ?? {}).length !== 1 ||
      assignIssue?.steps?.[0]?.uses !== PINNED_GITHUB_SCRIPT) {
    problems.push(`${relPath}: jobs.assign-issue must use pinned github-script with issues: write only`);
  }
  const prTitle = doc.jobs["pr-title"];
  const prTitleScript = prTitle?.steps?.[0]?.with?.script ?? "";
  if (prTitle?.if !== "github.event_name == 'pull_request'" ||
      !isPlainObject(prTitle?.permissions) || Object.keys(prTitle.permissions).length !== 0 ||
      prTitle?.steps?.[0]?.uses !== PINNED_GITHUB_SCRIPT ||
      !isNonEmptyString(prTitleScript)) {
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
  if (!prTitleScript.includes(`const ALLOWED_TYPES = ${expectedTypesLiteral};`) ||
      !prTitleScript.includes(`const MAX_TITLE_LENGTH = ${fluidise.maxTitleLength};`)) {
    problems.push(`${relPath}: jobs.pr-title rules must match fluidise.toml (allowed-types and max-title-length)`);
  }
}

function validateLabelerConfig(relPath, doc, problems) {
  if (!isPlainObject(doc)) {
    problems.push(`${relPath}: labeler config must be a YAML mapping`);
    return;
  }
  const mirageRules = Array.isArray(doc.mirage) ? doc.mirage : [];
  const globs = mirageRules.flatMap((entry) =>
    (Array.isArray(entry?.["changed-files"]) ? entry["changed-files"] : [])
      .flatMap((rule) => (Array.isArray(rule?.["any-glob-to-any-file"]) ? rule["any-glob-to-any-file"] : [])),
  );
  if (!globs.includes("mirage/**") || globs.includes("mirage-v2/**")) {
    problems.push(`${relPath}: mirage label must include mirage/** and must not include retired mirage-v2/**`);
  }
}

export function checkGithubYaml(rootDir = DEFAULT_ROOT) {
  const githubDir = join(rootDir, ".github");
  const files = collectYamlFiles(githubDir, rootDir);
  const problems = [];
  let hasRequiredWorkflow = false;
  const workflowFiles = [];

  for (const relPath of files) {
    if (relPath === REQUIRED_WORKFLOW) hasRequiredWorkflow = true;
    if (relPath.startsWith(".github/workflows/")) workflowFiles.push(relPath);
    const raw = readFileSync(join(rootDir, relPath), "utf8");
    let doc;
    try {
      doc = parse(raw);
    } catch (error) {
      problems.push(`${relPath}: invalid YAML (${error.message})`);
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
    } else if (relPath === LABELER_CONFIG) {
      validateLabelerConfig(relPath, doc, problems);
    }
  }

  if (!hasRequiredWorkflow) {
    problems.push(`missing required workflow ${REQUIRED_WORKFLOW}`);
  }
  const forbiddenWorkflows = workflowFiles.filter((w) => w !== REQUIRED_WORKFLOW && w !== LABELS_WORKFLOW);
  for (const wf of forbiddenWorkflows) {
    problems.push(`${wf}: unexpected or retired workflow forbidden (only ci.yml and labels.yml are allowed)`);
  }

  return { filesChecked: files.length, problems };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { filesChecked, problems } = checkGithubYaml();
  for (const problem of problems) console.log(`FAIL ${problem}`);
  console.log(`github yaml: ${filesChecked} files checked, ${problems.length} problems`);
  if (problems.length > 0) process.exit(1);
}
