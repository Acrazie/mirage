import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import { checkGithubYaml } from "./check-github-yaml.mjs";

import { walk } from "./generate-mirage-harness-trees.mjs";
import { validatePlugins } from "./validate-plugins.mjs";

const REPO_ROOT = join(import.meta.dirname, "..");

const VALID_WORKFLOW = readFileSync(join(REPO_ROOT, ".github/workflows/ci.yml"), "utf8");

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
  assert.ok(badWfRes.problems.some((p) => p.includes("expected amd64, arm64 and validate jobs")));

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
  assert.ok(badJobRes.problems.some((p) => p.includes("jobs.validate must always require both native lanes without permissions")));
  assert.ok(badJobRes.problems.some((p) => p.includes("jobs.amd64 must be an unconditional native lane")));
});

test("AC-34: validate accepts only successful native receipts from this attempt", () => {
  const script = parse(VALID_WORKFLOW).jobs.validate.steps[0].run;
  const env = {
    PATH: process.env.PATH,
    GITHUB_REPOSITORY: "example/mirage", GITHUB_EVENT_NAME: "pull_request",
    GITHUB_RUN_ID: "12", GITHUB_RUN_ATTEMPT: "2", GITHUB_SHA: "current",
    AMD64_RESULT: "success", ARM64_RESULT: "success",
    AMD64_RECEIPT: "amd64:example/mirage:pull_request:12:2:current",
    ARM64_RECEIPT: "arm64:example/mirage:pull_request:12:2:current",
  };
  const evaluate = overrides => spawnSync("bash", ["-c", script], { env: { ...env, ...overrides } }).status;
  assert.equal(evaluate({}), 0);
  for (const defect of [
    { AMD64_RESULT: "failure" }, { ARM64_RESULT: "skipped" },
    { AMD64_RESULT: "cancelled", ARM64_RESULT: "cancelled" },
    { ARM64_RECEIPT: "" }, { AMD64_RECEIPT: env.ARM64_RECEIPT },
    { GITHUB_RUN_ATTEMPT: "3" }, { GITHUB_SHA: "newer" },
  ]) assert.equal(evaluate(defect), 1, JSON.stringify(defect));
});

