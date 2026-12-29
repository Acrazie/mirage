#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const MANIFEST_PATHS = [
  "mirage/plugin.json",
  "mirage/.claude-plugin/plugin.json",
  "mirage/.codex-plugin/plugin.json",
  "mirage/.cursor-plugin/plugin.json",
] as const;

export const CHANGELOG_PATH = "CHANGELOG.md";
export const SEMVER_STRICT_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
export const SEMVER_TAG_RE = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
export const RELEASE_COMMIT_RE = /^chore\(release\): ((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/u;
export const BREAKING_SUBJECT_RE = /^[a-z]+(?:\([^)]+\))?!: /u;
export const BREAKING_FOOTER_RE = /^(?:BREAKING CHANGE|BREAKING-CHANGE): /mu;
export const FEAT_SUBJECT_RE = /^feat(?:\([^)]+\))?: /u;
const REVERT_LINE_RE = /^This reverts commit ([0-9a-f]{40})\.$/gmu;
const UNRELEASED_FOOTER_RE = /^\[unreleased\]: https:\/\/github\.com\/Acrazie\/mirage\/compare\/v[^\s]+\.\.\.HEAD$/gmu;
const REPO_URL = "https://github.com/Acrazie/mirage";

export type BumpKind = "auto" | "patch" | "minor" | "major";
export type ResolvedBump = "none" | "patch" | "minor" | "major";
export type PlanAction = "none" | "release" | "resume";

export interface LastTagInfo {
  name: string;
  version: string;
  commit: string;
  releaseExists: boolean;
  changelogHasSection: boolean;
}

export interface HeadInfo {
  sha: string;
  subject: string;
  tags: readonly string[];
}

export interface CommitInfo {
  sha: string;
  subject: string;
  body: string;
  paths: readonly string[];
  prNumber: number | null;
  prLabels: readonly string[];
}

export interface ReleaseCommitInfo {
  sha: string;
  version: string;
  tags: readonly string[];
  changelogHasSection: boolean;
}

export interface PlanInput {
  lastTag: LastTagInfo | null;
  invalidVTagsAboveLast: readonly string[];
  existingTags: readonly string[];
  manifests: Readonly<Record<string, string>>;
  head: HeadInfo;
  commits: readonly CommitInfo[];
  releaseCommitsInRange: readonly ReleaseCommitInfo[];
  overrideBump: BumpKind;
  dryRun: boolean;
}

export interface PlanOutput {
  action: PlanAction;
  reason: string;
  bump: ResolvedBump;
  version: string | null;
  targetSha: string | null;
  head: string;
  hasTrailingCommits: boolean;
  requireVerified: boolean;
}

export class ReleasePlanError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ReleasePlanError";
    this.code = code;
  }
}

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
}

export function parseSemver(version: string): SemverParts | null {
  const match = SEMVER_STRICT_RE.exec(version);
  if (!match || match[1] === undefined || match[2] === undefined || match[3] === undefined) {
    return null;
  }
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
  };
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    throw new ReleasePlanError("invalid-semver", `Invalid SemVer comparison: ${a} vs ${b}`);
  }
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  return pa.patch - pb.patch;
}

export function bumpSemver(version: string, bump: Exclude<ResolvedBump, "none">): string {
  const parts = parseSemver(version);
  if (!parts) {
    throw new ReleasePlanError("invalid-semver", `Cannot bump invalid SemVer: ${version}`);
  }
  if (bump === "major") return `${parts.major + 1}.0.0`;
  if (bump === "minor") return `${parts.major}.${parts.minor + 1}.0`;
  return `${parts.major}.${parts.minor}.${parts.patch + 1}`;
}

export function isBreakingCommit(subject: string, body: string): boolean {
  return BREAKING_SUBJECT_RE.test(subject) || BREAKING_FOOTER_RE.test(body);
}

export function isEligiblePath(filePath: string): boolean {
  return filePath.startsWith("mirage/");
}

function bumpRank(bump: Exclude<ResolvedBump, "none">): number {
  if (bump === "major") return 3;
  if (bump === "minor") return 2;
  return 1;
}

function extractRevertTargets(body: string): string[] {
  const targets: string[] = [];
  REVERT_LINE_RE.lastIndex = 0;
  let match = REVERT_LINE_RE.exec(body);
  while (match !== null) {
    if (match[1] !== undefined) targets.push(match[1]);
    match = REVERT_LINE_RE.exec(body);
  }
  return targets;
}

