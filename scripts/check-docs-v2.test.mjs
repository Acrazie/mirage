import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const EXPECTED_DOCS_PAGES = [
  "01-install.md",
  "02-first-task.md",
  "03-workflows.md",
  "04-multiple-prs.md",
  "05-how-mirage-works.md",
  "06-reference.md",
  "07-migration.md",
  "08-contributing.md",
  "09-verification.md",
  "README.md",
];

const EXPECTED_V2_DIAGRAMS = [
  "approval.svg",
  "build.svg",
  "clients.svg",
  "delivery.svg",
  "design.svg",
  "entry.svg",
  "migration.svg",
  "overview.svg",
  "routing.svg",
  "verification.svg",
];

const HISTORICAL_HASHES = {
  "docs/specs/2026/12/2026-12-17-installation-native.md": "cc7d2e89e56bc3044b59dd4ffad406aa0978bbedaa2fcbc6799f9138f49813e4",
  "docs/specs/2026/12/2026-12-17-logo-plugins.md": "af90c02abf313ea3b79c475cdaf4a10d2edc5af2d4cede46cd32dd34380c0089",
  "docs/specs/2026/12/2026-12-17-mirage.md": "4a8f0a2c4218b496706b65c6f6d758fa38533b8a4eba86006946b0afbda5b666",
  "docs/specs/2026/12/2026-12-17-presentation-mirage.md": "ce2efd6d8828658d595ed80eb00fe3a5999095986f2d71e5ec8e61c9221e9b4f",
  "docs/specs/2026/12/2026-12-18-banniere-readme.md": "4677ca07816e631865dd3a4abb432ba17c211ec6133c22a5077c97cbe8c96ac7",
  "docs/specs/2026/12/2026-12-18-changelog-git-cliff.md": "75f1774bd41523721807796084e31ebbf3e3083d06da053cedfba199f0e40a78",
  "docs/specs/2026/12/2026-12-18-commit-lint-fluidise-clint.md": "59816a92bfb5e585be9571911664dd575657395d473515e7de7654022b9e0c7a",
  "docs/specs/2026/12/2026-12-18-diagramme-premiere-tache.md": "9c4b85d1a5018fe4c2218d9a53fab32d07c494d7b0d3b12db4d8094fd7d1395a",
  "docs/specs/2026/12/2026-12-18-dx-fondations-repo.md": "4d392174b3b31633c21cf5c8efa1028dfe5faa7d144eda0be265b79d79523740",
  "docs/specs/2026/12/2026-12-18-dx-menage-consommateur.md": "ca73d6596dbfee0b8aa359d11146148dfd693796c740a6f14ebe8aedd1886342",
  "docs/specs/2026/12/2026-12-18-enrichissement-agents-md.md": "11f110f6396e7d5321cf4bcc623449957474b8057f12c4f9079c0b6df675f65f",
  "docs/specs/2026/12/2026-12-18-refactor-ci.md": "0702c675792ff4e9df553b5f6cd0438bc3679dfb2f4c4199f1d274e5b388157a",
  "docs/specs/2026/12/2026-12-18-setup-github-repo.md": "b3805e0b6c24bc95057d1b9d63edf9abf4201e51019c841450fb1d51c44a61b8",
  "docs/specs/2026/12/2026-12-19-antigravity-setup-models.md": "8e7c2faf2fc9ddd192710ad6cc4d6e256f9711dcdd8ac29e02370f61236feedf",
  "docs/specs/2026/12/2026-12-19-bun-1-5.md": "8b1b0bcc2ae3e4f1d31ce3b49861a18b933cbb305bf3006f9d0496bbb1d705ab",
  "docs/specs/2026/12/2026-12-19-github-automation-dx.md": "e37e5032f16683420d4984aa6710bbde2a2409975c881ade3a9ac78f6fa34422",
  "docs/specs/2026/12/2026-12-19-release-mirage.md": "be12e4187e17ac274edb955c1db73d92cd7f3005370ecb9e70868563c86c398f",
  "docs/specs/2026/12/2026-12-19-tests-statechart-ci.md": "c28d3b41a5fe2c6681e10c4e607d5cbd7f6b20664d0e1927ac64d04c640820dc",
  "docs/specs/2026/12/2026-12-21-changelog-config-redesign.md": "6bd8e70f3ef6afdb0dec468d11b2396d9a8b70f0251739a43905dbb061342a64",
  "LICENSE": "bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e",
  "mirage/LICENSE": "bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e",
};

