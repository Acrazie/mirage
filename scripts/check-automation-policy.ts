#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { parseImagesFile } from "./check-ci-native.ts";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export const EXPECTED_RENOVATE_GROUPS = [
  "bun",
  "ci-tools",
  "dagger-cli-and-engine",
  "dagger-typescript",
  "github-actions",
  "javascript-libraries",
  "node-compatibility",
];

export const LINKED_SURFACES = [
  { group: "bun", path: "package.json", key: "engines.bun", role: "minimum" },
  { group: "bun", path: "package.json", key: "devDependencies.@types/bun", role: "types" },
  { group: "bun", path: ".dagger/package.json", key: "dagger.runtime", role: "sdk-runtime" },
  { group: "bun", path: ".dagger/package.json", key: "dagger.baseImage", role: "sdk-image" },
  { group: "bun", path: ".dagger/src/images.ts", key: "images.bun", role: "root-image" },
  { group: "bun", path: ".dagger/src/images.ts", key: "images.sdk", role: "sdk-image" },
  { group: "bun", path: "scripts/check-ci-native.ts", key: "Bun.version", role: "runner-check" },
  { group: "node-compatibility", path: ".dagger/src/images.ts", key: "images.node24", role: "node24-image" },
  { group: "node-compatibility", path: ".dagger/src/images.ts", key: "images.node26", role: "node26-image" },
  { group: "node-compatibility", path: ".node-version", key: "line1", role: "local-node-major" },
  { group: "dagger-cli-and-engine", path: "dagger.json", key: "engineVersion", role: "engine" },
  { group: "dagger-cli-and-engine", path: ".github/actions/native-ci/action.yml", key: "runs.steps[0].with.version", role: "cli" },
  { group: "dagger-typescript", path: ".dagger/package.json", key: "dependencies.typescript", role: "sdk-ts" },
  { group: "github-actions", path: ".github/workflows/ci.yml", key: "actions/checkout", role: "action-sha" },
  { group: "github-actions", path: ".github/actions/native-ci/action.yml", key: "dagger/dagger-for-github", role: "action-sha" },
  { group: "github-actions", path: ".github/actions/native-ci/action.yml", key: "actions/upload-artifact", role: "action-sha" },
  { group: "github-actions", path: ".github/workflows/labels.yml", key: "actions/labeler", role: "action-sha" },
  { group: "github-actions", path: ".github/workflows/labels.yml", key: "actions/github-script", role: "action-sha" },
  { group: "github-actions", path: ".github/workflows/release.yml", key: "actions/checkout", role: "action-sha" },
  { group: "github-actions", path: ".github/workflows/release.yml", key: "actions/create-github-app-token", role: "action-sha" },
  { group: "ci-tools", path: ".github/workflows/release.yml", key: "GIT_CLIFF_VERSION+GIT_CLIFF_SHA256", role: "git-cliff-release" },
  { group: "ci-tools", path: ".dagger/src/images.ts", key: "images.shellcheck", role: "shellcheck-image" },
  { group: "ci-tools", path: ".dagger/src/images.ts", key: "images.actionlint", role: "actionlint-image" },
];

export interface TrustedExpectations {
  bunVersion: string;
  bunMinimum: string;
  nodeMajors: number[];
  localNodeMajor: string;
  daggerVersion: string;
  daggerTypeScript: string;
  actions: Record<string, { sha: string; release: string }>;
  gitCliff: { version: string; sha256: string };
  requiredArchitectures: string[];
}