function validateManifestVersions(manifests: Readonly<Record<string, string>>): string {
  let agreed: string | null = null;
  for (const manifestPath of MANIFEST_PATHS) {
    const version = manifests[manifestPath];
    if (typeof version !== "string" || parseSemver(version) === null) {
      throw new ReleasePlanError(
        "manifest-mismatch",
        `Manifest ${manifestPath} missing or invalid SemVer 2.0.0: ${JSON.stringify(version)}`,
      );
    }
    if (agreed === null) {
      agreed = version;
    } else if (version !== agreed) {
      throw new ReleasePlanError(
        "manifest-mismatch",
        `Manifest version mismatch: ${manifestPath} has ${version}, expected ${agreed}`,
      );
    }
  }
  if (agreed === null) {
    throw new ReleasePlanError("manifest-mismatch", "No manifests provided");
  }
  return agreed;
}

export function plan(input: PlanInput): PlanOutput {
  if (input.lastTag === null) {
    throw new ReleasePlanError("invalid-tag", "No reachable SemVer release tag found");
  }
  if (input.invalidVTagsAboveLast.length > 0) {
    throw new ReleasePlanError(
      "invalid-tag",
      `Invalid or prerelease v* tags above ${input.lastTag.name}: ${input.invalidVTagsAboveLast.join(", ")}`,
    );
  }
  if (parseSemver(input.lastTag.version) === null) {
    throw new ReleasePlanError("invalid-tag", `Invalid lastTag version: ${input.lastTag.version}`);
  }

  const agreedVersion = validateManifestVersions(input.manifests);

  if (!input.lastTag.releaseExists && (agreedVersion === input.lastTag.version || input.lastTag.changelogHasSection)) {
    return {
      action: "resume",
      reason: `GitHub Release missing for existing tag ${input.lastTag.name}`,
      bump: "none",
      version: input.lastTag.version,
      targetSha: input.lastTag.commit,
      head: input.head.sha,
      hasTrailingCommits: input.lastTag.commit !== input.head.sha,
      requireVerified: false,
    };
  }

  if (input.lastTag.commit === input.head.sha && agreedVersion === input.lastTag.version) {
    return {
      action: "none",
      reason: `HEAD ${input.head.sha.slice(0, 7)} is already released as ${input.lastTag.name}`,
      bump: "none",
      version: null,
      targetSha: null,
      head: input.head.sha,
      hasTrailingCommits: false,
      requireVerified: true,
    };
  }

  for (let i = input.releaseCommitsInRange.length - 1; i >= 0; i -= 1) {
    const rel = input.releaseCommitsInRange[i];
    if (rel === undefined) continue;
    const tagName = `v${rel.version}`;
    if (rel.tags.includes(tagName)) continue;

    if (rel.version !== agreedVersion) {
      throw new ReleasePlanError(
        "resume-invalid",
        `Untagged release commit ${rel.sha.slice(0, 7)} (${rel.version}) disagrees with manifests (${agreedVersion})`,
      );
    }
    if (compareSemver(rel.version, input.lastTag.version) <= 0) {
      throw new ReleasePlanError(
        "resume-invalid",
        `Untagged release commit ${rel.sha.slice(0, 7)} (${rel.version}) is not newer than ${input.lastTag.name}`,
      );
    }
    if (input.existingTags.includes(tagName)) {
      throw new ReleasePlanError(
        "resume-invalid",
        `Tag ${tagName} already exists elsewhere for untagged release commit ${rel.sha.slice(0, 7)}`,
      );
    }
    if (!rel.changelogHasSection) {
      throw new ReleasePlanError(
        "resume-invalid",
        `CHANGELOG.md at ${rel.sha.slice(0, 7)} is missing section for ${rel.version}`,
      );
    }
    return {
      action: "resume",
      reason: `Untagged release commit ${rel.sha.slice(0, 7)} (${rel.version}) ready to publish`,
      bump: "none",
      version: rel.version,
      targetSha: rel.sha,
      head: input.head.sha,
      hasTrailingCommits: rel.sha !== input.head.sha,
      requireVerified: true,
    };
  }

  if (agreedVersion !== input.lastTag.version) {
    throw new ReleasePlanError(
      "manifest-drift",
      `Manifests (${agreedVersion}) disagree with last tag ${input.lastTag.name} (${input.lastTag.version})`,
    );
  }

  const bySha = new Map<string, CommitInfo>();
  for (const commit of input.commits) {
    bySha.set(commit.sha, commit);
  }

  const activeShas = new Set<string>();
  const revertRoots = new Map<string, string[]>();
  for (const commit of input.commits) {
    const inRangeTargets = extractRevertTargets(commit.body).filter((targetSha) => bySha.has(targetSha));
    if (inRangeTargets.length === 0) {
      activeShas.add(commit.sha);
      continue;
    }
    const resolvedRoots: string[] = [];
    const targetPaths = new Set<string>();
    for (const targetSha of inRangeTargets) {
      const targetCommit = bySha.get(targetSha);
      if (targetCommit) {
        for (const p of targetCommit.paths) targetPaths.add(p);
      }
      const roots = revertRoots.get(targetSha) ?? [targetSha];
      for (const rootSha of roots) {
        if (activeShas.has(rootSha)) {
          activeShas.delete(rootSha);
        } else {
          activeShas.add(rootSha);
        }
        resolvedRoots.push(rootSha);
      }
    }
    revertRoots.set(commit.sha, resolvedRoots);
    const hasExtraEligibleChange = commit.paths.some((p) => isEligiblePath(p) && !targetPaths.has(p));
    if (hasExtraEligibleChange) {
      activeShas.add(commit.sha);
    }
  }

  const eligibleCommits = input.commits.filter(
    (commit) => activeShas.has(commit.sha) && commit.paths.some((p) => isEligiblePath(p)),
  );

  if (eligibleCommits.length === 0) {
    return {
      action: "none",
      reason: `No active commits since ${input.lastTag.name} touch mirage/`,
      bump: "none",
      version: null,
      targetSha: null,
      head: input.head.sha,
      hasTrailingCommits: false,
      requireVerified: true,
    };
  }

  const breakingCommits = eligibleCommits.filter((c) => isBreakingCommit(c.subject, c.body));
  if (input.overrideBump !== "major") {
    for (const commit of breakingCommits) {
      if (commit.prNumber === null || !commit.prLabels.includes("release:major")) {
        throw new ReleasePlanError(
          "unauthorized-breaking",
          `Breaking commit ${commit.sha.slice(0, 7)} (${commit.subject}) requires a merged PR carrying label release:major`,
        );
      }
    }

    const prsWithMajorLabel = new Map<number, { hasBreaking: boolean }>();
    for (const commit of eligibleCommits) {
      if (commit.prNumber === null || !commit.prLabels.includes("release:major")) continue;
      const entry = prsWithMajorLabel.get(commit.prNumber) ?? { hasBreaking: false };
      if (isBreakingCommit(commit.subject, commit.body)) {
        entry.hasBreaking = true;
      }
      prsWithMajorLabel.set(commit.prNumber, entry);
    }
    for (const [prNumber, info] of prsWithMajorLabel.entries()) {
      if (!info.hasBreaking) {
        throw new ReleasePlanError(
          "unmatched-major-label",
          `PR #${prNumber} carries label release:major without any active eligible breaking commit`,
        );
      }
    }
  }

  let computedBump: Exclude<ResolvedBump, "none"> = "patch";
  if (breakingCommits.length > 0) {
    computedBump = "major";
  } else if (eligibleCommits.some((c) => FEAT_SUBJECT_RE.test(c.subject))) {
    computedBump = "minor";
  }

  let finalBump = computedBump;
  if (input.overrideBump !== "auto") {
    if (bumpRank(input.overrideBump) < bumpRank(computedBump)) {
      throw new ReleasePlanError(
        "override-downgrade",
        `Requested bump "${input.overrideBump}" is lower than computed bump "${computedBump}"`,
      );
    }
    finalBump = input.overrideBump;
  }

  const nextVersion = bumpSemver(input.lastTag.version, finalBump);
  return {
    action: "release",
    reason: `${eligibleCommits.length} active eligible commit(s) touching mirage/ → ${finalBump} (${nextVersion})`,
    bump: finalBump,
    version: nextVersion,
    targetSha: input.head.sha,
    head: input.head.sha,
    hasTrailingCommits: false,
    requireVerified: true,
  };
}

