import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import { checkGithubYaml } from "./check-github-yaml.ts";
import { parseFluidiseConfig, validateCommitTitle } from "./check-pr-ready.ts";
import {
  DEFAULT_TRUSTED_EXPECTATIONS,
  evaluateAutomationPreflight,
  evaluateRenovateProposal,
  validateLinkedConsistency,
  validateRenovateConfig,
} from "./check-automation-policy.ts";
import { validatePlugins } from "./validate-plugins.ts";

const REPO_ROOT = join(import.meta.dirname, "..");

const VALID_WORKFLOW = readFileSync(join(REPO_ROOT, ".github/workflows/ci.yml"), "utf8");
const VALID_LABELS_WORKFLOW = readFileSync(join(REPO_ROOT, ".github/workflows/labels.yml"), "utf8");
const VALID_RELEASE_WORKFLOW = readFileSync(join(REPO_ROOT, ".github/workflows/release.yml"), "utf8");
const VALID_RELEASE_SCRIPT = readFileSync(join(REPO_ROOT, "scripts/release.ts"), "utf8");
const VALID_LABELER_CONFIG = readFileSync(join(REPO_ROOT, ".github/labeler.yml"), "utf8");
const VALID_FLUIDISE_CONFIG = readFileSync(join(REPO_ROOT, "fluidise.toml"), "utf8");
const VALID_RENOVATE_CONFIG = JSON.parse(readFileSync(join(REPO_ROOT, ".github/renovate.json"), "utf8"));

function makeTempDir(t: { after: (fn: () => void) => void }, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFiles(root: string, entries: Record<string, string>): void {
  for (const [relPath, content] of Object.entries(entries)) {
    const full = join(root, relPath);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
}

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
  const evaluate = (overrides: Record<string, string>) =>
    spawnSync("bash", ["-c", script], { env: { ...env, ...overrides } }).status;
  assert.equal(evaluate({}), 0);
  for (const defect of [
    { AMD64_RESULT: "failure" }, { ARM64_RESULT: "skipped" },
    { AMD64_RESULT: "cancelled", ARM64_RESULT: "cancelled" },
    { ARM64_RECEIPT: "" }, { AMD64_RECEIPT: env.ARM64_RECEIPT },
    { GITHUB_RUN_ATTEMPT: "3" }, { GITHUB_SHA: "newer" },
  ]) assert.equal(evaluate(defect), 1, JSON.stringify(defect));
});