export const DEFAULT_TRUSTED_EXPECTATIONS: TrustedExpectations = {
  bunVersion: "1.5.0",
  bunMinimum: ">=1.5.0",
  nodeMajors: [24, 26],
  localNodeMajor: "26",
  daggerVersion: "v0.21.11",
  daggerTypeScript: "5.9.3",
  actions: {
    "actions/checkout": { sha: "3d3c42e5aac5ba805825da76410c181273ba90b1", release: "v7.0.1" },
    "dagger/dagger-for-github": { sha: "27b130bf0f79a7f6fbbbe0fbca6760dc9bb40a77", release: "v8.4.1" },
    "actions/upload-artifact": { sha: "cf430e030ddbb5b0abf93d22962f4752f3646cd9", release: "v7.0.0" },
    "actions/labeler": { sha: "bf12e9b00b37c5c0ca2b87b79b2daf7891dbda13", release: "v7.0.0" },
    "actions/github-script": { sha: "3a2844b7e9c422d3c10d287c895573f7108da1b3", release: "v9.0.0" },
    "actions/create-github-app-token": { sha: "acaece7d8da19e4b5d04e168913c70a76932682e", release: "v3.5.0" },
  },
  gitCliff: {
    version: "2.14.2",
    sha256: "fa21e2fc70046fcfd0e43e5e4613873ab799aff3d9dc8559c00d31b270e417d0",
  },
  requiredArchitectures: ["amd64", "arm64"],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function scanAutomergeFlags(node: unknown, path: string, problems: string[]): void {
  if (node === null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((item, idx) => scanAutomergeFlags(item, `${path}[${idx}]`, problems));
    return;
  }
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const nextPath = path ? `${path}.${key}` : key;
    if ((key === "automerge" || key === "platformAutomerge") && value === true) {
      problems.push(`Forbidden auto-merge enabled at ${nextPath}`);
    }
    if (key === "labels" && Array.isArray(value) && value.some((l) => /automerge/i.test(String(l)))) {
      problems.push(`Forbidden automerge label at ${nextPath}`);
    }
    if (key === "extends" && Array.isArray(value) && value.some((e) => /automerge/i.test(String(e)))) {
      problems.push(`Forbidden automerge preset inherited at ${nextPath}`);
    }
    scanAutomergeFlags(value, nextPath, problems);
  }
}

export function validateRenovateConfig(config: unknown): string[] {
  const problems: string[] = [];
  if (!isRecord(config)) {
    return ["Renovate config must be a JSON object"];
  }
  scanAutomergeFlags(config, "", problems);
  if (config.platformAutomerge !== false) problems.push("platformAutomerge must be explicitly false");
  if (config.automerge !== false) problems.push("automerge must be explicitly false");
  if (config.timezone !== "Europe/Paris") problems.push('timezone must be "Europe/Paris"');
  if (!Array.isArray(config.schedule) || !config.schedule.includes("before 8am on monday")) {
    problems.push('schedule must include "before 8am on monday"');
  }
  if (config.prConcurrentLimit !== 3) problems.push("prConcurrentLimit must be 3");
  if (config.prHourlyLimit !== 2) problems.push("prHourlyLimit must be 2");
  if (config.minimumReleaseAge !== "3 days") problems.push('minimumReleaseAge must be "3 days"');
  const lockMaint = isRecord(config.lockFileMaintenance) ? config.lockFileMaintenance : null;
  if (lockMaint?.enabled !== true || lockMaint?.automerge !== false) {
    problems.push("lockFileMaintenance must be enabled with automerge: false");
  }
  const vulnAlerts = isRecord(config.vulnerabilityAlerts) ? config.vulnerabilityAlerts : null;
  if (vulnAlerts?.enabled !== true || vulnAlerts?.automerge !== false) {
    problems.push("vulnerabilityAlerts must be enabled with automerge: false");
  }

  const rules = Array.isArray(config.packageRules) ? config.packageRules.filter(isRecord) : [];
  const hasMajorGate = rules.some(
    (r) => Array.isArray(r.matchUpdateTypes) && r.matchUpdateTypes.includes("major") && r.dependencyDashboardApproval === true,
  );
  if (!hasMajorGate) {
    problems.push("Major updates must require dependencyDashboardApproval: true");
  }

  const groupNames = [...new Set(rules.map((r) => r.groupName).filter((g): g is string => typeof g === "string" && g.length > 0))].sort();
  if (JSON.stringify(groupNames) !== JSON.stringify(EXPECTED_RENOVATE_GROUPS)) {
    problems.push(`Renovate groups mismatch: got [${groupNames.join(", ")}], expected [${EXPECTED_RENOVATE_GROUPS.join(", ")}]`);
  }

  const owners = new Map<string, string>();
  for (const rule of rules) {
    const pkgs = Array.isArray(rule.matchPackageNames) ? rule.matchPackageNames : [];
    if (pkgs.includes("python")) {
      problems.push("Retired python dependency must not appear in Renovate packageRules");
    }
    if (typeof rule.groupName !== "string") continue;
    for (const rawPkg of pkgs) {
      const pkg = String(rawPkg);
      const prev = owners.get(pkg);
      if (prev && prev !== rule.groupName) {
        problems.push(`Cross-group collision for package "${pkg}": ${prev} vs ${rule.groupName}`);
      }
      owners.set(pkg, rule.groupName);
    }
  }

  const managers = Array.isArray(config.customManagers) ? config.customManagers.filter(isRecord) : [];
  if (managers.length < 4) {
    problems.push("customManagers must cover Dagger, OCI images, and SDK runtime");
  }
  for (const manager of managers) {
    const matchStrings = Array.isArray(manager.matchStrings) ? manager.matchStrings : [];
    if (matchStrings.some((pattern) => /\bpython\b/u.test(String(pattern)))) {
      problems.push("Retired python image must not appear in Renovate customManagers");
    }
  }

  return problems;
}