export function rewriteManifestContent(raw: string, nextVersion: string): string {
  if (parseSemver(nextVersion) === null) {
    throw new ReleasePlanError("invalid-semver", `Invalid manifest version: ${nextVersion}`);
  }
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  parsed.version = nextVersion;
  return `${JSON.stringify(parsed, null, 2)}\n`;
}

export function rewriteManifestsOnDisk(rootDir: string, nextVersion: string): void {
  for (const relPath of MANIFEST_PATHS) {
    const fullPath = join(rootDir, relPath);
    const raw = readFileSync(fullPath, "utf8");
    const updated = rewriteManifestContent(raw, nextVersion);
    writeFileSync(fullPath, updated, "utf8");
  }
}

export function hasChangelogSection(changelog: string, version: string): boolean {
  const escaped = version.replaceAll(".", "\\.");
  return new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}$`, "mu").test(changelog);
}

export function synthesizeMaintenanceSection(nextVersion: string, utcDate: string): string {
  return `## [${nextVersion}] - ${utcDate}\n\n### 🔧 Maintenance\n- **mirage**: Maintenance release (internal plugin changes only).`;
}

export function updateChangelog(
  existing: string,
  cliffSection: string,
  prevVersion: string,
  nextVersion: string,
  utcDate: string,
): string {
  if (parseSemver(prevVersion) === null || parseSemver(nextVersion) === null) {
    throw new ReleasePlanError("invalid-semver", `Invalid changelog versions: ${prevVersion} -> ${nextVersion}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(utcDate)) {
    throw new ReleasePlanError("invalid-date", `Invalid UTC date: ${utcDate}`);
  }

  let normalized = cliffSection.replaceAll("\r\n", "\n").trim();
  if (normalized.includes("# Changelog") || normalized.includes("<!-- generated by git-cliff -->")) {
    throw new ReleasePlanError(
      "changelog-invalid",
      "git-cliff section must be generated with --strip all (header or footer detected)",
    );
  }
  if (normalized.length === 0 || !/^- /mu.test(normalized)) {
    normalized = synthesizeMaintenanceSection(nextVersion, utcDate);
  }

  const footerMatches = [...existing.matchAll(UNRELEASED_FOOTER_RE)];
  if (footerMatches.length !== 1) {
    throw new ReleasePlanError(
      "changelog-invalid",
      `Expected exactly one [unreleased] compare footer line, found ${footerMatches.length}`,
    );
  }
  const footerLine = footerMatches[0]?.[0];
  if (!footerLine) {
    throw new ReleasePlanError("changelog-invalid", "Missing [unreleased] compare footer line");
  }

  let updated = existing;
  const unreleasedHeading = "## [Unreleased]";
  const unreleasedIdx = updated.indexOf(unreleasedHeading);
  if (unreleasedIdx >= 0) {
    const afterHeading = unreleasedIdx + unreleasedHeading.length;
    const before = updated.slice(0, afterHeading);
    const after = updated.slice(afterHeading).replace(/^\n+/u, "");
    updated = `${before}\n\n${normalized}\n\n${after}`;
  } else {
    const firstReleaseMatch = /^## \[/mu.exec(updated);
    if (!firstReleaseMatch || firstReleaseMatch.index === undefined) {
      throw new ReleasePlanError("changelog-invalid", "Missing both ## [Unreleased] and any ## [ heading");
    }
    const before = updated.slice(0, firstReleaseMatch.index);
    const after = updated.slice(firstReleaseMatch.index);
    updated = `${before}## [Unreleased]\n\n${normalized}\n\n${after}`;
  }

  const newFooterBlock = [
    `[unreleased]: ${REPO_URL}/compare/v${nextVersion}...HEAD`,
    `[${nextVersion}]: ${REPO_URL}/compare/v${prevVersion}...v${nextVersion}`,
  ].join("\n");
  updated = updated.replace(footerLine, newFooterBlock);
  return updated;
}

export function extractReleaseNotes(changelog: string, version: string): string {
  const escaped = version.replaceAll(".", "\\.");
  const headingMatch = new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}[ \\t]*$`, "mu").exec(changelog);
  if (!headingMatch || headingMatch.index === undefined) {
    throw new ReleasePlanError("missing-notes", `CHANGELOG.md is missing heading for version ${version}`);
  }
  const bodyStart = headingMatch.index + headingMatch[0].length;
  const rest = changelog.slice(bodyStart);
  const nextBoundary = /^(?:## \[|\[unreleased\]: )/mu.exec(rest);
  const section = nextBoundary && nextBoundary.index !== undefined ? rest.slice(0, nextBoundary.index) : rest;
  return section.trim();
}

function runGit(rootDir: string, args: readonly string[]): string {
  return execFileSync("git", [...args], { cwd: rootDir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).trimEnd();
}

function getRequiredEnv(name: string): string {
  const val = process.env[name];
  if (!val || val.trim().length === 0) {
    throw new ReleasePlanError("missing-env", `Required environment variable missing: ${name}`);
  }
  return val;
}

interface GithubPull {
  number: number;
  merged_at: string | null;
  merge_commit_sha: string | null;
  base: { ref: string };
  labels: Array<{ name: string }>;
}

async function githubRequest<T>(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<{ status: number; data: T | null; link: string | null }> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "mirage-release-script",
      ...(init.headers ?? {}),
    },
  });
  if (response.status === 404) {
    return { status: 404, data: null, link: response.headers.get("link") };
  }
  if (!response.ok) {
    const text = await response.text();
    throw new ReleasePlanError("github-api", `GitHub API ${response.status} for ${url}: ${text}`);
  }
  const data = (await response.json()) as T;
  return { status: response.status, data, link: response.headers.get("link") };
}

function parseNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = /<([^>]+)>;\s*rel="next"/u.exec(part);
    if (match?.[1]) return match[1];
  }
  return null;
}

async function fetchMergedPrForCommit(
  owner: string,
  repo: string,
  sha: string,
  token: string,
  preferMergeSha: boolean,
): Promise<{ prNumber: number | null; prLabels: string[] }> {
  const all: GithubPull[] = [];
  let url: string | null = `https://api.github.com/repos/${owner}/${repo}/commits/${sha}/pulls?per_page=100`;
  while (url !== null) {
    const res = await githubRequest<GithubPull[]>(url, token);
    if (res.status !== 200 || !Array.isArray(res.data)) {
      throw new ReleasePlanError("github-api", `Unexpected response fetching PRs for ${sha}`);
    }
    all.push(...res.data);
    url = parseNextLink(res.link);
  }
  const merged = all.filter((pr) => pr.merged_at !== null && pr.base.ref === "main");
  if (merged.length === 0) {
    return { prNumber: null, prLabels: [] };
  }
  const chosen = (preferMergeSha ? merged.find((pr) => pr.merge_commit_sha === sha) : undefined) ?? merged[0];
  if (!chosen) return { prNumber: null, prLabels: [] };
  return {
    prNumber: chosen.number,
    prLabels: chosen.labels.map((l) => l.name),
  };
}

