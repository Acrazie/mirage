import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkGithubYaml } from "./check-github-yaml.mjs";
import { checkMirageDocs } from "./check-mirage-docs.mjs";
import { walk } from "./generate-mirage-harness-trees.mjs";
import { validatePlugins } from "./validate-plugins.mjs";

const REPO_ROOT = join(import.meta.dirname, "..");

const VALID_WORKFLOW = `name: CI
on:
  pull_request:
  push:
    branches:
      - main
permissions: {}
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: \${{ github.event_name == 'pull_request' }}
jobs:
  validate:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
      - uses: dagger/dagger-for-github@27b130bf0f79a7f6fbbbe0fbca6760dc9bb40a77
`;

function makeTempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFiles(root, entries) {
  for (const [relPath, content] of Object.entries(entries)) {
    const full = join(root, relPath);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
}

test("check-bun-tests.sh preserves cwd, rejects empty/skipped/failing tests, and accepts passing tests", (t) => {
  const dir = makeTempDir(t, "mirage-bun-tests-");
  const runner = join(import.meta.dirname, "check-bun-tests.sh");
  const file = join(dir, "sample.test.ts");
  const run = (body, { cwd = REPO_ROOT, arg = file } = {}) => {
    writeFileSync(file, body, "utf8");
    return spawnSync("bash", [runner, arg], { cwd, encoding: "utf8", env: { PATH: process.env.PATH } });
  };

  for (const body of ["", 'import { test } from "bun:test"; test.skip("later", () => {});']) {
    const result = run(body);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No passing bun tests|Bun tests failed/);
  }

  const pass = run('import { test, expect } from "bun:test"; test("ok", () => { expect(1).toBe(1); });', {
    cwd: dir,
    arg: "sample.test.ts",
  });
  assert.equal(pass.status, 0);

  const fail = run('import { test, expect } from "bun:test"; test("bad", () => { expect(1).toBe(2); });');
  assert.equal(fail.status, 1);
  assert.match(fail.stderr, /Bun tests failed/);
});

test("walk excludes node_modules and .DS_Store without touching harness/mirage", (t) => {
  const dir = makeTempDir(t, "mirage-walk-");
  writeFiles(dir, {
    "a.txt": "ok",
    "nested/b.txt": "ok",
    ".DS_Store": "junk",
    "node_modules/pkg/index.js": "junk",
    "nested/node_modules/dep/index.js": "junk",
  });
  const found = walk(dir).map((p) => p.slice(dir.length + 1)).sort();
  assert.deepEqual(found, ["a.txt", "nested/b.txt"]);
});