function getParisParts(isoTimestamp: string): { weekday: string; day: number; hour: number; minute: number } {
  const date = new Date(isoTimestamp);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    weekday: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    weekday: parts.weekday ?? "",
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
  };
}

export interface ProposalEvent {
  now: string;
  kind: string;
  dependency: string;
  targetVersion: string;
  isMajor?: boolean;
  releaseAgeDays?: number;
  approval?: { dependency: string; targetVersion: string } | null;
  actor?: string;
}

export interface ProposalState {
  openOrdinaryPrs?: number;
  createdThisHour?: number;
  botHasUpstreamWrite?: boolean;
}

export function evaluateRenovateProposal(
  policy: Record<string, unknown>,
  event: ProposalEvent,
  state: ProposalState,
): { decision: string; reason: string; automerge: boolean } {
  const policyErrors = validateRenovateConfig(policy);
  if (policyErrors.length > 0) {
    return { decision: "reject", reason: policyErrors[0] ?? "invalid policy", automerge: false };
  }

  const { now, kind, dependency, targetVersion, isMajor = false, releaseAgeDays = 0, approval = null, actor = "fork-bot" } = event;
  const { openOrdinaryPrs = 0, createdThisHour = 0, botHasUpstreamWrite = false } = state;

  if (botHasUpstreamWrite || actor !== "fork-bot") {
    return { decision: "reject", reason: "Proposal actor must be fork-only without upstream write access", automerge: false };
  }

  if (kind === "security") {
    if (isMajor) {
      if (!approval || approval.dependency !== dependency || approval.targetVersion !== targetVersion) {
        return {
          decision: "alert-hold-major",
          reason: `Security major update ${dependency}@${targetVersion} raised promptly outside routine window and held for exact human approval`,
          automerge: false,
        };
      }
      return {
        decision: "propose",
        reason: `Approved security major update ${dependency}@${targetVersion} proposed via fork PR`,
        automerge: false,
      };
    }
    return {
      decision: "propose",
      reason: `Security alert ${dependency}@${targetVersion} bypasses routine schedule, age, and cap limits without automerge`,
      automerge: false,
    };
  }

  const paris = getParisParts(now);

  if (kind === "lockfile-maintenance") {
    if (paris.day !== 1 || paris.hour >= 8) {
      return { decision: "wait", reason: "Outside monthly lockfile maintenance window (1st of month before 08:00 Europe/Paris)", automerge: false };
    }
    return { decision: "propose", reason: "Monthly lockfile maintenance proposed within window", automerge: false };
  }

  if (paris.weekday !== "Mon" || paris.hour >= 8) {
    return { decision: "wait", reason: "Outside ordinary schedule (Monday before 08:00 Europe/Paris)", automerge: false };
  }
  if (releaseAgeDays < 3) {
    return { decision: "wait", reason: `Release age ${releaseAgeDays}d is below 3-day minimum`, automerge: false };
  }
  const concurrentLimit = typeof policy.prConcurrentLimit === "number" ? policy.prConcurrentLimit : 3;
  const hourlyLimit = typeof policy.prHourlyLimit === "number" ? policy.prHourlyLimit : 2;
  if (openOrdinaryPrs >= concurrentLimit) {
    return { decision: "wait", reason: `Concurrent PR cap reached (${openOrdinaryPrs}/${concurrentLimit})`, automerge: false };
  }
  if (createdThisHour >= hourlyLimit) {
    return { decision: "wait", reason: `Hourly PR cap reached (${createdThisHour}/${hourlyLimit})`, automerge: false };
  }

  if (isMajor) {
    if (!approval || approval.dependency !== dependency || approval.targetVersion !== targetVersion) {
      return {
        decision: "hold-major",
        reason: `Major migration ${dependency}@${targetVersion} requires attributable human approval for exact dependency and version`,
        automerge: false,
      };
    }
  }

  return { decision: "propose", reason: `Ordinary proposal ${dependency}@${targetVersion} allowed via fork PR`, automerge: false };
}