function collectCommitPaths(rootDir: string, sha: string): string[] {
  const output = runGit(rootDir, ["diff-tree", "--no-commit-id", "--name-status", "-r", "-M", sha]);
  if (output.length === 0) return [];
  const paths: string[] = [];
  for (const line of output.split("\n")) {
    if (line.length === 0) continue;
    const parts = line.split("\t");
    const status = parts[0] ?? "";
    if ((status.startsWith("R") || status.startsWith("C")) && parts.length >= 3) {
      if (parts[1]) paths.push(parts[1]);
      if (parts[2]) paths.push(parts[2]);
    } else if (parts[1]) {
      paths.push(parts[1]);
    }
  }
  return paths;
}

function readCommitMeta(rootDir: string, sha: string): { subject: string; body: string } {
  const raw = execFileSync("git", ["show", "-s", "--format=%s%x00%b", sha], {
    cwd: rootDir,
    encoding: "utf8",
  });
  const sepIdx = raw.indexOf("\0");
  if (sepIdx < 0) return { subject: raw.trimEnd(), body: "" };
  return {
    subject: raw.slice(0, sepIdx),
    body: raw.slice(sepIdx + 1).replaceAll("\r\n", "\n").trimEnd(),
  };
}

function readTagsPointingTo(rootDir: string, sha: string): string[] {
  const out = runGit(rootDir, ["tag", "--points-at", sha]);
  return out.length === 0 ? [] : out.split("\n").filter((t) => t.length > 0);
}