function docsResult(dir, allowDaggerProjection = false) {
  const moduleUrl = new URL("./check-mirage-docs.mjs", import.meta.url).href;
  const source = `import { checkMirageDocs } from ${JSON.stringify(moduleUrl)};
    console.log(JSON.stringify(checkMirageDocs(process.argv[1], { allowDaggerProjection: process.argv[2] === "true" })))`;
  const result = spawnSync("bun", ["--eval", source, dir, String(allowDaggerProjection)], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("checkMirageDocs validates root docs, GitHub root anchors, package GitHub links, and tolerates mailto", (t) => {
  const dir = makeTempDir(t, "mirage-docs-");
  writeFiles(dir, {
    "README.md": `# Root\n\n[Missing file](docs/missing.md)\n[Missing anchor](docs/guide.md#nope)\n[Mail](mailto:dev@example.com)\n`,
    "docs/guide.md": `# Guide\n\n## Present\n`,
    "mirage/README.md": `# Mirage\n\n[Root anchor](https://github.com/Acrazie/mirage#missing)\n[Pkg link](https://github.com/Acrazie/mirage/tree/main/mirage)\n[Bad docs file](https://github.com/Acrazie/mirage/blob/main/docs/nope.md)\n[Bad docs anchor](https://github.com/Acrazie/mirage/blob/main/docs/guide.md#missing)\n[Valid docs anchor](https://github.com/Acrazie/mirage/blob/main/docs/guide.md#present)\n`,
  });

  const result = docsResult(dir);
  assert.ok(result.problems.some((p) => p.includes("README.md links to docs/missing.md: missing repository target")));
  assert.ok(result.problems.some((p) => p.includes("README.md links to docs/guide.md#nope: missing heading")));
  assert.ok(!result.problems.some((p) => p.includes("mailto:dev@example.com")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage#missing: missing heading")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage/tree/main/mirage: use a package-relative link")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage/blob/main/docs/nope.md: missing repository target")));
  assert.ok(result.problems.some((p) => p.includes("https://github.com/Acrazie/mirage/blob/main/docs/guide.md#missing: missing heading")));
  assert.ok(!result.problems.some((p) => p.includes("docs/guide.md#present")));
});

test("parsed links use heading slugs and exact historical or Dagger projection records", t => {
  const dir = makeTempDir(t, "mirage-doc-projection-");
  const source = "docs/specs/2026/12/2026-12-25-history.md";
  const historic = "../../../../.dagger/yarn.lock";
  const projection = "../../../../.dagger/package.json";
  const file = `# A heading

## Repeated

## Repeated

[valid][ref]

[ref]: #repeated-1

\`\`\`md
[ignored](missing.md)
\`\`\`

[history](${historic})

[projection](${projection})

[broken](bogus.md)
`;
  writeFiles(dir, {
    "mirage/README.md": "# Mirage\n",
    [source]: file,
    "docs/specs/2026/12/2026-12-25-current.md": `[unrecorded](${projection})
`,
    "scripts/documentation-link-context.json": JSON.stringify({
      historical: [{ source, link: historic, target: ".dagger/yarn.lock", revision: "a".repeat(40), sha256: "b".repeat(64),
        sourceSha256: createHash("sha256").update(file).digest("hex") }],
      projection: [{ source, link: projection, target: ".dagger/package.json" }],
    }),
  });
  const result = docsResult(dir, true);
  assert.deepEqual(result.projected, [`${source} -> ${projection}`]);
  assert.equal(result.problems.length, 2);
  assert.ok(result.problems.some(value => value.includes("bogus.md")));
  assert.ok(result.problems.some(value => value.includes("2026-12-25-current.md")));
  assert.equal(docsResult(dir).problems.length, 4);
  writeFiles(dir, { ".dagger/package.json": "{}" });
  assert.equal(docsResult(dir).problems.length, 1);
  writeFiles(dir, { [source]: file + "Changed historical source.\n" });
  assert.ok(docsResult(dir).problems.some(value => value.includes("Unused or invalid documentation link exception")));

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

test("commit-msg hook validates arguments, tools, config, stripspace pipeline, and exit codes in an isolated PATH", (t) => {
  const hookPath = join(REPO_ROOT, ".githooks/commit-msg");
  assert.notEqual(statSync(hookPath).mode & 0o111, 0);

  const installNodeStub = (binDir, name, jsBody) => {
    const scriptFile = join(binDir, name + ".stub.mjs");
    const wrapperFile = join(binDir, name);
    writeFileSync(scriptFile, jsBody, "utf8");
    writeFileSync(wrapperFile, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(scriptFile)} "$@"\n`, "utf8");
    chmodSync(wrapperFile, 0o755);
  };

  const makeGitStub = (binDir, { exitCode = 0, logPath = "" } = {}) => {
    installNodeStub(
      binDir,
      "git",
      `import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
if (${JSON.stringify(logPath)}) {
  writeFileSync(${JSON.stringify(logPath)}, JSON.stringify({ args }), "utf8");
}
if (args[0] === "stripspace" && args[1] === "--strip-comments") {
  const raw = readFileSync(0, "utf8");
  const stripped = raw
    .split("\\n")
    .filter((line) => !line.startsWith("#"))
    .join("\\n")
    .replace(/^\\n+/, "");
  process.stdout.write(stripped);
}
process.exit(${exitCode});
`,
    );
  };

  const makeClintStub = (binDir, { exitCode = 0, logPath = "" } = {}) => {
    installNodeStub(
      binDir,
      "fluidise-clint",
      `import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const stdin = readFileSync(0, "utf8");
if (${JSON.stringify(logPath)}) {
  writeFileSync(${JSON.stringify(logPath)}, JSON.stringify({ args, stdin }), "utf8");
}
process.exit(${exitCode});
`,
    );
  };

  const runHook = (targetHook, args, { binDir, cwd = REPO_ROOT }) =>
    spawnSync("/bin/bash", [targetHook, ...args], {
      cwd,
      encoding: "utf8",
      env: { PATH: binDir },
    });

  const emptyBin = makeTempDir(t, "mirage-cm-empty-bin-");
  const workDir = makeTempDir(t, "mirage-cm-work-");

  const missingArg = runHook(hookPath, [], { binDir: emptyBin });
  assert.equal(missingArg.status, 2);
  assert.notEqual(missingArg.stderr.trim(), "");

  const missingFile = runHook(hookPath, [join(workDir, "does-not-exist")], { binDir: emptyBin });
  assert.equal(missingFile.status, 2);
  assert.notEqual(missingFile.stderr.trim(), "");

  const dirArg = runHook(hookPath, [workDir], { binDir: emptyBin });
  assert.equal(dirArg.status, 2);
  assert.notEqual(dirArg.stderr.trim(), "");

  if (process.getuid?.() !== 0) {
    const unreadable = join(workDir, "unreadable.msg");
    writeFileSync(unreadable, "feat: secret\n", "utf8");
    chmodSync(unreadable, 0o000);
    try {
      const unreadableRes = runHook(hookPath, [unreadable], { binDir: emptyBin });
      assert.equal(unreadableRes.status, 2);
      assert.notEqual(unreadableRes.stderr.trim(), "");
    } finally {
      chmodSync(unreadable, 0o644);
    }
  }

  const msgFile = join(workDir, "COMMIT_EDITMSG");
  writeFileSync(msgFile, "feat(hooks): add lint\n", "utf8");

  const gitOnlyBin = makeTempDir(t, "mirage-cm-git-only-");
  makeGitStub(gitOnlyBin);
  const noClint = runHook(hookPath, [msgFile], { binDir: gitOnlyBin });
  assert.equal(noClint.status, 1);
  assert.match(noClint.stderr, /brew install Fluidise\/homebrew-tap\/fluidise-clint/);
  assert.match(noClint.stderr, /cargo install fluidise-clint/);

  const clintOnlyBin = makeTempDir(t, "mirage-cm-clint-only-");
  makeClintStub(clintOnlyBin);
  const noGit = runHook(hookPath, [msgFile], { binDir: clintOnlyBin });
  assert.equal(noGit.status, 2);
  assert.notEqual(noGit.stderr.trim(), "");

  const failingGitBin = makeTempDir(t, "mirage-cm-bad-git-");
  makeGitStub(failingGitBin, { exitCode: 128 });
  makeClintStub(failingGitBin, { exitCode: 0 });
  const badGit = runHook(hookPath, [msgFile], { binDir: failingGitBin });
  assert.equal(badGit.status, 2);
  assert.match(badGit.stderr, /git stripspace/);

  const noConfigRoot = makeTempDir(t, "mirage-cm-noconfig-");
  const copiedHook = join(noConfigRoot, ".githooks/commit-msg");
  mkdirSync(join(noConfigRoot, ".githooks"), { recursive: true });
  cpSync(hookPath, copiedHook);
  const okBin = makeTempDir(t, "mirage-cm-ok-bin-");
  makeGitStub(okBin);
  makeClintStub(okBin);
  const noConfig = runHook(copiedHook, [msgFile], { binDir: okBin });
  assert.equal(noConfig.status, 2);
  assert.match(noConfig.stderr, /fluidise\.toml/);

  const subDir = join(workDir, "nested/subdir");
  mkdirSync(subDir, { recursive: true });
  const relMsgName = "relative.msg";
  const absRelMsg = join(subDir, relMsgName);
  const rawContent = Buffer.from("# leading comment\n\nfeat(hooks): validate commit\n# trailing comment\n", "utf8");
  writeFileSync(absRelMsg, rawContent);

  for (const code of [0, 1, 2]) {
    const binDir = makeTempDir(t, `mirage-cm-code-${code}-`);
    const gitLog = join(binDir, "git.json");
    const clintLog = join(binDir, "clint.json");
    makeGitStub(binDir, { exitCode: 0, logPath: gitLog });
    makeClintStub(binDir, { exitCode: code, logPath: clintLog });

    const res = runHook(hookPath, [relMsgName], { binDir, cwd: subDir });
    assert.equal(res.status, code);
    assert.deepEqual(JSON.parse(readFileSync(gitLog, "utf8")).args, ["stripspace", "--strip-comments"]);
    const clintCall = JSON.parse(readFileSync(clintLog, "utf8"));
    assert.deepEqual(clintCall.args, ["--stdin", "--config", join(REPO_ROOT, "fluidise.toml")]);
    assert.equal(clintCall.stdin, "feat(hooks): validate commit\n");
    assert.deepEqual(readFileSync(absRelMsg), rawContent);
  }

  for (const code of [0, 1]) {
    const sigpipeBin = makeTempDir(t, `mirage-cm-sigpipe-${code}-`);
    makeGitStub(sigpipeBin, { exitCode: 141 });
    makeClintStub(sigpipeBin, { exitCode: code });
    const res = runHook(hookPath, [msgFile], { binDir: sigpipeBin });
    assert.equal(res.status, code);
  }
});