test("checkGithubYaml validates ci.yml and issue templates and detects all malformed cases", (t) => {
  const validDir = makeTempDir(t, "mirage-yaml-valid-");
  writeFiles(validDir, {
    ".github/workflows/ci.yml": VALID_WORKFLOW,
    ".github/ISSUE_TEMPLATE/config.yml": "blank_issues_enabled: false\n",
    ".github/ISSUE_TEMPLATE/bug.yml": `name: Bug
description: Report a bug
labels: [bug]
body:
  - type: dropdown
    attributes:
      label: Host
      options: [Cursor, Codex]
  - type: checkboxes
    attributes:
      label: Checks
      options:
        - label: Verified
`,
  });
  const validRes = checkGithubYaml(validDir);
  assert.deepEqual(validRes.problems, []);
  assert.equal(validRes.filesChecked, 3);

  const invalidYamlDir = makeTempDir(t, "mirage-yaml-syntax-");
  writeFiles(invalidYamlDir, {
    ".github/workflows/ci.yml": VALID_WORKFLOW,
    ".github/ISSUE_TEMPLATE/broken.yml": "name: [unterminated\n",
  });
  const syntaxRes = checkGithubYaml(invalidYamlDir);
  assert.ok(syntaxRes.problems.some((p) => p.includes("broken.yml: invalid YAML")));

  const badFormsDir = makeTempDir(t, "mirage-yaml-forms-");
  writeFiles(badFormsDir, {
    ".github/workflows/ci.yml": VALID_WORKFLOW,
    ".github/ISSUE_TEMPLATE/config.yaml": "blank_issues_enabled: yes-please\n",
    ".github/ISSUE_TEMPLATE/bad.yml": `name: Bad
description: Broken dropdown
labels: [bug]
body:
  - type: dropdown
    extra: forbidden
    attributes:
      label: Pick one
`,
    ".github/ISSUE_TEMPLATE/bad.yaml": `name: Bad YAML
description: Broken checkboxes and markdown
labels: []
body:
  - type: checkboxes
    attributes:
      label: Confirm
      options: []
  - type: markdown
    attributes: {}
`,
  });
  const formsRes = checkGithubYaml(badFormsDir);
  assert.ok(formsRes.problems.some((p) => p.includes("config.yaml: blank_issues_enabled must be a boolean")));
  assert.ok(formsRes.problems.some((p) => p.includes('bad.yml: body[0] has unsupported key "extra"')));
  assert.ok(formsRes.problems.some((p) => p.includes("bad.yml: body[0] attributes.options must be a non-empty array")));
  assert.ok(formsRes.problems.some((p) => p.includes("bad.yaml: labels must be non-empty")));
  assert.ok(formsRes.problems.some((p) => p.includes("bad.yaml: body[0] attributes.options must be a non-empty array")));
  assert.ok(formsRes.problems.some((p) => p.includes("bad.yaml: body[1] attributes.value must be a non-empty string")));

  const missingWfDir = makeTempDir(t, "mirage-yaml-missing-wf-");
  writeFiles(missingWfDir, {
    ".github/ISSUE_TEMPLATE/config.yml": "blank_issues_enabled: true\n",
  });
  const missingWfRes = checkGithubYaml(missingWfDir);
  assert.ok(missingWfRes.problems.some((p) => p.includes("missing required workflow .github/workflows/ci.yml")));

  const badWfDir = makeTempDir(t, "mirage-yaml-bad-wf-");
  writeFiles(badWfDir, {
    ".github/workflows/ci.yml": `name: CI
on:
  pull_request:
    paths:
      - "mirage/**"
  push:
    branches:
      - develop
permissions:
  contents: read
concurrency:
  group: ""
  cancel-in-progress: true
jobs:
  other:
    runs-on: ubuntu-latest
    steps:
      - run: echo nope
`,
  });
  const badWfRes = checkGithubYaml(badWfDir);
  assert.ok(badWfRes.problems.some((p) => p.includes("top-level permissions must be {}")));
  assert.ok(badWfRes.problems.some((p) => p.includes("on.pull_request must be present and unfiltered")));
  assert.ok(badWfRes.problems.some((p) => p.includes('on.push.branches must be ["main"]')));
  assert.ok(badWfRes.problems.some((p) => p.includes("concurrency.group must be a non-empty string")));
  assert.ok(badWfRes.problems.some((p) => p.includes("concurrency.cancel-in-progress must be")));
  assert.ok(badWfRes.problems.some((p) => p.includes("jobs.validate must exist with steps")));

  const badValidateJobDir = makeTempDir(t, "mirage-yaml-bad-job-");
  writeFiles(badValidateJobDir, {
    ".github/workflows/ci.yml": `name: CI
on:
  pull_request:
  push:
    branches:
      - main
permissions: {}
concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: \${{ github.event_name == 'pull_request' }}
jobs:
  validate:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - run: echo nope
`,
  });
  const badJobRes = checkGithubYaml(badValidateJobDir);
  assert.ok(badJobRes.problems.some((p) => p.includes('jobs.validate.permissions.contents must be "read"')));
  assert.ok(badJobRes.problems.some((p) => p.includes("jobs.validate must use dagger/dagger-for-github@")));
});