export interface PreflightSnapshot {
  autoMergeRequest?: boolean;
  mergeQueueEntry?: boolean;
  labels?: string[];
  activeAutoMergeWorkflow?: boolean;
  rearmDetected?: boolean;
  cleanDirectMergePath?: boolean;
  enableFallbackTriggered?: boolean;
  mergeAuthorized?: boolean;
  neutralizationAuthorized?: boolean;
  neutralized?: boolean;
  recheckConfirmed?: boolean;
}

export function evaluateAutomationPreflight(snapshot: PreflightSnapshot): { ok: boolean; blocked: boolean; hazards: string[] } {
  const hazards: string[] = [];
  if (snapshot.autoMergeRequest) hazards.push("armed autoMergeRequest present");
  if (snapshot.mergeQueueEntry) hazards.push("active mergeQueueEntry present");
  if (Array.isArray(snapshot.labels) && snapshot.labels.some((l) => /automerge/i.test(l))) {
    hazards.push("automerge label present");
  }
  if (snapshot.activeAutoMergeWorkflow) hazards.push("active automerge workflow on default branch");
  if (snapshot.rearmDetected) hazards.push("workflow rearmed auto-merge after disarming");
  if (snapshot.cleanDirectMergePath && !snapshot.mergeAuthorized) {
    hazards.push("CLEAN direct-merge path armed without explicit merge authorization");
  }
  if (snapshot.enableFallbackTriggered && !snapshot.mergeAuthorized) {
    hazards.push("fallback merge path after failed enable attempt");
  }

  if (hazards.length > 0) {
    if (snapshot.neutralizationAuthorized && snapshot.neutralized && snapshot.recheckConfirmed && !snapshot.rearmDetected) {
      return { ok: true, blocked: false, hazards: [] };
    }
    return { ok: false, blocked: true, hazards };
  }
  return { ok: true, blocked: false, hazards: [] };
}

