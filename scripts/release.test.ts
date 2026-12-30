import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  MANIFEST_PATHS,
  ReleasePlanError,
  extractReleaseNotes,
  plan,
  rewriteManifestContent,
  rewriteManifestsOnDisk,
  updateChangelog,
} from "./release.ts";
import type { CommitInfo, PlanInput } from "./release.ts";
import { validatePlugins } from "./validate-plugins.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHANGELOG_V100_BODY_SHA256 = "f4f99d97139c3f0d29278d1d414b2486fea6b9dfb33c19174199b13263c47981";

const SHA_1 = "1111111111111111111111111111111111111111";
const SHA_2 = "2222222222222222222222222222222222222222";
const SHA_3 = "3333333333333333333333333333333333333333";
const SHA_4 = "4444444444444444444444444444444444444444";
const SHA_TAG = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const SHA_REL = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const SHA_OLD = "9999999999999999999999999999999999999999";

function makeManifests(version: string): Record<string, string> {
  return Object.fromEntries(MANIFEST_PATHS.map((p) => [p, version]));
}

function makeCommit(overrides: Partial<CommitInfo> & { sha: string; subject: string }): CommitInfo {
  return {
    body: "",
    paths: ["mirage/README.md"],
    prNumber: 100,
    prLabels: [],
    ...overrides,
  };
}

function makeInput(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    lastTag: {
      name: "v3.0.0",
      version: "3.0.0",
      commit: SHA_TAG,
      releaseExists: true,
      changelogHasSection: true,
    },
    invalidVTagsAboveLast: [],
    existingTags: ["v3.0.0"],
    manifests: makeManifests("3.0.0"),
    head: { sha: SHA_1, subject: "fix: sample", tags: [] },
    commits: [],
    releaseCommitsInRange: [],
    overrideBump: "auto",
    dryRun: false,
    ...overrides,
  };
}

function assertPlanError(input: PlanInput, code: string): void {
  assert.throws(
    () => plan(input),
    (error: unknown) => error instanceof ReleasePlanError && error.code === code,
    `Expected ReleasePlanError(${code})`,
  );
}

test("AC-01: bump rules for fix, feat+fix, docs outside mirage, non-mirage paths, renames, and non-conventional commits", () => {
  const fixRes = plan(makeInput({ commits: [makeCommit({ sha: SHA_1, subject: "fix(mode): handle edge case" })] }));
  assert.equal(fixRes.action, "release");
  assert.equal(fixRes.bump, "patch");
  assert.equal(fixRes.version, "3.0.1");
  assert.equal(fixRes.requireVerified, true);

  const featFixRes = plan(
    makeInput({
      head: { sha: SHA_2, subject: "fix: follow up", tags: [] },
      commits: [
        makeCommit({ sha: SHA_1, subject: "feat(shape): add option" }),
        makeCommit({ sha: SHA_2, subject: "fix(shape): typo" }),
      ],
    }),
  );
  assert.equal(featFixRes.bump, "minor");
  assert.equal(featFixRes.version, "3.1.0");

  const docsOnly = plan(
    makeInput({ commits: [makeCommit({ sha: SHA_1, subject: "docs: tweak readme", paths: ["README.md"] })] }),
  );
  assert.equal(docsOnly.action, "none");

  const nonMiragePrefix = plan(
    makeInput({
      commits: [
        makeCommit({ sha: SHA_1, subject: "fix: update helper", paths: ["scripts/update-mirage.ts", "docs/mirage.svg"] }),
      ],
    }),
  );
  assert.equal(nonMiragePrefix.action, "none");

  const renameOutOfMirage = plan(
    makeInput({
      commits: [makeCommit({ sha: SHA_1, subject: "refactor: move file", paths: ["mirage/old.md", "docs/new.md"] })],
    }),
  );
  assert.equal(renameOutOfMirage.action, "release");
  assert.equal(renameOutOfMirage.bump, "patch");

  const nonConventional = plan(makeInput({ commits: [makeCommit({ sha: SHA_1, subject: "Update prompt wording" })] }));
  assert.equal(nonConventional.action, "release");
  assert.equal(nonConventional.bump, "patch");
  assert.equal(nonConventional.version, "3.0.1");
});