function readChangelogHasSectionAt(rootDir: string, ref: string, version: string): boolean {
  try {
    const content = execFileSync("git", ["show", `${ref}:${CHANGELOG_PATH}`], {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return hasChangelogSection(content, version);
  } catch {
    return false;
  }
}

function parseFlags(argv: readonly string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token || !token.startsWith("--")) {
      throw new ReleasePlanError("usage", `Unexpected argument: ${String(token)}`);
    }
    const next = argv[i + 1];
    if (next === undefined) {
      throw new ReleasePlanError("usage", `Missing value for flag: ${token}`);
    }
    flags[token.slice(2)] = next;
    i += 1;
  }
  return flags;
}

function requireFlag(flags: Record<string, string>, key: string): string {
  const val = flags[key];
  if (val === undefined) {
    throw new ReleasePlanError("usage", `Missing required flag: --${key}`);
  }
  return val;
}

function writeGithubOutput(path: string | undefined, pairs: Record<string, string>): void {
  if (!path) return;
  const lines = Object.entries(pairs).map(([k, v]) => `${k}=${v}`);
  appendFileSync(path, `${lines.join("\n")}\n`, "utf8");
}

async function cmdGather(flags: Record<string, string>): Promise<void> {
  const rootDir = requireFlag(flags, "root");
  const owner = requireFlag(flags, "owner");
  const repo = requireFlag(flags, "repo");
  const overrideRaw = requireFlag(flags, "override");
  const dryRun = (flags["dry-run"] ?? "false") === "true";
  if (!["auto", "patch", "minor", "major"].includes(overrideRaw)) {
    throw new ReleasePlanError("usage", `Invalid --override value: ${overrideRaw}`);
  }
  const overrideBump = overrideRaw as BumpKind;
  const token = getRequiredEnv("GITHUB_TOKEN");

  const existingTagsOut = runGit(rootDir, ["tag", "--list"]);
  const existingTags = existingTagsOut.length === 0 ? [] : existingTagsOut.split("\n").filter((t) => t.length > 0);
  const reachableTagsOut = runGit(rootDir, ["tag", "--merged", "HEAD"]);
  const reachableTags = reachableTagsOut.length === 0 ? [] : reachableTagsOut.split("\n").filter((t) => t.length > 0);

  const semverTags = reachableTags
    .map((name) => {
      const m = SEMVER_TAG_RE.exec(name);
      return m ? { name, version: name.slice(1) } : null;
    })
    .filter((t): t is { name: string; version: string } => t !== null)
    .sort((a, b) => compareSemver(b.version, a.version));

  const highest = semverTags[0] ?? null;
  let lastTag: LastTagInfo | null = null;
  if (highest !== null) {
    const commit = runGit(rootDir, ["rev-list", "-n", "1", highest.name]);
    const relRes = await githubRequest<unknown>(
      `https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(highest.name)}`,
      token,
    );
    lastTag = {
      name: highest.name,
      version: highest.version,
      commit,
      releaseExists: relRes.status === 200,
      changelogHasSection: readChangelogHasSectionAt(rootDir, commit, highest.version),
    };
  }

  const strictInvalidVTags: string[] = [];
  for (const tagName of reachableTags) {
    if (!tagName.startsWith("v") || SEMVER_TAG_RE.test(tagName)) continue;
    if (lastTag === null) {
      strictInvalidVTags.push(tagName);
      continue;
    }
    const tagCommit = runGit(rootDir, ["rev-list", "-n", "1", tagName]);
    if (tagCommit === lastTag.commit) {
      strictInvalidVTags.push(tagName);
      continue;
    }
    let ancestorOfLast = false;
    try {
      execFileSync("git", ["merge-base", "--is-ancestor", tagCommit, lastTag.commit], {
        cwd: rootDir,
        stdio: "ignore",
      });
      ancestorOfLast = true;
    } catch {
      ancestorOfLast = false;
    }
    if (!ancestorOfLast) {
      strictInvalidVTags.push(tagName);
    }
  }

  const manifests: Record<string, string> = {};
  for (const relPath of MANIFEST_PATHS) {
    const parsed = JSON.parse(readFileSync(join(rootDir, relPath), "utf8")) as { version?: unknown };
    manifests[relPath] = typeof parsed.version === "string" ? parsed.version : "";
  }

  const headSha = runGit(rootDir, ["rev-parse", "HEAD"]);
  const headMeta = readCommitMeta(rootDir, headSha);
  const head: HeadInfo = {
    sha: headSha,
    subject: headMeta.subject,
    tags: readTagsPointingTo(rootDir, headSha),
  };

  const commits: CommitInfo[] = [];
  const releaseCommitsInRange: ReleaseCommitInfo[] = [];

  if (lastTag !== null && lastTag.commit !== headSha) {
    const firstParentOut = runGit(rootDir, ["rev-list", "--first-parent", "--reverse", `${lastTag.commit}..${headSha}`]);
    const firstParents = firstParentOut.length === 0 ? [] : firstParentOut.split("\n").filter((s) => s.length > 0);
    for (const fpSha of firstParents) {
      const parentLine = runGit(rootDir, ["rev-list", "--parents", "-n", "1", fpSha]);
      const parts = parentLine.split(" ");
      const parents = parts.slice(1);
      if (parents.length >= 2 && parents[0] && parents[1]) {
        const prInfo = await fetchMergedPrForCommit(owner, repo, fpSha, token, true);
        const branchOut = runGit(rootDir, ["rev-list", "--no-merges", "--reverse", `${parents[0]}..${parents[1]}`]);
        const branchCommits = branchOut.length === 0 ? [] : branchOut.split("\n").filter((s) => s.length > 0);
        for (const cSha of branchCommits) {
          const meta = readCommitMeta(rootDir, cSha);
          const relMatch = RELEASE_COMMIT_RE.exec(meta.subject);
          if (relMatch?.[1] !== undefined) {
            releaseCommitsInRange.push({
              sha: cSha,
              version: relMatch[1],
              tags: readTagsPointingTo(rootDir, cSha),
              changelogHasSection: readChangelogHasSectionAt(rootDir, cSha, relMatch[1]),
            });
          } else {
            commits.push({
              sha: cSha,
              subject: meta.subject,
              body: meta.body,
              paths: collectCommitPaths(rootDir, cSha),
              prNumber: prInfo.prNumber,
              prLabels: prInfo.prLabels,
            });
          }
        }
      } else {
        const meta = readCommitMeta(rootDir, fpSha);
        const relMatch = RELEASE_COMMIT_RE.exec(meta.subject);
        if (relMatch?.[1] !== undefined) {
          releaseCommitsInRange.push({
            sha: fpSha,
            version: relMatch[1],
            tags: readTagsPointingTo(rootDir, fpSha),
            changelogHasSection: readChangelogHasSectionAt(rootDir, fpSha, relMatch[1]),
          });
        } else {
          const prInfo = await fetchMergedPrForCommit(owner, repo, fpSha, token, false);
          commits.push({
            sha: fpSha,
            subject: meta.subject,
            body: meta.body,
            paths: collectCommitPaths(rootDir, fpSha),
            prNumber: prInfo.prNumber,
            prLabels: prInfo.prLabels,
          });
        }
      }
    }
  }

  const input: PlanInput = {
    lastTag,
    invalidVTagsAboveLast: strictInvalidVTags,
    existingTags,
    manifests,
    head,
    commits,
    releaseCommitsInRange,
    overrideBump,
    dryRun,
  };
  const result = plan(input);
  console.log(JSON.stringify(result, null, 2));
  writeGithubOutput(process.env.GITHUB_OUTPUT, {
    action: result.action,
    bump: result.bump,
    version: result.version ?? "",
    prev_version: lastTag?.version ?? "",
    last_tag: lastTag?.name ?? "",
    target_sha: result.targetSha ?? "",
    head_sha: result.head,
    has_trailing_commits: String(result.hasTrailingCommits),
    require_verified: String(result.requireVerified),
    reason: result.reason.replaceAll("\n", " "),
  });
}

