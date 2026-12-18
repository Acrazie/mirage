#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REQUIRED_WORKFLOW = ".github/workflows/ci.yml";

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
  const validateJob = doc.jobs?.validate;
  if (!isPlainObject(validateJob) || !Array.isArray(validateJob.steps)) {
    problems.push(`${relPath}: jobs.validate must exist with steps`);
    return;
  }
  if (validateJob.permissions?.contents !== "read") {
    problems.push(`${relPath}: jobs.validate.permissions.contents must be "read"`);
  }
  const runsDagger = validateJob.steps.some(
    (step) => isPlainObject(step) && typeof step.uses === "string" && step.uses.startsWith("dagger/dagger-for-github@"),
  );
  if (!runsDagger) {
    problems.push(`${relPath}: jobs.validate must use dagger/dagger-for-github@`);
  }
}

export function checkGithubYaml(rootDir = DEFAULT_ROOT) {
  const githubDir = join(rootDir, ".github");
  const files = collectYamlFiles(githubDir, rootDir);
  const problems = [];
  let hasRequiredWorkflow = false;

  for (const relPath of files) {
    if (relPath === REQUIRED_WORKFLOW) hasRequiredWorkflow = true;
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
    }
  }

  if (!hasRequiredWorkflow) {
    problems.push(`missing required workflow ${REQUIRED_WORKFLOW}`);
  }

  return { filesChecked: files.length, problems };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { filesChecked, problems } = checkGithubYaml();
  for (const problem of problems) console.log(`FAIL ${problem}`);
  console.log(`github yaml: ${filesChecked} files checked, ${problems.length} problems`);
  if (problems.length > 0) process.exit(1);
}