test("AC-01: breaking detection, per-PR release:major isolation, unmatched label, and prose non-breaking", () => {
  assertPlanError(
    makeInput({
      commits: [makeCommit({ sha: SHA_1, subject: "feat(cli)!: change contract", prNumber: 70, prLabels: [] })],
    }),
    "unauthorized-breaking",
  );

  assertPlanError(
    makeInput({
      commits: [
        makeCommit({
          sha: SHA_1,
          subject: "feat(cli): change contract",
          body: "Details\n\nBREAKING-CHANGE: drop flag",
          prNumber: 70,
          prLabels: [],
        }),
      ],
    }),
    "unauthorized-breaking",
  );

  const proseMention = plan(
    makeInput({
      commits: [
        makeCommit({
          sha: SHA_1,
          subject: "docs(mode): explain rule",
          body: 'Do not write "BREAKING CHANGE: foo" casually.',
        }),
      ],
    }),
  );
  assert.equal(proseMention.bump, "patch");

  assertPlanError(
    makeInput({
      commits: [
        makeCommit({ sha: SHA_1, subject: "feat(a)!: authorized break", prNumber: 71, prLabels: ["release:major"] }),
        makeCommit({ sha: SHA_2, subject: "feat(b)!: leaked break", prNumber: 72, prLabels: [] }),
      ],
    }),
    "unauthorized-breaking",
  );

  const authorized = plan(
    makeInput({
      commits: [
        makeCommit({ sha: SHA_1, subject: "feat(a)!: authorized break", prNumber: 71, prLabels: ["release:major"] }),
      ],
    }),
  );
  assert.equal(authorized.action, "release");
  assert.equal(authorized.bump, "major");
  assert.equal(authorized.version, "4.0.0");

  assertPlanError(
    makeInput({
      commits: [makeCommit({ sha: SHA_1, subject: "fix(a): small fix", prNumber: 73, prLabels: ["release:major"] })],
    }),
    "unmatched-major-label",
  );
});

test("AC-01: revert cancellation, re-revert root restoration, impure revert, and pre-tag revert", () => {
  const revertedBreak = plan(
    makeInput({
      head: { sha: SHA_2, subject: 'Revert "feat(a)!: oops"', tags: [] },
      commits: [
        makeCommit({ sha: SHA_1, subject: "feat(a)!: oops", prNumber: 80, prLabels: [] }),
        makeCommit({
          sha: SHA_2,
          subject: 'Revert "feat(a)!: oops"',
          body: `This reverts commit ${SHA_1}.`,
          prNumber: 81,
          prLabels: [],
        }),
      ],
    }),
  );
  assert.equal(revertedBreak.action, "none");

  assertPlanError(
    makeInput({
      head: { sha: SHA_3, subject: 'Revert "Revert"', tags: [] },
      commits: [
        makeCommit({ sha: SHA_1, subject: "feat(a)!: oops", prNumber: 80, prLabels: [] }),
        makeCommit({
          sha: SHA_2,
          subject: 'Revert "feat(a)!: oops"',
          body: `This reverts commit ${SHA_1}.`,
          prNumber: 81,
          prLabels: [],
        }),
        makeCommit({
          sha: SHA_3,
          subject: 'Revert "Revert"',
          body: `This reverts commit ${SHA_2}.`,
          prNumber: 82,
          prLabels: [],
        }),
      ],
    }),
    "unauthorized-breaking",
  );

  const impureRevert = plan(
    makeInput({
      head: { sha: SHA_2, subject: 'Revert "feat(a)!: oops"', tags: [] },
      commits: [
        makeCommit({ sha: SHA_1, subject: "feat(a)!: oops", paths: ["mirage/a.md"], prNumber: 80, prLabels: [] }),
        makeCommit({
          sha: SHA_2,
          subject: 'Revert "feat(a)!: oops"',
          body: `This reverts commit ${SHA_1}.`,
          paths: ["mirage/a.md", "mirage/b.md"],
          prNumber: 81,
          prLabels: [],
        }),
      ],
    }),
  );
  assert.equal(impureRevert.action, "release");
  assert.equal(impureRevert.bump, "patch");

  const preTagRevert = plan(
    makeInput({
      commits: [
        makeCommit({
          sha: SHA_1,
          subject: "Revert pre-tag change",
          body: `This reverts commit ${SHA_OLD}.`,
        }),
      ],
    }),
  );
  assert.equal(preTagRevert.action, "release");
  assert.equal(preTagRevert.bump, "patch");
});