export function extractLinkedSurfaces(rootDir: string = DEFAULT_ROOT) {
  const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8")) as Record<string, unknown>;
  const sdkPkg = JSON.parse(readFileSync(join(rootDir, ".dagger/package.json"), "utf8")) as Record<string, unknown>;
  const daggerJson = JSON.parse(readFileSync(join(rootDir, "dagger.json"), "utf8")) as Record<string, unknown>;
  const nodeVersion = readFileSync(join(rootDir, ".node-version"), "utf8").trim();
  const imagesRaw = readFileSync(join(rootDir, ".dagger/src/images.ts"), "utf8");
  const ciNativeRaw = readFileSync(join(rootDir, "scripts/check-ci-native.ts"), "utf8");
  const indexRaw = readFileSync(join(rootDir, ".dagger/src/index.ts"), "utf8");
  const actionYml = parseYaml(readFileSync(join(rootDir, ".github/actions/native-ci/action.yml"), "utf8")) as Record<string, unknown>;
  const ciYml = parseYaml(readFileSync(join(rootDir, ".github/workflows/ci.yml"), "utf8")) as Record<string, unknown>;
  const labelsYml = parseYaml(readFileSync(join(rootDir, ".github/workflows/labels.yml"), "utf8")) as Record<string, unknown>;
  const releaseRaw = readFileSync(join(rootDir, ".github/workflows/release.yml"), "utf8");
  const releaseYml = parseYaml(releaseRaw) as Record<string, unknown>;

  const images = parseImagesFile(imagesRaw);

  const actions: Record<string, string> = {};
  const actionOccurrences: Array<{ file: string; name: string; sha: string }> = [];
  const recordAction = (file: string, uses: unknown): void => {
    const match = typeof uses === "string" ? uses.match(/^([^@]+)@([a-f0-9]{40})$/u) : null;
    if (match?.[1] !== undefined && match[2] !== undefined) {
      actions[match[1]] = match[2];
      actionOccurrences.push({ file, name: match[1], sha: match[2] });
    }
  };
  const ciJobs = isRecord(ciYml.jobs) ? ciYml.jobs : {};
  for (const lane of ["amd64", "arm64"]) {
    const job = isRecord(ciJobs[lane]) ? ciJobs[lane] : {};
    const steps = Array.isArray(job.steps) ? job.steps : [];
    const first = isRecord(steps[0]) ? steps[0] : {};
    recordAction(".github/workflows/ci.yml", first.uses);
  }
  const actionRuns = isRecord(actionYml.runs) ? actionYml.runs : {};
  const actionSteps = Array.isArray(actionRuns.steps) ? actionRuns.steps : [];
  for (const step of actionSteps) {
    if (isRecord(step)) recordAction(".github/actions/native-ci/action.yml", step.uses);
  }
  const labelJobs = isRecord(labelsYml.jobs) ? labelsYml.jobs : {};
  for (const job of Object.values(labelJobs)) {
    const steps = isRecord(job) && Array.isArray(job.steps) ? job.steps : [];
    for (const step of steps) {
      if (isRecord(step)) recordAction(".github/workflows/labels.yml", step.uses);
    }
  }
  const releaseJobs = isRecord(releaseYml.jobs) ? releaseYml.jobs : {};
  for (const job of Object.values(releaseJobs)) {
    const steps = isRecord(job) && Array.isArray(job.steps) ? job.steps : [];
    for (const step of steps) {
      if (isRecord(step)) recordAction(".github/workflows/release.yml", step.uses);
    }
  }

  const gitCliffVersion = releaseRaw.match(/GIT_CLIFF_VERSION="(\d+\.\d+\.\d+)"/u)?.[1] ?? null;
  const gitCliffSha256 = releaseRaw.match(/GIT_CLIFF_SHA256="([a-f0-9]{64})"/u)?.[1] ?? null;

  const pkgEngines = isRecord(pkg.engines) ? pkg.engines : {};
  const pkgDevDeps = isRecord(pkg.devDependencies) ? pkg.devDependencies : {};
  const sdkDagger = isRecord(sdkPkg.dagger) ? sdkPkg.dagger : {};
  const sdkDeps = isRecord(sdkPkg.dependencies) ? sdkPkg.dependencies : {};
  const firstActionStep = isRecord(actionSteps[0]) ? actionSteps[0] : {};
  const firstActionWith = isRecord(firstActionStep.with) ? firstActionStep.with : {};

  const ciNativeBun = ciNativeRaw.match(/Bun\.version === "(\d+\.\d+\.\d+)"/u)?.[1] ?? null;
  const sdkRuntimeBun = typeof sdkDagger.runtime === "string" ? (sdkDagger.runtime.match(/^bun@(\d+\.\d+\.\d+)$/u)?.[1] ?? null) : null;
  const tlcVersion = indexRaw.match(/tlaplus\/releases\/download\/(v\d+\.\d+\.\d+)\/tla2tools\.jar/u)?.[1] ?? null;
  const leanVersion = indexRaw.match(/lean4\/releases\/download\/(v\d+\.\d+\.\d+)\//u)?.[1] ?? null;

  return {
    bunMinimum: typeof pkgEngines.bun === "string" ? pkgEngines.bun : null,
    typesBun: typeof pkgDevDeps["@types/bun"] === "string" ? pkgDevDeps["@types/bun"] : null,
    sdkRuntimeBun,
    sdkBaseImage: typeof sdkDagger.baseImage === "string" ? sdkDagger.baseImage : null,
    ciNativeBun,
    daggerEngine: typeof daggerJson.engineVersion === "string" ? daggerJson.engineVersion : null,
    daggerActionCli: typeof firstActionWith.version === "string" ? firstActionWith.version : null,
    daggerTypeScript: typeof sdkDeps.typescript === "string" ? sdkDeps.typescript : null,
    localNodeMajor: nodeVersion,
    images,
    actions,
    actionOccurrences,
    gitCliff: { version: gitCliffVersion, sha256: gitCliffSha256 },
    formalTools: { tlcVersion, leanVersion },
  };
}

export function validateLinkedConsistency(
  rootDir: string = DEFAULT_ROOT,
  trusted: TrustedExpectations = DEFAULT_TRUSTED_EXPECTATIONS,
  imagePlatforms: Record<string, string[]> | null = null,
) {
  const problems: string[] = [];
  let extracted: ReturnType<typeof extractLinkedSurfaces>;
  try {
    extracted = extractLinkedSurfaces(rootDir);
  } catch (error) {
    return { ok: false, extracted: null, problems: [error instanceof Error ? error.message : String(error)] };
  }

  if (Object.hasOwn(extracted.images, "python")) {
    problems.push("Retired images.python must not appear in .dagger/src/images.ts");
  }

  if (extracted.bunMinimum !== trusted.bunMinimum) {
    problems.push(`package.json engines.bun (${extracted.bunMinimum}) drifted from trusted minimum (${trusted.bunMinimum})`);
  }
  for (const [label, value] of [
    ["package.json @types/bun", extracted.typesBun],
    [".dagger/package.json dagger.runtime", extracted.sdkRuntimeBun],
    ["scripts/check-ci-native.ts Bun.version", extracted.ciNativeBun],
  ] as const) {
    if (value !== trusted.bunVersion) {
      problems.push(`${label} (${value}) does not match trusted Bun ${trusted.bunVersion}`);
    }
  }
  if (!extracted.images.bun?.startsWith(`oven/bun:${trusted.bunVersion}-slim@sha256:`)) {
    problems.push(`images.bun (${extracted.images.bun}) does not match trusted Bun ${trusted.bunVersion}`);
  }
  if (!extracted.images.sdk?.startsWith(`oven/bun:${trusted.bunVersion}-`) || extracted.sdkBaseImage !== extracted.images.sdk) {
    problems.push(`SDK base image mismatch (${extracted.sdkBaseImage} vs ${extracted.images.sdk})`);
  }

  for (const major of trusted.nodeMajors) {
    const key = `node${major}`;
    if (!extracted.images[key]?.startsWith(`node:${major}-slim@sha256:`)) {
      problems.push(`images.${key} (${extracted.images[key]}) missing or altered Node ${major} branch`);
    }
  }
  if (extracted.localNodeMajor !== trusted.localNodeMajor) {
    problems.push(`.node-version (${extracted.localNodeMajor}) does not match trusted ${trusted.localNodeMajor}`);
  }

  if (extracted.daggerEngine !== trusted.daggerVersion || extracted.daggerActionCli !== trusted.daggerVersion) {
    problems.push(`Dagger engine/CLI drift (${extracted.daggerEngine} / ${extracted.daggerActionCli} vs ${trusted.daggerVersion})`);
  }
  if (extracted.daggerTypeScript !== trusted.daggerTypeScript) {
    problems.push(`.dagger/package.json typescript (${extracted.daggerTypeScript}) != trusted ${trusted.daggerTypeScript}`);
  }

  for (const [actionName, expected] of Object.entries(trusted.actions)) {
    const occurrences = extracted.actionOccurrences.filter((occ) => occ.name === actionName);
    if (occurrences.length === 0) {
      problems.push(`Action ${actionName} missing (expected ${expected.sha} ${expected.release})`);
      continue;
    }
    for (const occ of occurrences) {
      if (occ.sha !== expected.sha) {
        problems.push(`Action ${actionName} SHA in ${occ.file} (${occ.sha}) != trusted ${expected.sha} (${expected.release})`);
      }
    }
  }

  if (extracted.gitCliff.version !== trusted.gitCliff.version) {
    problems.push(`git-cliff version (${extracted.gitCliff.version}) != trusted ${trusted.gitCliff.version}`);
  }
  if (extracted.gitCliff.sha256 !== trusted.gitCliff.sha256) {
    problems.push(`git-cliff SHA-256 (${extracted.gitCliff.sha256}) != trusted ${trusted.gitCliff.sha256}`);
  }

  for (const [name, ref] of Object.entries(extracted.images)) {
    if (!/@sha256:[a-f0-9]{64}$/u.test(ref)) {
      problems.push(`Unpinned image ${name}: ${ref}`);
    }
    if (imagePlatforms) {
      const arches = imagePlatforms[name] ?? [];
      for (const reqArch of trusted.requiredArchitectures) {
        if (!arches.includes(reqArch)) {
          problems.push(`Image ${name} missing required architecture ${reqArch}`);
        }
      }
    }
  }

  return { ok: problems.length === 0, extracted, problems };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems: string[] = [];
  const renovatePath = join(DEFAULT_ROOT, ".github/renovate.json");
  if (!existsSync(renovatePath)) {
    problems.push("Missing .github/renovate.json");
  } else {
    problems.push(...validateRenovateConfig(JSON.parse(readFileSync(renovatePath, "utf8"))));
  }
  const linked = validateLinkedConsistency(DEFAULT_ROOT);
  problems.push(...linked.problems);
  for (const problem of problems) console.log(`FAIL ${problem}`);
  console.log(`automation policy: ${LINKED_SURFACES.length} linked surfaces checked, ${problems.length} problems`);
  if (problems.length > 0) process.exit(1);
}