const HISTORICAL_V1_SKILLS = [
  "architect",
  "arena",
  "automate-me",
  "benchmark-checklist",
  "blast-radius",
  "bro",
  "correct",
  "create-formal-verification-skill",
  "create-verification-skill",
  "figure-it-out",
  "how",
  "in-your-own-words",
  "interrogate",
  "ketchup",
  "ketchup-video",
  "maintain-formal-verification-skill",
  "maintain-verification-skill",
  "mirage-help",
  "mirage-mode",
  "no-comments",
  "no-prose",
  "principle-attack-the-premise",
  "principle-boundary-discipline",
  "principle-build-the-lever",
  "principle-encode-lessons-in-structure",
  "principle-exhaust-the-design-space",
  "principle-experience-first",
  "principle-explain-the-number",
  "principle-fix-root-causes",
  "principle-foundational-thinking",
  "principle-guard-the-context-window",
  "principle-laziness-protocol",
  "principle-make-operations-idempotent",
  "principle-migrate-callers-then-delete-legacy-apis",
  "principle-minimize-reader-load",
  "principle-model-the-domain",
  "principle-never-block-on-the-human",
  "principle-outcome-oriented-execution",
  "principle-prove-it-works",
  "principle-redesign-from-first-principles",
  "principle-separate-before-serializing-shared-state",
  "principle-sequence-verifiable-units",
  "principle-subtract-before-you-add",
  "principle-test-behavior-not-implementation",
  "principle-type-system-discipline",
  "recall",
  "reflect",
  "reframe",
  "setup-mirage",
  "sharpen",
  "show-me-your-work",
  "statechart",
  "swarm",
  "tdd",
  "teach",
  "technical-writing",
  "typescript-best-practices",
  "unslop",
  "why",
];

const CHANGELOG_V100_BODY_SHA256 = "f4f99d97139c3f0d29278d1d414b2486fea6b9dfb33c19174199b13263c47981";

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

test("AC-38.1: active docs have exact 10 pages, 10 v2 diagrams, 4 clients, and 0 link errors", () => {
  const docsDir = path.join(REPO_ROOT, "docs");
  const mdPages = fs
    .readdirSync(docsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(mdPages, EXPECTED_DOCS_PAGES);

  for (const asset of ["docs/mirage.svg", "docs/mirage-banner.png", "docs/first-task.svg"]) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, asset)), true, `Missing visual asset: ${asset}`);
  }

  const v2DiagramsDir = path.join(docsDir, "diagrams", "v2");
  const v2Diagrams = fs
    .readdirSync(v2DiagramsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".svg"))
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(v2Diagrams, EXPECTED_V2_DIAGRAMS);

  const forbiddenDiagramPatterns = [
    /harness\/mirage/i,
    /generate-mirage-harness-trees/i,
    /figure-it-out/i,
    /create-formal-verification-skill/i,
    /autonomous-run/i,
    /autopilot-full/i,
    /autopilot-stack/i,
    /\/loop\b/i,
    /Origin CLI/i,
  ];
  for (const svgName of EXPECTED_V2_DIAGRAMS) {
    const svg = fs.readFileSync(path.join(v2DiagramsDir, svgName), "utf8");
    assert.match(svg, /^<svg\b/);
    for (const pattern of forbiddenDiagramPatterns) {
      assert.doesNotMatch(svg, pattern, `${svgName} matched forbidden v1 pattern ${pattern}`);
    }
  }

  const combinedActiveDocs = EXPECTED_DOCS_PAGES.map((name) =>
    fs.readFileSync(path.join(docsDir, name), "utf8"),
  ).join("\n");
  for (const svgName of EXPECTED_V2_DIAGRAMS) {
    assert.ok(
      combinedActiveDocs.includes(`diagrams/v2/${svgName}`),
      `Active v2 docs must reference diagrams/v2/${svgName}`,
    );
  }

  for (const file of ["README.md", "docs/01-install.md", "docs/06-reference.md", "docs/07-migration.md"]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, file), "utf8");
    for (const client of ["Codex", "Claude Code", "Cursor", "Antigravity"]) {
      assert.ok(text.includes(client), `${file} must mention ${client}`);
    }
  }

  const docArgs = ["scripts/check-mirage-docs.mjs"];
  if (!fs.existsSync(path.join(REPO_ROOT, ".dagger"))) {
    docArgs.push("--dagger-projection");
  }
  const output = execFileSync("bun", docArgs, {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  assert.match(output, /\b0 problems\b/);
});