test("AC-01 & AC-07: tag checks, manifest drift, override downgrade, idempotence, dry_run major, and resume paths", () => {
  assertPlanError(makeInput({ lastTag: null }), "invalid-tag");
  assertPlanError(makeInput({ invalidVTagsAboveLast: ["v3.0.1-rc.1"] }), "invalid-tag");
  assertPlanError(
    makeInput({
      manifests: { ...makeManifests("3.0.0"), "mirage/.cursor-plugin/plugin.json": "3.0.1" },
    }),
    "manifest-mismatch",
  );
  assertPlanError(makeInput({ manifests: makeManifests("3.0.1") }), "manifest-drift");
  assertPlanError(
    makeInput({
      overrideBump: "patch",
      commits: [makeCommit({ sha: SHA_1, subject: "feat: new thing" })],
    }),
    "override-downgrade",
  );

  const alreadyReleased = plan(
    makeInput({
      head: { sha: SHA_TAG, subject: "chore(release): 3.0.0", tags: ["v3.0.0"] },
      overrideBump: "major",
    }),
  );
  assert.equal(alreadyReleased.action, "none");

  const missingRelease = plan(
    makeInput({
      lastTag: {
        name: "v3.0.0",
        version: "3.0.0",
        commit: SHA_TAG,
        releaseExists: false,
        changelogHasSection: true,
      },
      head: { sha: SHA_1, subject: "docs: later", tags: [] },
    }),
  );
  assert.equal(missingRelease.action, "resume");
  assert.equal(missingRelease.version, "3.0.0");
  assert.equal(missingRelease.targetSha, SHA_TAG);
  assert.equal(missingRelease.hasTrailingCommits, true);
  assert.equal(missingRelease.requireVerified, false);

  const resumeAtHead = plan(
    makeInput({
      manifests: makeManifests("3.0.1"),
      head: { sha: SHA_REL, subject: "chore(release): 3.0.1", tags: [] },
      releaseCommitsInRange: [{ sha: SHA_REL, version: "3.0.1", tags: [], changelogHasSection: true }],
    }),
  );
  assert.equal(resumeAtHead.action, "resume");
  assert.equal(resumeAtHead.version, "3.0.1");
  assert.equal(resumeAtHead.targetSha, SHA_REL);
  assert.equal(resumeAtHead.hasTrailingCommits, false);
  assert.equal(resumeAtHead.requireVerified, true);

  const resumeBehindTrailing = plan(
    makeInput({
      manifests: makeManifests("3.0.1"),
      head: { sha: SHA_4, subject: "fix: trailing", tags: [] },
      commits: [makeCommit({ sha: SHA_4, subject: "fix: trailing" })],
      releaseCommitsInRange: [{ sha: SHA_REL, version: "3.0.1", tags: [], changelogHasSection: true }],
    }),
  );
  assert.equal(resumeBehindTrailing.action, "resume");
  assert.equal(resumeBehindTrailing.targetSha, SHA_REL);
  assert.equal(resumeBehindTrailing.hasTrailingCommits, true);

  assertPlanError(
    makeInput({
      manifests: makeManifests("3.0.1"),
      releaseCommitsInRange: [{ sha: SHA_REL, version: "3.0.1", tags: [], changelogHasSection: false }],
    }),
    "resume-invalid",
  );
  assertPlanError(
    makeInput({
      manifests: makeManifests("3.0.1"),
      existingTags: ["v3.0.0", "v3.0.1"],
      releaseCommitsInRange: [{ sha: SHA_REL, version: "3.0.1", tags: [], changelogHasSection: true }],
    }),
    "resume-invalid",
  );

  const dryRunMajor = plan(
    makeInput({
      overrideBump: "major",
      dryRun: true,
      commits: [makeCommit({ sha: SHA_1, subject: "fix: small fix" })],
    }),
  );
  assert.equal(dryRunMajor.action, "release");
  assert.equal(dryRunMajor.bump, "major");
  assert.equal(dryRunMajor.version, "4.0.0");
});