function docsResult(dir: string, allowDaggerProjection = false): { problems: string[]; projected: string[] } {
  const moduleUrl = new URL("./check-mirage-docs.ts", import.meta.url).href;
  const source = `import { checkMirageDocs } from ${JSON.stringify(moduleUrl)};
    console.log(JSON.stringify(checkMirageDocs(process.argv[1], { allowDaggerProjection: process.argv[2] === "true" })))`;
  const result = spawnSync("bun", ["--eval", source, dir, String(allowDaggerProjection)], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout) as { problems: string[]; projected: string[] };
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

test("validatePlugins enforces strict SemVer 2.0.0 and version parity across single-source manifests", (t) => {
  const cloneRepo = () => {
    const dir = makeTempDir(t, "mirage-plugins-");
    for (const entry of [
      "LICENSE",
      "schemas",
      ".cursor-plugin",
      ".claude-plugin",
      ".agents",
      "mirage",
    ]) {
      cpSync(join(REPO_ROOT, entry), join(dir, entry), {
        recursive: true,
        filter: (src) => !src.split("/").includes("node_modules"),
      });
    }
    return dir;
  };

  const setJsonVersion = (filePath: string, version: string) => {
    const data = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
    data.version = version;
    writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
  };

  for (const badVersion of ["01.0.0", "1.0.0-.."]) {
    const dir = cloneRepo();
    setJsonVersion(join(dir, "mirage/plugin.json"), badVersion);
    assert.throws(() => validatePlugins(dir), /invalid SemVer 2\.0\.0 version/);
  }

  const cursorDrift = cloneRepo();
  setJsonVersion(join(cursorDrift, "mirage/.cursor-plugin/plugin.json"), "9.9.9");
  assert.throws(() => validatePlugins(cursorDrift), /cursor: version mismatch/);

  const dynamicVersion = cloneRepo();
  const nextVersion = "2.3.4-rc.1+build.5";
  for (const rel of [
    "mirage/plugin.json",
    "mirage/.cursor-plugin/plugin.json",
    "mirage/.claude-plugin/plugin.json",
    "mirage/.codex-plugin/plugin.json",
  ]) {
    setJsonVersion(join(dynamicVersion, rel), nextVersion);
  }
  const summary = validatePlugins(dynamicVersion);
  assert.equal(summary.length, 1);
});

test("commit-msg hook validates arguments, tools, config, stripspace pipeline, and exit codes in an isolated PATH", (t) => {
  const hookPath = join(REPO_ROOT, ".githooks/commit-msg");
  assert.notEqual(statSync(hookPath).mode & 0o111, 0);

  const installNodeStub = (binDir: string, name: string, jsBody: string) => {
    const scriptFile = join(binDir, name + ".stub.mjs");
    const wrapperFile = join(binDir, name);
    writeFileSync(scriptFile, jsBody, "utf8");
    writeFileSync(wrapperFile, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(scriptFile)} "$@"\n`, "utf8");
    chmodSync(wrapperFile, 0o755);
  };

  const makeGitStub = (binDir: string, { exitCode = 0, logPath = "" } = {}) => {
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

  const makeClintStub = (binDir: string, { exitCode = 0, logPath = "" } = {}) => {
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

  const runHook = (targetHook: string, args: readonly string[], { binDir, cwd = REPO_ROOT }: { binDir: string; cwd?: string }) =>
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

test("AC-35 (10B): validates metadata-only Labels workflow, rejects automerge/triage/pull_request_target/pr-title drift, and preserves broken workflow link detection", async (t) => {
  const validDir = makeTempDir(t, "mirage-10b-labels-valid-");
  writeFiles(validDir, {
    "fluidise.toml": VALID_FLUIDISE_CONFIG,
    ".github/workflows/ci.yml": VALID_WORKFLOW,
    ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW,
    ".github/labeler.yml": VALID_LABELER_CONFIG,
  });
  assert.deepEqual(checkGithubYaml(validDir).problems, []);

  const invalidCases: Array<readonly [string, Record<string, string>, RegExp]> = [
    ["automerge.yml forbidden", { ".github/workflows/automerge.yml": "name: Auto-merge\n" }, /unexpected or retired workflow/],
    ["triage.yml forbidden", { ".github/workflows/triage.yml": "name: Triage\n" }, /unexpected or retired workflow/],
    ["pull_request_target rejected", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("pull_request:", "pull_request_target:") }, /pull_request_target is forbidden/],
    ["labels concurrency rejected when missing", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("cancel-in-progress: true", "cancel-in-progress: false") }, /concurrency/],
    ["labels non-fork guard rejected when missing", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("github.event.pull_request.head.repo.full_name == github.repository", "true") }, /non-fork pull_request/],
    ["labels ubuntu-latest rejected", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("ubuntu-24.04", "ubuntu-latest") }, /ubuntu-24\.04/],
    ["labels contents:write rejected", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("contents: read", "contents: write") }, /contents: write/],
    ["labels checkout rejected", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("actions/labeler@bf12e9b00b37c5c0ca2b87b79b2daf7891dbda13", "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1") }, /checkout|Labeler 7\.0\.0/],
    ["pr-title expression interpolation rejected", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("context.payload.pull_request?.title", "${{ github.event.pull_request.title }}") }, /must not interpolate/],
    ["pr-title fluidise drift rejected", { ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW.replace("const MAX_TITLE_LENGTH = 72;", "const MAX_TITLE_LENGTH = 80;") }, /must match fluidise\.toml/],
    ["labeler retired mirage-v2 rejected", { ".github/labeler.yml": VALID_LABELER_CONFIG.replace("- mirage/**", "- mirage/**\n          - mirage-v2/**") }, /mirage-v2\/\*\*/],
  ];
  for (const [label, extraFiles, pattern] of invalidCases) {
    const dir = makeTempDir(t, "mirage-10b-labels-bad-");
    writeFiles(dir, {
      "fluidise.toml": VALID_FLUIDISE_CONFIG,
      ".github/workflows/ci.yml": VALID_WORKFLOW,
      ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW,
      ".github/labeler.yml": VALID_LABELER_CONFIG,
      ...extraFiles,
    });
    const res = checkGithubYaml(dir);
    assert.ok(res.problems.some((p) => pattern.test(p)), `${label}: ${JSON.stringify(res.problems)}`);
  }

  const parsedLabels = parse(VALID_LABELS_WORKFLOW) as {
    jobs: Record<string, { steps: Array<{ with: { script: string } }> }>;
  };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
    ...args: string[]
  ) => (...fnArgs: unknown[]) => Promise<void>;
  const assignPrScript = new AsyncFunction("github", "context", parsedLabels.jobs["assign-pr"]?.steps[0]?.with.script ?? "");
  const calls: unknown[] = [];
  const fakeGithub = { rest: { issues: { addAssignees: async (arg: unknown) => calls.push(arg) } } };
  await assignPrScript(fakeGithub, { repo: { owner: "Acrazie", repo: "mirage" }, payload: { pull_request: { number: 45, assignees: [] } } });
  await assignPrScript(fakeGithub, { repo: { owner: "Acrazie", repo: "mirage" }, payload: { pull_request: { number: 46, assignees: [{ login: "Acrazie" }] } } });
  assert.deepEqual(calls, [{ owner: "Acrazie", repo: "mirage", issue_number: 45, assignees: ["Acrazie"] }]);

  const prTitleScript = new AsyncFunction("core", "context", parsedLabels.jobs["pr-title"]?.steps[0]?.with.script ?? "");
  const runPrTitle = async (title: string): Promise<string[]> => {
    const failed: string[] = [];
    await prTitleScript({ setFailed: (msg: string) => failed.push(msg) }, { payload: { pull_request: { title } } });
    return failed;
  };
  assert.deepEqual(await runPrTitle("feat(ci): harden labels workflow"), []);
  assert.deepEqual(await runPrTitle("Merge pull request #53 from Acrazie/chore/release-2.1.0"), []);
  assert.deepEqual(await runPrTitle('Revert "feat(ci): harden labels workflow"'), []);
  assert.equal((await runPrTitle("Update stuff")).length, 1);
  assert.equal((await runPrTitle(`feat(ci): ${"a".repeat(70)}`)).length, 1);

  const parsedFluidise = parseFluidiseConfig(VALID_FLUIDISE_CONFIG);
  assert.equal(validateCommitTitle("fix(pr): validate commit titles", parsedFluidise).ok, true);
  assert.equal(validateCommitTitle("bad commit title", parsedFluidise).ok, false);
  assert.equal(validateCommitTitle(`docs(pr): ${"x".repeat(70)}`, parsedFluidise).ok, false);

  const docDir = makeTempDir(t, "mirage-10b-docs-broken-");
  writeFiles(docDir, {
    "README.md": "# Root\n\nSee [missing](.github/workflows/nonexistent.yml).\n",
    "mirage/README.md": "# Mirage\n",
  });
  const docRes = spawnSync(
    "bun",
    [
      "-e",
      `import { checkMirageDocs } from ${JSON.stringify(join(REPO_ROOT, "scripts/check-mirage-docs.ts"))}; const r = checkMirageDocs(process.argv[1]); console.log(JSON.stringify(r.problems)); process.exit(r.problems.length ? 1 : 0);`,
      docDir,
    ],
    { encoding: "utf8" },
  );
  assert.equal(docRes.status, 1);
  assert.match(docRes.stdout, /nonexistent\.yml.*missing repository target/);
});

test("AC-36 (10B): validates proposal-only Renovate 7 groups, controlled-clock CET/CEST/age/caps/security/major gates, and auto-merge neutralization preflight", () => {
  assert.deepEqual(validateRenovateConfig(VALID_RENOVATE_CONFIG), []);

  const mutations: Array<(c: typeof VALID_RENOVATE_CONFIG) => void> = [
    (c) => { c.platformAutomerge = true; },
    (c) => { c.automerge = true; },
    (c) => { c.vulnerabilityAlerts.automerge = true; },
    (c) => { c.lockFileMaintenance.automerge = true; },
    (c) => { c.labels.push("automerge"); },
    (c) => { c.extends.push("config:automergeAll"); },
    (c) => { c.packageRules[2].automerge = true; },
    (c) => { c.packageRules = c.packageRules.filter((r: { groupName?: string }) => r.groupName !== "ci-tools"); },
    (c) => { c.packageRules.push({ groupName: "bun", matchPackageNames: ["dagger/dagger"], automerge: false }); },
    (c) => { c.packageRules.push({ groupName: "ci-tools", matchPackageNames: ["python"], automerge: false }); },
  ];
  for (const mutate of mutations) {
    const copy = structuredClone(VALID_RENOVATE_CONFIG);
    mutate(copy);
    assert.ok(validateRenovateConfig(copy).length > 0);
  }

  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T06:59:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 2.9 }, {}).decision,
    "wait",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T06:59:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 3 }, {}).decision,
    "propose",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T07:00:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 5 }, {}).decision,
    "wait",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-07-06T05:59:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 3 }, {}).decision,
    "propose",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-07-06T06:00:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 5 }, {}).decision,
    "wait",
  );

  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T06:59:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 4 }, { openOrdinaryPrs: 3 }).decision,
    "wait",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T06:59:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 4 }, { createdThisHour: 2 }).decision,
    "wait",
  );

  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T06:59:00Z", kind: "ordinary", dependency: "ajv", targetVersion: "9.0.0", isMajor: true, releaseAgeDays: 10 }, {}).decision,
    "hold-major",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T06:59:00Z", kind: "ordinary", dependency: "ajv", targetVersion: "9.0.0", isMajor: true, releaseAgeDays: 10, approval: { dependency: "ajv", targetVersion: "9.0.1" } }, {}).decision,
    "hold-major",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-01-05T06:59:00Z", kind: "ordinary", dependency: "ajv", targetVersion: "9.0.0", isMajor: true, releaseAgeDays: 10, approval: { dependency: "ajv", targetVersion: "9.0.0" } }, {}).decision,
    "propose",
  );

  const secBypass = evaluateRenovateProposal(
    VALID_RENOVATE_CONFIG,
    { now: "2026-01-07T14:00:00Z", kind: "security", dependency: "yaml", targetVersion: "2.9.3", releaseAgeDays: 0.5 },
    { openOrdinaryPrs: 3, createdThisHour: 2 },
  );
  assert.equal(secBypass.decision, "propose");
  assert.equal(secBypass.automerge, false);

  assert.equal(
    evaluateRenovateProposal(
      VALID_RENOVATE_CONFIG,
      { now: "2026-01-07T14:00:00Z", kind: "security", dependency: "ajv", targetVersion: "9.0.0", isMajor: true, releaseAgeDays: 0.2 },
      { openOrdinaryPrs: 3, createdThisHour: 2 },
    ).decision,
    "alert-hold-major",
  );
  assert.equal(
    evaluateRenovateProposal(
      VALID_RENOVATE_CONFIG,
      { now: "2026-01-07T14:00:00Z", kind: "ordinary", dependency: "yaml", targetVersion: "2.9.2", releaseAgeDays: 5 },
      { botHasUpstreamWrite: true },
    ).decision,
    "reject",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-02-01T06:30:00Z", kind: "lockfile-maintenance", dependency: "lockfiles", targetVersion: "monthly" }, {}).decision,
    "propose",
  );
  assert.equal(
    evaluateRenovateProposal(VALID_RENOVATE_CONFIG, { now: "2026-02-02T06:30:00Z", kind: "lockfile-maintenance", dependency: "lockfiles", targetVersion: "monthly" }, {}).decision,
    "wait",
  );

  for (const hazardous of [
    { autoMergeRequest: true },
    { mergeQueueEntry: true },
    { labels: ["automerge"] },
    { activeAutoMergeWorkflow: true },
    { rearmDetected: true, neutralizationAuthorized: true, neutralized: true, recheckConfirmed: true },
    { cleanDirectMergePath: true, mergeAuthorized: false },
    { enableFallbackTriggered: true, mergeAuthorized: false },
  ]) {
    assert.equal(evaluateAutomationPreflight(hazardous).blocked, true);
  }
  assert.equal(
    evaluateAutomationPreflight({
      autoMergeRequest: true,
      neutralizationAuthorized: true,
      neutralized: true,
      recheckConfirmed: true,
      rearmDetected: false,
    }).ok,
    true,
  );
});

test("AC-37 (10B): validates linked-surface consistency against trusted expectations and detects partial/SHA/arch/Node-major drift", (t) => {
  interface MkFixtureOverrides {
    bunVer?: string;
    daggerVer?: string;
    node24Ref?: string;
    node26Ref?: string;
    sdkBunVer?: string;
    actionDaggerVer?: string;
    checkoutSha?: string;
    extraImageLine?: string;
  }
  const mkFixture = (overrides: MkFixtureOverrides = {}) => {
    const dir = makeTempDir(t, "mirage-10b-linked-");
    const bunVer = overrides.bunVer ?? "1.5.0";
    const daggerVer = overrides.daggerVer ?? "v0.21.11";
    const node24Ref = overrides.node24Ref ?? "node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202";
    const node26Ref = overrides.node26Ref ?? "node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e";
    const bunImg = `oven/bun:${bunVer}-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d`;
    const sdkBunVer = overrides.sdkBunVer ?? bunVer;
    const actionDaggerVer = overrides.actionDaggerVer ?? daggerVer;
    const checkoutSha = overrides.checkoutSha ?? "3d3c42e5aac5ba805825da76410c181273ba90b1";

    const imageLines = [
      "export const images = {",
      `  bun: "${bunImg}",`,
      `  sdk: "${bunImg}",`,
      `  node24: "${node24Ref}",`,
      `  node26: "${node26Ref}",`,
      '  shellcheck: "koalaman/shellcheck-alpine:v0.12.0@sha256:6c27438a73fe4eefccc8ec6043f212f3fa13c29d7588abc24338ecd11c4245dd",',
      '  actionlint: "rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667",',
      ...(overrides.extraImageLine ? [overrides.extraImageLine] : []),
      "} as const;\n",
    ];
    writeFiles(dir, {
      "package.json": JSON.stringify({ engines: { bun: ">=1.5.0" }, devDependencies: { "@types/bun": bunVer } }),
      ".dagger/package.json": JSON.stringify({ dependencies: { typescript: "5.9.3" }, dagger: { runtime: `bun@${sdkBunVer}`, baseImage: bunImg } }),
      "dagger.json": JSON.stringify({ engineVersion: daggerVer }),
      ".node-version": "26\n",
      ".dagger/src/images.ts": imageLines.join("\n"),
      ".dagger/src/index.ts": 'const t = "https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar"; const l = "https://github.com/leanprover/lean4/releases/download/v4.29.0/lean.tar.zst";\n',
      "scripts/check-ci-native.ts": `if (Bun.version === "${bunVer}") {}\n`,
      ".github/workflows/ci.yml": VALID_WORKFLOW.replaceAll("3d3c42e5aac5ba805825da76410c181273ba90b1", checkoutSha),
      ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW,
      ".github/workflows/release.yml": VALID_RELEASE_WORKFLOW,
      ".github/actions/native-ci/action.yml": readFileSync(join(REPO_ROOT, ".github/actions/native-ci/action.yml"), "utf8").replace("v0.21.11", actionDaggerVer),
    });
    return dir;
  };

  assert.equal(validateLinkedConsistency(mkFixture({ bunVer: "1.5.1" }), { ...DEFAULT_TRUSTED_EXPECTATIONS, bunVersion: "1.5.1" }).ok, true);
  assert.equal(validateLinkedConsistency(mkFixture({ daggerVer: "v0.21.12" }), { ...DEFAULT_TRUSTED_EXPECTATIONS, daggerVersion: "v0.21.12" }).ok, true);
  assert.equal(validateLinkedConsistency(mkFixture({ bunVer: "1.5.1", sdkBunVer: "1.5.0" }), { ...DEFAULT_TRUSTED_EXPECTATIONS, bunVersion: "1.5.1" }).ok, false);
  assert.equal(validateLinkedConsistency(mkFixture({ daggerVer: "v0.21.12", actionDaggerVer: "v0.21.11" }), { ...DEFAULT_TRUSTED_EXPECTATIONS, daggerVersion: "v0.21.12" }).ok, false);
  assert.equal(validateLinkedConsistency(mkFixture({ checkoutSha: "0".repeat(40) }), DEFAULT_TRUSTED_EXPECTATIONS).ok, false);
  const releaseDriftDir = mkFixture();
  writeFiles(releaseDriftDir, {
    ".github/workflows/release.yml": VALID_RELEASE_WORKFLOW.replace(
      "3d3c42e5aac5ba805825da76410c181273ba90b1",
      "0".repeat(40),
    ),
  });
  assert.equal(validateLinkedConsistency(releaseDriftDir, DEFAULT_TRUSTED_EXPECTATIONS).ok, false);
  const appTokenDriftDir = mkFixture();
  writeFiles(appTokenDriftDir, {
    ".github/workflows/release.yml": VALID_RELEASE_WORKFLOW.replace(
      "acaece7d8da19e4b5d04e168913c70a76932682e",
      "0".repeat(40),
    ),
  });
  assert.equal(validateLinkedConsistency(appTokenDriftDir, DEFAULT_TRUSTED_EXPECTATIONS).ok, false);
  const cliffDriftDir = mkFixture();
  writeFiles(cliffDriftDir, {
    ".github/workflows/release.yml": VALID_RELEASE_WORKFLOW.replace(
      "fa21e2fc70046fcfd0e43e5e4613873ab799aff3d9dc8559c00d31b270e417d0",
      "0".repeat(64),
    ),
  });
  assert.equal(validateLinkedConsistency(cliffDriftDir, DEFAULT_TRUSTED_EXPECTATIONS).ok, false);
  assert.equal(validateLinkedConsistency(mkFixture({ node24Ref: "node:22-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202" }), DEFAULT_TRUSTED_EXPECTATIONS).ok, false);
  assert.equal(validateLinkedConsistency(mkFixture({ extraImageLine: '  python: "python:3.14-slim@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0",' }), DEFAULT_TRUSTED_EXPECTATIONS).ok, false);
  assert.equal(validateLinkedConsistency(mkFixture({ extraImageLine: "  python: 'python:3.14-slim@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0'," }), DEFAULT_TRUSTED_EXPECTATIONS).ok, false);
  assert.equal(validateLinkedConsistency(mkFixture(), DEFAULT_TRUSTED_EXPECTATIONS, { bun: ["amd64"] }).ok, false);

  if (statSync(join(REPO_ROOT, ".dagger"), { throwIfNoEntry: false })) {
    assert.deepEqual(validateLinkedConsistency(REPO_ROOT, DEFAULT_TRUSTED_EXPECTATIONS).problems, []);
  }
});

test("AC-03: validates release.yml structure and rejects privilege escalation or pin regressions", (t) => {
  const validDir = makeTempDir(t, "mirage-release-yaml-valid-");
  writeFiles(validDir, {
    "fluidise.toml": VALID_FLUIDISE_CONFIG,
    ".github/workflows/ci.yml": VALID_WORKFLOW,
    ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW,
    ".github/workflows/release.yml": VALID_RELEASE_WORKFLOW,
    ".github/labeler.yml": VALID_LABELER_CONFIG,
    "scripts/release.ts": VALID_RELEASE_SCRIPT,
  });
  assert.deepEqual(checkGithubYaml(validDir).problems, []);

  const invalidCases: Array<readonly [string, string, string, RegExp]> = [
    ["top-level contents write", ".github/workflows/release.yml", VALID_RELEASE_WORKFLOW.replace("permissions: {}", "permissions:\n  contents: write"), /top-level permissions must be \{\}/],
    ["cancel-in-progress true", ".github/workflows/release.yml", VALID_RELEASE_WORKFLOW.replace("cancel-in-progress: false", "cancel-in-progress: true"), /concurrency/],
    ["missing head_repository guard", ".github/workflows/release.yml", VALID_RELEASE_WORKFLOW.replace("github.event.workflow_run.head_repository.full_name == github.repository", "true"), /same-repo successful pushes/],
    ["missing release environment", ".github/workflows/release.yml", VALID_RELEASE_WORKFLOW.replace("    environment: release\n", ""), /environment: release/],
    ["app token in plan", ".github/workflows/release.yml", VALID_RELEASE_WORKFLOW.replace("    steps:\n      - name: Enforce main branch on manual dispatch", "    steps:\n      - uses: actions/create-github-app-token@acaece7d8da19e4b5d04e168913c70a76932682e\n      - name: Enforce main branch on manual dispatch"), /forbidden in jobs\.plan/],
    ["persist-credentials true", ".github/workflows/release.yml", VALID_RELEASE_WORKFLOW.replace("persist-credentials: false", "persist-credentials: true"), /persist-credentials: false/],
    ["missing sha256sum verification", ".github/workflows/release.yml", VALID_RELEASE_WORKFLOW.replace("sha256sum -c -", "true"), /sha256sum -c/],
    ["missing expectedHeadOid", "scripts/release.ts", VALID_RELEASE_SCRIPT.replaceAll("expectedHeadOid", "headOid"), /expectedHeadOid/],
  ];
  for (const [label, targetPath, contents, pattern] of invalidCases) {
    const dir = makeTempDir(t, "mirage-release-yaml-bad-");
    writeFiles(dir, {
      "fluidise.toml": VALID_FLUIDISE_CONFIG,
      ".github/workflows/ci.yml": VALID_WORKFLOW,
      ".github/workflows/labels.yml": VALID_LABELS_WORKFLOW,
      ".github/workflows/release.yml": VALID_RELEASE_WORKFLOW,
      ".github/labeler.yml": VALID_LABELER_CONFIG,
      "scripts/release.ts": VALID_RELEASE_SCRIPT,
      [targetPath]: contents,
    });
    const res = checkGithubYaml(dir);
    assert.ok(res.problems.some((p) => pattern.test(p)), `${label}: ${JSON.stringify(res.problems)}`);
  }
});

test("FC-02: fallow dead-code gate passes on clean copy and rejects dead-code regressions", (t) => {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> };
  assert.match(pkg.scripts["check:repo"] ?? "", /\bbun run check:fallow\b/);
  assert.match(pkg.scripts["check:fallow"] ?? "", /(?:^|\s)--no-cache(?:\s|$)/);

  const fallowBin = join(REPO_ROOT, "node_modules", ".bin", "fallow");
  const runFallow = (rootDir: string) => {
    const res = spawnSync(fallowBin, ["dead-code", "--no-cache", "--format", "json", "--root", rootDir], {
      encoding: "utf8",
    });
    const parsed = JSON.parse(res.stdout) as {
      total_findings: number;
      findings: Array<{ rule?: string; type?: string; kind?: string }>;
    };
    const rules = new Set(parsed.findings.map((f) => f.rule ?? f.kind ?? f.type ?? ""));
    return { status: res.status, totalFindings: parsed.total_findings, rules };
  };

  const makeCopy = () => {
    const dir = makeTempDir(t, "mirage-fallow-gate-");
    for (const rel of ["mirage", "scripts", "package.json", "tsconfig.json", "tsconfig.mirage.json", "fallow.toml", ".github"]) {
      cpSync(join(REPO_ROOT, rel), join(dir, rel), { recursive: true });
    }
    symlinkSync(join(REPO_ROOT, "node_modules"), join(dir, "node_modules"));
    return dir;
  };

  const cleanDir = makeCopy();
  const cleanRes = runFallow(cleanDir);
  assert.equal(cleanRes.status, 0, `expected clean exit 0, got ${cleanRes.status} (${JSON.stringify([...cleanRes.rules])})`);
  assert.equal(cleanRes.totalFindings, 0);
  assert.equal(existsSync(join(cleanDir, ".fallow")), false);

  const cases: Array<{ name: string; expectedRule: string; mutate: (dir: string) => void }> = [
    {
      name: "unused-file",
      expectedRule: "unused-file",
      mutate: (dir) => {
        writeFileSync(join(dir, "scripts", "__unused-probe.ts"), "export const __unusedProbe = 1;\n", "utf8");
      },
    },
    {
      name: "unused-export",
      expectedRule: "unused-export",
      mutate: (dir) => {
        const target = join(dir, "mirage", "scripts", "_confined.mts");
        writeFileSync(target, readFileSync(target, "utf8") + "\nexport const __unusedExportProbe = 1;\n", "utf8");
      },
    },
    {
      name: "unused-type",
      expectedRule: "unused-type",
      mutate: (dir) => {
        const target = join(dir, "mirage", "scripts", "_confined.mts");
        writeFileSync(target, readFileSync(target, "utf8") + "\nexport type __UnusedTypeProbe = string;\n", "utf8");
      },
    },
    {
      name: "duplicate-export",
      expectedRule: "duplicate-export",
      mutate: (dir) => {
        const a = join(dir, "scripts", "check-junit.ts");
        const b = join(dir, "scripts", "check-tool-runtime.ts");
        const c = join(dir, "scripts", "check-matrix.ts");
        writeFileSync(a, readFileSync(a, "utf8") + "\nexport const dupProbe = 1;\n", "utf8");
        writeFileSync(b, readFileSync(b, "utf8") + "\nexport const dupProbe = 2;\n", "utf8");
        writeFileSync(
          c,
          readFileSync(c, "utf8") +
            '\nimport { dupProbe as dupA } from "./check-junit.ts";\nimport { dupProbe as dupB } from "./check-tool-runtime.ts";\nvoid dupA; void dupB;\n',
          "utf8",
        );
      },
    },
    {
      name: "unused-dev-dependency",
      expectedRule: "unused-dev-dependency",
      mutate: (dir) => {
        const p = join(dir, "package.json");
        const manifest = JSON.parse(readFileSync(p, "utf8")) as { devDependencies: Record<string, string> };
        manifest.devDependencies["__unused-probe-pkg"] = "1.0.0";
        writeFileSync(p, JSON.stringify(manifest, null, 2) + "\n", "utf8");
      },
    },
    {
      name: "unlisted-binary",
      expectedRule: "unlisted-binary",
      mutate: (dir) => {
        const p = join(dir, "package.json");
        const manifest = JSON.parse(readFileSync(p, "utf8")) as { scripts: Record<string, string> };
        manifest.scripts["probe:bin"] = "definitely-unlisted-binary-xyz";
        writeFileSync(p, JSON.stringify(manifest, null, 2) + "\n", "utf8");
      },
    },
  ];

  for (const tc of cases) {
    const dir = makeCopy();
    tc.mutate(dir);
    const res = runFallow(dir);
    assert.notEqual(res.status, 0, `${tc.name}: expected non-zero exit`);
    assert.ok(res.rules.has(tc.expectedRule), `${tc.name}: expected rule ${tc.expectedRule}, got ${JSON.stringify([...res.rules])}`);
  }
});