async function cmdCommit(flags: Record<string, string>): Promise<void> {
  const owner = requireFlag(flags, "owner");
  const repo = requireFlag(flags, "repo");
  const branch = requireFlag(flags, "branch");
  const expectedHeadOid = requireFlag(flags, "expected-head");
  const message = requireFlag(flags, "message");
  const rootDir = requireFlag(flags, "root");
  const token = getRequiredEnv("RELEASE_APP_TOKEN");

  const filesToCommit = [...MANIFEST_PATHS, CHANGELOG_PATH];
  const additions = filesToCommit.map((relPath) => ({
    path: relPath,
    contents: readFileSync(join(rootDir, relPath)).toString("base64"),
  }));

  const query = `
    mutation($input: CreateCommitOnBranchInput!) {
      createCommitOnBranch(input: $input) {
        commit {
          oid
          url
        }
      }
    }
  `;
  const res = await githubRequest<{
    data?: { createCommitOnBranch?: { commit?: { oid: string; url: string } } };
    errors?: Array<{ message: string }>;
  }>("https://api.github.com/graphql", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      variables: {
        input: {
          branch: {
            repositoryNameWithOwner: `${owner}/${repo}`,
            branchName: branch,
          },
          message: { headline: message },
          fileChanges: { additions },
          expectedHeadOid,
        },
      },
    }),
  });
  if (res.data?.errors && res.data.errors.length > 0) {
    throw new ReleasePlanError(
      "graphql-error",
      `createCommitOnBranch failed: ${res.data.errors.map((e) => e.message).join("; ")}`,
    );
  }
  const commit = res.data?.data?.createCommitOnBranch?.commit;
  if (!commit?.oid) {
    throw new ReleasePlanError("graphql-error", "createCommitOnBranch returned no commit OID");
  }
  console.log(JSON.stringify(commit, null, 2));
  writeGithubOutput(process.env.GITHUB_OUTPUT, { release_sha: commit.oid });
}

