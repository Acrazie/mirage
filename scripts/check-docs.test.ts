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
  "07-contributing.md",
  "08-verification.md",
  "README.md",
];

const EXPECTED_DIAGRAMS = [
  "approval.svg",
  "build.svg",
  "clients.svg",
  "delivery.svg",
  "design.svg",
  "entry.svg",
  "overview.svg",
  "routing.svg",
  "verification.svg",
];

const HISTORICAL_HASHES: Record<string, string> = {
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
  "docs/specs/2026/12/2026-12-23-mirage-2.md": "e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef",
  "docs/specs/2026/12/2026-12-24-mirage-2-engineering.md": "6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf",
  "docs/specs/2026/12/2026-12-24-mirage-2-plugin.md": "c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4",
  "docs/specs/2026/12/2026-12-24-mirage-2-procedures.md": "31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1",
  "docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md": "9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc",
  "docs/specs/2026/12/2026-12-25-mirage-2-distribution.md": "1384ee26affdab0e4d18927c92a914e9f04ae0e557c89f0441ac499bda85f03f",
  "docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md": "8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a",
  "docs/specs/2026/12/2026-12-25-mirage-2-validators.md": "7efcd0319c48c8df89d3b304993c73b3d079b86e93d8be5a509a36a4abfce481",
  "docs/specs/2026/12/2026-12-25-mirage-2-watch-pr.md": "38ab79f5675472d1feda27b02f7d46d1f7380ed8a9fa0526ad0884d30eb9f5c6",
  "docs/specs/2026/12/2026-12-26-mirage-2-dagger-ci.md": "abedcd50d812096f9083e2a082a21b97c73367f0edc86650ed8494c38e123329",
  "docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md": "499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32",
  "docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md": "d4f38740a7d53d2f3e612c4c6e593738741fcd3d67b6f4a2c3d9939364da3e6c",
  "docs/specs/2026/12/2026-12-27-mirage-2-package-logo.md": "db7c072d8686adb77bcacd531ad867d51416def06aee0cd54a1f4bf76ac0ebbe",
  "docs/specs/2026/12/2026-12-27-pr-workflow-improvements.md": "c586479c4f65006e4f463040e3142b1684277cb307e46492555308f25f62b51e",
  "docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md": "985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12",
  "docs/specs/2026/12/2026-12-28-shape-skill.md": "1ea394f9edba41f013ce89a2506f18bc90e17dfe108b3df137fd0299586ae689",
  "docs/specs/2026/12/2026-12-28-simplify-documentation.md": "6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954",
  "docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md": "8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b",
  "docs/specs/2026/12/2026-12-29-client-plugin-update.md": "050eb7640c1cd04add969b164ee2210bcf6c616a9c70891f0dae26a1cf0a1a24",
  "docs/specs/2026/12/2026-12-29-mirage-repo-setup.md": "699bae8edb9e6c3da7fb30f868e246d127eab8a7caeb26753b0d105d6ca261e1",
  "LICENSE": "bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e",
  "mirage/LICENSE": "bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e",
};

const CHANGELOG_V100_BODY_SHA256 = "f4f99d97139c3f0d29278d1d414b2486fea6b9dfb33c19174199b13263c47981";

function sha256(buf: Buffer | string): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

test("SD-01: active docs have exact 9 pages, 9 diagrams, 4 clients, and 0 link errors", () => {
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

  const diagramsDir = path.join(docsDir, "diagrams");
  const diagrams = fs
    .readdirSync(diagramsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".svg"))
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(diagrams, EXPECTED_DIAGRAMS);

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
  for (const svgName of EXPECTED_DIAGRAMS) {
    const svg = fs.readFileSync(path.join(diagramsDir, svgName), "utf8");
    assert.match(svg, /^<svg\b/);
    for (const pattern of forbiddenDiagramPatterns) {
      assert.doesNotMatch(svg, pattern, `${svgName} matched forbidden v1 pattern ${pattern}`);
    }
  }

  const combinedActiveDocs = EXPECTED_DOCS_PAGES.map((name) =>
    fs.readFileSync(path.join(docsDir, name), "utf8"),
  ).join("\n");
  for (const svgName of EXPECTED_DIAGRAMS) {
    assert.ok(
      combinedActiveDocs.includes(`diagrams/${svgName}`),
      `Active docs must reference diagrams/${svgName}`,
    );
  }

  for (const file of ["README.md", "docs/01-install.md", "docs/06-reference.md"]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, file), "utf8");
    for (const client of ["Codex", "Claude Code", "Cursor", "Antigravity"]) {
      assert.ok(text.includes(client), `${file} must mention ${client}`);
    }
  }

  const docArgs = ["scripts/check-mirage-docs.ts"];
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