test("checkMirageDocs validates root docs, GitHub root anchors, package GitHub links, and tolerates mailto", (t) => {
  const dir = makeTempDir(t, "mirage-docs-");
  writeFiles(dir, {
    "README.md": `# Root\n\n[Missing file](docs/missing.md)\n[Missing anchor](docs/guide.md#nope)\n[Mail](mailto:dev@example.com)\n`,
    "docs/guide.md": `# Guide\n\n## Present\n`,
    "mirage/README.md": `# Mirage\n\n[Root anchor](https://github.com/Acrazie/mirage#missing)\n[Pkg link](https://github.com/Acrazie/mirage/tree/main/mirage)\n[Bad docs file](https://github.com/Acrazie/mirage/blob/main/docs/nope.md)\n[Bad docs anchor](https://github.com/Acrazie/mirage/blob/main/docs/guide.md#missing)\n[Valid docs anchor](https://github.com/Acrazie/mirage/blob/main/docs/guide.md#present)\n`,
  });

  const result = checkMirageDocs(dir);
  assert.ok(result.problems.some((p) => p.includes("README.md links to docs/missing.md: missing repository target")));
  assert.ok(result.problems.some((p) => p.includes("README.md links to docs/guide.md#nope: missing heading")));
  assert.ok(!result.problems.some((p) => p.includes("mailto:dev@example.com")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage#missing: missing heading")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage/tree/main/mirage: use a package-relative link")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage/blob/main/docs/nope.md: missing repository target")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage/blob/main/docs/guide.md#missing: missing heading")));
  assert.ok(!result.problems.some((p) => p.includes("docs/guide.md#present")));
});

test("validatePlugins enforces strict SemVer 2.0.0 and version parity across source and manifests", (t) => {
  const cloneRepo = () => {
    const dir = makeTempDir(t, "mirage-plugins-");
    for (const entry of [
      "LICENSE",
      "schemas",
      ".cursor-plugin",
      ".claude-plugin",
      ".agents",
      "mirage",
      "harness/mirage",
    ]) {
      cpSync(join(REPO_ROOT, entry), join(dir, entry), {
        recursive: true,
        filter: (src) => !src.split("/").includes("node_modules"),
      });
    }
    return dir;
  };

  const setJsonVersion = (filePath, version) => {
    const data = JSON.parse(readFileSync(filePath, "utf8"));
    data.version = version;
    writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
  };

  for (const badVersion of ["01.0.0", "1.0.0-.."]) {
    const dir = cloneRepo();
    setJsonVersion(join(dir, "mirage/plugin.json"), badVersion);
    assert.throws(() => validatePlugins(dir), /invalid SemVer 2\.0\.0 version/);
  }

  const cursorDrift = cloneRepo();
  setJsonVersion(join(cursorDrift, "mirage/.cursor-plugin/plugin.json"), "2.0.0");
  assert.throws(() => validatePlugins(cursorDrift), /mirage: version mismatch/);

  const generatedDrift = cloneRepo();
  setJsonVersion(join(generatedDrift, "harness/mirage/antigravity/plugin.json"), "2.0.0");
  assert.throws(() => validatePlugins(generatedDrift), /harness\/mirage\/antigravity: version mismatch/);

  const dynamicVersion = cloneRepo();
  const nextVersion = "2.3.4-rc.1+build.5";
  for (const rel of [
    "mirage/plugin.json",
    "mirage/.cursor-plugin/plugin.json",
    "harness/mirage/claude-code/plugin.json",
    "harness/mirage/claude-code/.claude-plugin/plugin.json",
    "harness/mirage/codex/.codex-plugin/plugin.json",
    "harness/mirage/antigravity/plugin.json",
  ]) {
    setJsonVersion(join(dynamicVersion, rel), nextVersion);
  }
  const summary = validatePlugins(dynamicVersion);
  assert.equal(summary.length, 4);
});