async function cmdPublishRelease(flags: Record<string, string>): Promise<void> {
  const owner = requireFlag(flags, "owner");
  const repo = requireFlag(flags, "repo");
  const version = requireFlag(flags, "version");
  const targetSha = requireFlag(flags, "target-sha");
  const notesFile = requireFlag(flags, "notes-file");
  const token = getRequiredEnv("RELEASE_APP_TOKEN");
  const body = readFileSync(notesFile, "utf8");
  const tagName = `v${version}`;

  const res = await githubRequest<{ id: number; tag_name: string; html_url: string }>(
    `https://api.github.com/repos/${owner}/${repo}/releases`,
    token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tag_name: tagName,
        target_commitish: targetSha,
        name: tagName,
        body,
        draft: false,
        prerelease: false,
        make_latest: "true",
      }),
    },
  );
  if (res.status !== 201 || !res.data) {
    throw new ReleasePlanError("release-failed", `Unexpected release creation status ${res.status}`);
  }
  console.log(JSON.stringify(res.data, null, 2));
}

async function cmdVerifyRelease(flags: Record<string, string>): Promise<void> {
  const owner = requireFlag(flags, "owner");
  const repo = requireFlag(flags, "repo");
  const version = requireFlag(flags, "version");
  const expectedSha = requireFlag(flags, "expected-sha");
  const notesFile = requireFlag(flags, "notes-file");
  const requireVerified = (flags["require-verified"] ?? "true") === "true";
  const token = getRequiredEnv("GITHUB_TOKEN");
  const tagName = `v${version}`;
  const expectedBody = readFileSync(notesFile, "utf8").trim();

  const refRes = await githubRequest<{ object: { sha: string; type: string } }>(
    `https://api.github.com/repos/${owner}/${repo}/git/ref/tags/${encodeURIComponent(tagName)}`,
    token,
  );
  if (refRes.status !== 200 || !refRes.data || refRes.data.object.sha !== expectedSha) {
    throw new ReleasePlanError(
      "verify-failed",
      `Tag ${tagName} resolves to ${refRes.data?.object.sha ?? "missing"}, expected ${expectedSha}`,
    );
  }

  const commitRes = await githubRequest<{ commit: { verification?: { verified?: boolean; reason?: string } } }>(
    `https://api.github.com/repos/${owner}/${repo}/commits/${expectedSha}`,
    token,
  );
  if (commitRes.status !== 200 || !commitRes.data) {
    throw new ReleasePlanError("verify-failed", `Could not fetch commit ${expectedSha}`);
  }
  const verified = commitRes.data.commit.verification?.verified === true;
  if (requireVerified && !verified) {
    throw new ReleasePlanError(
      "verify-failed",
      `Release commit ${expectedSha} is not GitHub-verified (reason: ${commitRes.data.commit.verification?.reason ?? "unknown"})`,
    );
  }

  const latestRes = await githubRequest<{
    tag_name: string;
    draft: boolean;
    prerelease: boolean;
    body: string;
  }>(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, token);
  if (
    latestRes.status !== 200 ||
    !latestRes.data ||
    latestRes.data.tag_name !== tagName ||
    latestRes.data.draft !== false ||
    latestRes.data.prerelease !== false ||
    latestRes.data.body.trim() !== expectedBody
  ) {
    throw new ReleasePlanError("verify-failed", `Latest release mismatch for ${tagName}`);
  }

  for (const relPath of MANIFEST_PATHS) {
    const contentRes = await githubRequest<{ content: string; encoding: string }>(
      `https://api.github.com/repos/${owner}/${repo}/contents/${relPath}?ref=${encodeURIComponent(tagName)}`,
      token,
    );
    if (contentRes.status !== 200 || !contentRes.data?.content) {
      throw new ReleasePlanError("verify-failed", `Missing manifest ${relPath} at ${tagName}`);
    }
    const decoded = Buffer.from(contentRes.data.content.replaceAll("\n", ""), "base64").toString("utf8");
    const parsed = JSON.parse(decoded) as { version?: unknown };
    if (parsed.version !== version) {
      throw new ReleasePlanError(
        "verify-failed",
        `Manifest ${relPath} at ${tagName} has version ${String(parsed.version)}, expected ${version}`,
      );
    }
  }

  console.log(
    JSON.stringify({
      ok: true,
      tag: tagName,
      sha: expectedSha,
      verified,
      manifestsVerified: MANIFEST_PATHS.length,
    }),
  );
}