test("AC-39.1a: historical specs, licenses, CHANGELOG v1.0.0, and cliff.toml invariants are preserved", () => {
  for (const [relPath, expectedSha] of Object.entries(HISTORICAL_HASHES)) {
    const actualSha = sha256(fs.readFileSync(path.join(REPO_ROOT, relPath)));
    assert.equal(actualSha, expectedSha, `Byte drift detected in ${relPath}`);
  }

  const redesignSpec = fs.readFileSync(
    path.join(REPO_ROOT, "docs/specs/2026/12/2026-12-21-changelog-config-redesign.md"),
    "utf8",
  );
  assert.match(redesignSpec, /#1\b/);

  const changelog = fs.readFileSync(path.join(REPO_ROOT, "CHANGELOG.md"), "utf8");
  const start = changelog.indexOf("## [1.0.0] - 2026-12-19");
  const endMarker = "[unreleased]: ";
  const end = changelog.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, "Missing published 1.0.0 section in CHANGELOG.md");
  const v100Body = changelog.slice(start, end).trimEnd();
  assert.equal(sha256(Buffer.from(v100Body, "utf8")), CHANGELOG_V100_BODY_SHA256);
  assert.ok(v100Body.includes("@Acrazie"));
  assert.ok(v100Body.includes("#19"));
  assert.ok(changelog.includes("[1.0.0]: https://github.com/Acrazie/mirage/releases/tag/v1.0.0"));

  const cliff = fs.readFileSync(path.join(REPO_ROOT, "cliff.toml"), "utf8");
  assert.ok(cliff.includes("commit.remote.pr_number"));
  assert.ok(cliff.includes("contributor.pr_number"));
  assert.ok(cliff.includes("contributor.username"));
  assert.doesNotMatch(cliff, /#19\b/);
  assert.doesNotMatch(cliff, /ghp_|github_pat_|GITHUB_TOKEN/);

  const parserMarkers = [
    'message = "^Merge pull request"',
    'message = "^docs\\\\(spec\\\\)"',
    'group = "<!-- 2 -->🔒 Security"',
    'group = "<!-- 6 -->🗑️ Removed"',
    'group = "<!-- 7 -->⚠️ Deprecated"',
    'group = "<!-- 0 -->🚀 Features"',
    'group = "<!-- 1 -->🐛 Bug Fixes"',
    'group = "<!-- 3 -->⚡ Performance"',
    'group = "<!-- 4 -->🚜 Refactor"',
    'group = "<!-- 5 -->📚 Documentation"',
    'group = "<!-- 8 -->🔧 Maintenance"',
  ];
  let prevIdx = -1;
  for (const marker of parserMarkers) {
    const idx = cliff.indexOf(marker);
    assert.ok(idx > prevIdx, `cliff.toml parser out of order or missing: ${marker}`);
    prevIdx = idx;
  }
});

test("AC-42.1: all 59 v1 skill directories are mapped exactly once (3+42+14) with zero aliases", () => {
  const v1Skills = [...HISTORICAL_V1_SKILLS].sort();
  assert.equal(v1Skills.length, 59);

  const v2Skills = fs
    .readdirSync(path.join(REPO_ROOT, "mirage", "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(v2Skills, ["help", "mode", "setup"]);

  const refDoc = fs.readFileSync(path.join(REPO_ROOT, "docs/06-reference.md"), "utf8");
  const rowRe = /^\|\s*`([a-z0-9-]+)`\s*\|\s*(Kept|Merged|Retired)\s*\|/gm;
  const seen = new Map();
  for (const match of refDoc.matchAll(rowRe)) {
    const [, skill, status] = match;
    assert.equal(seen.has(skill), false, `Duplicate v1 skill in docs/06-reference.md: ${skill}`);
    seen.set(skill, status);
  }

  assert.deepEqual([...seen.keys()].sort(), v1Skills);

  const counts = { Kept: 0, Merged: 0, Retired: 0 };
  let mergedPrinciples = 0;
  let mergedCommands = 0;
  for (const [skill, status] of seen.entries()) {
    counts[status] += 1;
    if (status === "Merged") {
      if (skill.startsWith("principle-")) mergedPrinciples += 1;
      else mergedCommands += 1;
    }
  }
  assert.deepEqual(counts, { Kept: 3, Merged: 42, Retired: 14 });
  assert.equal(mergedCommands, 18);
  assert.equal(mergedPrinciples, 24);

  const helpSkill = fs.readFileSync(path.join(REPO_ROOT, "mirage/skills/help/SKILL.md"), "utf8");
  assert.ok(helpSkill.includes("42 skills: 18 commands + 24 principles"));
  assert.ok(helpSkill.includes("14 v1 skill directories"));
});