test("SD-02/SD-03/SD-04: active docs match plugin structure and omit version/v1 clutter", () => {
  const skills = fs
    .readdirSync(path.join(REPO_ROOT, "mirage", "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(skills, ["help", "mode", "retro", "setup", "shape"]);

  const howItWorks = fs.readFileSync(path.join(REPO_ROOT, "docs/05-how-mirage-works.md"), "utf8");
  assert.match(howItWorks, /\*\*30 functional files\*\*/);
  assert.match(howItWorks, /_confined\.mts/);
  assert.match(howItWorks, /\|\s*Public entries \(`skills\/`\)\s*\|\s*5\s*\|/);
  assert.match(howItWorks, /\|\s*Shared internal helper \(`scripts\/`\)\s*\|\s*1\s*\|/);
  const extractRowNames = (label: string): string[] => {
    const match = howItWorks.match(new RegExp(`\\|\\s*${label}\\s*\\|\\s*\\d+\\s*\\|\\s*([^|]+)\\|`));
    assert.ok(match?.[1], `Missing architecture row: ${label}`);
    return [...match[1].matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1] ?? "").sort();
  };
  const actualProcedures = fs
    .readdirSync(path.join(REPO_ROOT, "mirage", "procedures"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3))
    .sort();
  const actualReferences = fs
    .readdirSync(path.join(REPO_ROOT, "mirage", "references"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3))
    .sort();
  assert.deepEqual(extractRowNames("Internal procedures \\(`procedures/`\\)"), actualProcedures);
  assert.deepEqual(extractRowNames("On-demand references \\(`references/`\\)"), actualReferences);

  const refDoc = fs.readFileSync(path.join(REPO_ROOT, "docs/06-reference.md"), "utf8");
  assert.ok(refDoc.includes("| Antigravity | `/mirage:mode`, `/mirage:shape`, `/mirage:setup`, `/mirage:retro`, `/mirage:help` | `plugin.json` |"));
  assert.equal(refDoc.includes(".antigravity-plugin/plugin.json"), false);

  const docsReadme = fs.readFileSync(path.join(REPO_ROOT, "docs/README.md"), "utf8");
  assert.match(docsReadme, /five public entries \(`mode`, `shape`, `setup`, `retro`, `help`\)/);
  assert.match(docsReadme, /5 entries, 8 procedures, 10 references, 2 roles, and 4 Native TypeScript tools/);
  assert.match(docsReadme, /\| Client \| Mode \| Shape \| Setup \| Retro \| Help \|/);

  const retiredScriptPatterns = [
    /(?:spec-integrity|watch-pr|mirage-config|retro-signals)\.mjs\b/,
    /scripts\/check\.sh\b/,
    /scripts\/check-node-tests\.sh\b/,
    /scripts\/check-bun-tests\.sh\b/,
    /scripts\/check-python-tests\.py\b/,
    /scripts\/collect-python-evidence\.py\b/,
    /scripts\/check-python-evidence\.mjs\b/,
    /scripts\/test_python_outcomes\.py\b/,
    /scripts\/check-suites\.test\.mjs\b/,
    /scripts\/validate-plugins\.mjs\b/,
    /scripts\/check-mirage-docs\.mjs\b/,
    /scripts\/check-ci-native\.mjs\b/,
    /scripts\/update-mirage\.mjs\b/,
    /scripts\/verify-procedures-v2-live\.ts\b/,
    /scripts\/verify-procedures-v2-pr4b-live\.ts\b/,
    /scripts\/verify-roles-v2-live\.ts\b/,
    /scripts\/verify-spec-integrity-v2-live\.ts\b/,
    /diagrams\/v2\//,
    /(?:^|[^\w-])check-cutover-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-distribution-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-docs-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-migration-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-plugin-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-procedures-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-roles-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-spec-integrity-v2\.test\.ts\b/,
    /(?:^|[^\w-])check-watch-pr-v2\.test\.ts\b/,
    /(?:^|[^\w-])verify-migration-v2-live\.ts\b/,
    /(?:^|[^\w-])verify-plugin-v2-readonly\.ts\b/,
    /(?:^|[^\w-])verify-watch-pr-v2-live\.ts\b/,
  ];
  const forbiddenActivePatterns = [
    /Mirage 2\.0\.0/i,
    /Mirage 1\.x/i,
    /v1-to-v2/i,
    /Migrating from v1/i,
    /harness\/mirage\/antigravity/i,
    /legacy v1/i,
    /mirage-models/i,
    /old configuration/i,
    /legacy Codex/i,
    ...retiredScriptPatterns,
  ];
  const activeFiles = [
    "README.md",
    "AGENTS.md",
    "CONTRIBUTING.md",
    ...EXPECTED_DOCS_PAGES.map((name) => `docs/${name}`),
    ...EXPECTED_DIAGRAMS.map((name) => `docs/diagrams/${name}`),
    "mirage/README.md",
    "mirage/skills/mode/SKILL.md",
    "mirage/skills/shape/SKILL.md",
    "mirage/skills/setup/SKILL.md",
    "mirage/skills/retro/SKILL.md",
    "mirage/skills/help/SKILL.md",
  ];
  const installDoc = fs.readFileSync(path.join(REPO_ROOT, "docs/01-install.md"), "utf8");
  for (const snippet of [
    "codex plugin marketplace upgrade mirage",
    "codex plugin add mirage@mirage",
    "Auto-update",
    "claude plugin marketplace update mirage",
    "claude plugin update mirage@mirage",
    "agy plugin install https://github.com/Acrazie/mirage/tree/main/mirage",
    "bun run update:clients",
    "pinned to the initial commit",
    "Team Marketplace auto-refresh",
  ]) {
    assert.ok(installDoc.includes(snippet), `docs/01-install.md missing expected text: ${snippet}`);
  }
  assert.equal(
    installDoc.includes("Antigravity Plugins Manager"),
    false,
    "docs/01-install.md must not retain inaccurate Antigravity Plugins Manager text",
  );

  for (const relPath of activeFiles) {
    const text = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
    for (const pattern of forbiddenActivePatterns) {
      assert.doesNotMatch(text, pattern, `${relPath} matched forbidden pattern ${pattern}`);
    }
  }
  const hardcodedMirageVersion = /\bMirage\s+v?\d+\.\d+(?:\.\d+)?\b/i;
  for (const mktRel of [
    ".claude-plugin/marketplace.json",
    ".cursor-plugin/marketplace.json",
    ".agents/plugins/marketplace.json",
  ]) {
    const mktText = fs.readFileSync(path.join(REPO_ROOT, mktRel), "utf8");
    assert.doesNotMatch(mktText, hardcodedMirageVersion, `${mktRel} must not hardcode a Mirage version`);
  }
  const claudeMkt = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".claude-plugin/marketplace.json"), "utf8")) as {
    metadata?: { description?: string };
  };
  assert.equal(claudeMkt.metadata?.description, "Mirage for Claude Code.");
  const scenariosText = fs.readFileSync(path.join(REPO_ROOT, "tests/scenarios.md"), "utf8");
  for (const pattern of retiredScriptPatterns) {
    assert.doesNotMatch(scenariosText, pattern, `tests/scenarios.md matched retired script pattern ${pattern}`);
  }
});