test("AC-02: manifest rewrite preserves formatting, changelog updates safely, preserves v1.0.0 bytes, and validatePlugins passes", (t) => {
  const sampleManifest = `${JSON.stringify({ name: "mirage", version: "3.0.0" }, null, 2)}\n`;
  assert.equal(
    rewriteManifestContent(sampleManifest, "3.0.1"),
    `${JSON.stringify({ name: "mirage", version: "3.0.1" }, null, 2)}\n`,
  );

  const realChangelog = fs.readFileSync(path.join(REPO_ROOT, "CHANGELOG.md"), "utf8");
  const cliffSection = "## [3.0.1] - 2026-12-30\n\n### 🐛 Bug Fixes\n- **mode**: Handle edge case\n";
  const updated = updateChangelog(realChangelog, cliffSection, "3.0.0", "3.0.1", "2026-12-30");
  assert.ok(updated.includes("## [Unreleased]\n\n## [3.0.1] - 2026-12-30"));
  assert.ok(updated.includes("[unreleased]: https://github.com/Acrazie/mirage/compare/v3.0.1...HEAD\n[3.0.1]: https://github.com/Acrazie/mirage/compare/v3.0.0...v3.0.1"));
  assert.equal(updated.match(/# Changelog/g)?.length, 1);

  const start = updated.indexOf("## [1.0.0] - 2026-12-19");
  const end = updated.indexOf("[unreleased]: ", start);
  const v100Body = updated.slice(start, end).trimEnd();
  assert.equal(crypto.createHash("sha256").update(Buffer.from(v100Body, "utf8")).digest("hex"), CHANGELOG_V100_BODY_SHA256);

  const notes = extractReleaseNotes(updated, "3.0.1");
  assert.equal(notes, "### 🐛 Bug Fixes\n- **mode**: Handle edge case");

  const latestReleaseHeading = realChangelog.match(/^## \[\d+\.\d+\.\d+\] - \d{4}-\d{2}-\d{2}$/m)?.[0];
  assert.ok(latestReleaseHeading, "CHANGELOG.md should contain at least one released heading");
  const withoutUnreleased = realChangelog.replace("## [Unreleased]\n\n", "");
  const inserted = updateChangelog(withoutUnreleased, cliffSection, "3.0.0", "3.0.1", "2026-12-30");
  assert.ok(
    inserted.includes(
      `## [Unreleased]\n\n## [3.0.1] - 2026-12-30\n\n### 🐛 Bug Fixes\n- **mode**: Handle edge case\n\n${latestReleaseHeading}`,
    ),
  );

  const emptyCliff = updateChangelog(realChangelog, "## [3.0.1] - 2026-12-30\n\n", "3.0.0", "3.0.1", "2026-12-30");
  assert.equal(
    extractReleaseNotes(emptyCliff, "3.0.1"),
    "### 🔧 Maintenance\n- **mirage**: Maintenance release (internal plugin changes only).",
  );

  assert.throws(
    () => updateChangelog(realChangelog, "# Changelog\n\n## [3.0.1] - 2026-12-30", "3.0.0", "3.0.1", "2026-12-30"),
    /strip all/,
  );

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mirage-release-pkg-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(path.join(REPO_ROOT, "mirage"), path.join(dir, "mirage"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "schemas"), path.join(dir, "schemas"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "LICENSE"), path.join(dir, "LICENSE"));
  for (const mkt of [".claude-plugin", ".cursor-plugin", ".agents"]) {
    fs.cpSync(path.join(REPO_ROOT, mkt), path.join(dir, mkt), { recursive: true });
  }
  const mktBefore = fs.readFileSync(path.join(dir, ".claude-plugin/marketplace.json"), "utf8");
  rewriteManifestsOnDisk(dir, "3.0.1");
  assert.equal(fs.readFileSync(path.join(dir, ".claude-plugin/marketplace.json"), "utf8"), mktBefore);
  assert.equal(validatePlugins(dir).length, 1);
});