async function main(): Promise<void> {
  const [subcommand, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);
  if (subcommand === "plan") {
    const inputPath = requireFlag(flags, "input");
    const raw = inputPath === "-" ? readFileSync(0, "utf8") : readFileSync(inputPath, "utf8");
    console.log(JSON.stringify(plan(JSON.parse(raw) as PlanInput), null, 2));
    return;
  }
  if (subcommand === "gather") {
    await cmdGather(flags);
    return;
  }
  if (subcommand === "apply") {
    const rootDir = requireFlag(flags, "root");
    const prevVersion = requireFlag(flags, "prev-version");
    const nextVersion = requireFlag(flags, "version");
    const cliffFile = requireFlag(flags, "cliff-file");
    const utcDate = requireFlag(flags, "utc-date");
    const cliffSection = readFileSync(cliffFile, "utf8");
    const changelogPath = join(rootDir, CHANGELOG_PATH);
    const existing = readFileSync(changelogPath, "utf8");
    const updated = updateChangelog(existing, cliffSection, prevVersion, nextVersion, utcDate);
    rewriteManifestsOnDisk(rootDir, nextVersion);
    writeFileSync(changelogPath, updated, "utf8");
    console.log(`applied release ${nextVersion} (${MANIFEST_PATHS.length} manifests + ${CHANGELOG_PATH})`);
    return;
  }
  if (subcommand === "notes") {
    const version = requireFlag(flags, "version");
    let changelog: string;
    if (flags["changelog"]) {
      changelog = readFileSync(flags["changelog"], "utf8");
    } else {
      const rootDir = requireFlag(flags, "root");
      const gitRef = requireFlag(flags, "git-ref");
      changelog = execFileSync("git", ["show", `${gitRef}:${CHANGELOG_PATH}`], {
        cwd: rootDir,
        encoding: "utf8",
      });
    }
    process.stdout.write(`${extractReleaseNotes(changelog, version)}\n`);
    return;
  }
  if (subcommand === "commit") {
    await cmdCommit(flags);
    return;
  }
  if (subcommand === "publish-release") {
    await cmdPublishRelease(flags);
    return;
  }
  if (subcommand === "verify-release") {
    await cmdVerifyRelease(flags);
    return;
  }
  throw new ReleasePlanError(
    "usage",
    `Unknown subcommand: ${String(subcommand)} (expected plan, gather, apply, notes, commit, publish-release, verify-release)`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    const code = error instanceof ReleasePlanError ? error.code : "error";
    const message = error instanceof Error ? error.message : String(error);
    console.error(`FAIL [${code}] ${message}`);
    process.exit(1);
  });
}
