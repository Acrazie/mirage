import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readConfinedFileUtf8 } from "../mirage/scripts/_confined.mts";
import {
  detectGitRemoteHost,
  isStateGitignored,
  parseStrictToml,
  runCli,
  statIdentity,
  validateConfigObject,
} from "../mirage/scripts/mirage-config.mts";

const VALID_TOML = `# Mirage project config
version = 1

[specs]
dir = "docs/specs"
language = "en"
pattern = 'YYYY/MM/YYYY-MM-DD-subject.md'

[verification]
check = "bun run check"
test = "bun test"
skills = [
  ".agents/skills/verify-app/SKILL.md", # inline comment
]

[git]
default_branch = "main"
draft_by_default = true

[forge]
provider = "github"
pr_template = ".github/pull_request_template.md"
merge_method = "merge"
profile = "solo"

[dx]
hooks_tool = "native"
linters = ["oxlint"]

[retro]
auto_detect_sources = true
sources = ["git-history", "ci-failures"]
layers = ["linter", "hooks", "skills", "agents-md"]
exclude_paths = ["docs/legacy.md"]
`;

function withTempDir<T>(fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "mirage-config-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("RSR-02: strict TOML parser accepts valid commented config with escapes and rejects unsupported syntax", () => {
  const parsed = parseStrictToml(VALID_TOML) as {
    version: number;
    specs: { dir: string };
    verification: { skills: string[] };
    git: { draft_by_default: boolean };
    forge: { provider: string };
    retro: { sources: string[] };
  };
  assert.equal(parsed.version, 1);
  assert.equal(parsed.specs.dir, "docs/specs");
  assert.deepEqual(parsed.verification.skills, [".agents/skills/verify-app/SKILL.md"]);
  assert.equal(parsed.git.draft_by_default, true);
  assert.equal(parsed.forge.provider, "github");
  assert.deepEqual(parsed.retro.sources, ["git-history", "ci-failures"]);

  const validated = validateConfigObject(parsed);
  assert.equal(validated.ok, true);

  const escaped = parseStrictToml('version = 1\n[verification]\ncheck = "echo \\"ok\\"\\n"\n') as {
    verification: { check: string };
  };
  assert.equal(escaped.verification.check, 'echo "ok"\n');

  const invalidCases: Array<readonly [string, string]> = [
    ["CR ending", "version = 1\r\n"],
    ["unknown top-level key", "version = 1\nextra = true\n"],
    ["unknown table", "version = 1\n[other]\na = 1\n"],
    ["unknown section key", "version = 1\n[specs]\nunknown = \"x\"\n"],
    ["duplicate key", "version = 1\nversion = 1\n"],
    ["duplicate table", "version = 1\n[specs]\n[specs]\n"],
    ["inline table", "version = 1\nspecs = { dir = \"docs\" }\n"],
    ["multiline basic string", 'version = 1\n[specs]\ndir = """docs"""\n'],
    ["multiline literal string", "version = 1\n[specs]\ndir = '''docs'''\n"],
    ["float value", "version = 1.5\n"],
    ["invalid enum", 'version = 1\n[forge]\nprovider = "bitbucket"\n'],
    ["path traversal", 'version = 1\n[specs]\ndir = "../outside"\n'],
    ["invalid array entry", 'version = 1\n[dx]\nlinters = [123]\n'],
    ["missing version", '[specs]\ndir = "docs/specs"\n'],
  ];
  for (const [label, bad] of invalidCases) {
    let failed = false;
    try {
      const obj = parseStrictToml(bad);
      failed = !validateConfigObject(obj).ok;
    } catch {
      failed = true;
    }
    assert.equal(failed, true, `Expected rejection for ${label}`);
  }
});

test("RSR-02: validate and inspect reject symlinks, hard links, and root escapes without touching config", () => {
  withTempDir((root) => {
    const mirageDir = join(root, ".mirage");
    mkdirSync(mirageDir, { recursive: true });
    const configFile = join(mirageDir, "config.toml");
    writeFileSync(configFile, VALID_TOML);
    writeFileSync(join(root, "AGENTS.md"), "# Repo\n");
    writeFileSync(join(root, ".gitignore"), ".mirage/state.json\n");
    mkdirSync(join(root, ".agents/skills/verify-app"), { recursive: true });
    writeFileSync(join(root, ".agents/skills/verify-app/SKILL.md"), "# Verify\n");
    mkdirSync(join(root, ".githooks"), { recursive: true });
    writeFileSync(join(root, ".githooks/commit-msg"), "#!/bin/sh\n");

    const okRes = runCli(["validate", "--root", root]);
    assert.equal(okRes.exitCode, 0);
    assert.equal(okRes.result.ok, true);
    assert.equal(okRes.result.stateGitignored, true);

    const inspectRes = runCli(["inspect", "--root", root]);
    assert.equal(inspectRes.exitCode, 0);
    assert.equal(inspectRes.result.configValid, true);
    assert.equal((inspectRes.result.files as Record<string, boolean>)["AGENTS.md"], true);
    assert.deepEqual(inspectRes.result.verificationSkills, [".agents/skills/verify-app/SKILL.md"]);
    assert.deepEqual(inspectRes.result.dxTools, [{ tool: "native", marker: ".githooks/commit-msg" }]);
    assert.equal(readFileSync(configFile, "utf8"), VALID_TOML);

    const escapeRes = runCli(["validate", "--root", root, "--config", "../outside.toml"]);
    assert.equal(escapeRes.exitCode, 1);

    const badFlag = runCli(["validate", "--unknown"]);
    assert.equal(badFlag.exitCode, 2);

    const hardLink = join(mirageDir, "hard.toml");
    linkSync(configFile, hardLink);
    const hardRes = runCli(["validate", "--root", root]);
    assert.equal(hardRes.exitCode, 1);
    assert.match((hardRes.result.errors as string[]).join("\n"), /nlink=2/);
    rmSync(hardLink);

    const outer = join(root, "outer.toml");
    writeFileSync(outer, VALID_TOML);
    const sym = join(mirageDir, "sym.toml");
    symlinkSync(outer, sym);
    const symRes = runCli(["validate", "--root", root, "--config", ".mirage/sym.toml"]);
    assert.equal(symRes.exitCode, 1);
    assert.match((symRes.result.errors as string[]).join("\n"), /Symlink/);
  });
});

test("RSR-03: state-read and state-update work without git, preserve TOML comments, and enforce confinement", () => {
  withTempDir((root) => {
    const mirageDir = join(root, ".mirage");
    mkdirSync(mirageDir, { recursive: true });
    const configFile = join(mirageDir, "config.toml");
    writeFileSync(configFile, VALID_TOML);

    const missing = runCli(["state-read", "--root", root]);
    assert.equal(missing.exitCode, 0);
    assert.equal(missing.result.exists, false);
    assert.equal(isStateGitignored(root).gitignored, false);

    writeFileSync(join(root, ".gitignore"), ".mirage/state.json\n");
    assert.equal(isStateGitignored(root).gitignored, true);

    const inputPath = join(root, "state-input.json");
    const sampleState = {
      schemaVersion: 1,
      detectedSources: {
        "git-history": { available: true, detail: "mock" },
      },
      retroCursor: {
        lastRunAt: "2026-12-28T00:00:00Z",
        lastCommitSha: null,
        lastCiRunId: null,
        lastTranscriptWatermark: null,
      },
      signals: [{ id: "sig-1", source: "git-history", category: "fix", summary: "retry fix", count: 2, firstSeenAt: "2026-12-28T00:00:00Z", lastSeenAt: "2026-12-28T00:00:00Z", refs: ["abc1234"] }],
    };
    writeFileSync(inputPath, JSON.stringify(sampleState));

    const updated = runCli(["state-update", "--root", root, "--input", inputPath]);
    assert.equal(updated.exitCode, 0);
    assert.equal(updated.result.gitignored, true);
    assert.equal(updated.result.signalCount, 1);
    assert.equal(readFileSync(configFile, "utf8"), VALID_TOML);

    const readBack = runCli(["state-read", "--root", root]);
    assert.equal(readBack.exitCode, 0);
    assert.equal(readBack.result.exists, true);
    assert.equal((readBack.result.state as { signals: unknown[] }).signals.length, 1);

    const symInput = join(root, "sym-input.json");
    symlinkSync(inputPath, symInput);
    const symInputRes = runCli(["state-update", "--root", root, "--input", symInput]);
    assert.equal(symInputRes.exitCode, 1);
    assert.match(String(symInputRes.result.error), /Symlink/);

    const badJsonPath = join(root, "bad.json");
    writeFileSync(badJsonPath, "{not-json");
    const badJsonRes = runCli(["state-update", "--root", root, "--input", badJsonPath]);
    assert.equal(badJsonRes.exitCode, 1);

    const statePath = join(mirageDir, "state.json");
    const hardState = join(mirageDir, "state-hard.json");
    linkSync(statePath, hardState);
    const hardStateRes = runCli(["state-update", "--root", root, "--input", inputPath]);
    assert.equal(hardStateRes.exitCode, 1);
    assert.match(String(hardStateRes.result.error), /nlink=2/);
  });
});

test("W1-01 / W1-05: inspect honors custom specs.dir and forge.pr_template, fails closed on symlinks/missing root/FIFO/dev-ino swap", () => {
  withTempDir((root) => {
    const mirageDir = join(root, ".mirage");
    mkdirSync(mirageDir, { recursive: true });
    mkdirSync(join(root, "rfcs"), { recursive: true });
    mkdirSync(join(root, ".github"), { recursive: true });
    writeFileSync(join(root, ".github/PR.md"), "# PR\n");
    writeFileSync(
      join(mirageDir, "config.toml"),
      'version = 1\n[specs]\ndir = "rfcs"\n[forge]\npr_template = ".github/PR.md"\n',
    );

    const res = runCli(["inspect", "--root", root]);
    assert.equal(res.exitCode, 0);
    assert.equal(res.result.effectiveSpecsDir, "rfcs");
    assert.equal(res.result.effectivePrTemplate, ".github/PR.md");
    const files = res.result.files as Record<string, boolean>;
    assert.equal(files["rfcs"], true);
    assert.equal(files[".github/PR.md"], true);
    assert.deepEqual(res.result.confinementErrors, []);

    const missingRoot = runCli(["inspect", "--root", join(root, "does-not-exist")]);
    assert.equal(missingRoot.exitCode, 1);
    assert.equal(missingRoot.result.ok, false);

    const outer = mkdtempSync(join(realpathSync(tmpdir()), "mirage-sym-outer-"));
    try {
      mkdirSync(join(outer, "specs"), { recursive: true });
      mkdirSync(join(root, "docs"), { recursive: true });
      symlinkSync(outer, join(root, "docs/sym"));
      writeFileSync(
        join(mirageDir, "config.toml"),
        'version = 1\n[specs]\ndir = "docs/sym/specs"\n[forge]\npr_template = ".github/PR.md"\n',
      );
      const symParentRes = runCli(["inspect", "--root", root]);
      assert.equal(symParentRes.exitCode, 0);
      assert.equal((symParentRes.result.files as Record<string, boolean>)["docs/sym/specs"], false);
      assert.ok((symParentRes.result.confinementErrors as string[]).some((e) => /Symlink/.test(e)));

      const symRoot = join(outer, "sym-root");
      symlinkSync(root, symRoot);
      const trailingSlashRes = runCli(["validate", "--root", symRoot + "/"]);
      assert.equal(trailingSlashRes.exitCode, 1);
      assert.match((trailingSlashRes.result.errors as string[]).join("\n"), /symlink/i);

      writeFileSync(join(root, "swap.txt"), "original\n");
      const swapRes = readConfinedFileUtf8(root, "swap.txt", {
        beforeOpen: () => {
          writeFileSync(join(root, "swap-new.txt"), "swapped\n");
          renameSync(join(root, "swap-new.txt"), join(root, "swap.txt"));
        },
      });
      assert.equal(swapRes.ok, false);
      if (!swapRes.ok) assert.match(swapRes.reason, /dev\/ino mismatch/);
    } finally {
      rmSync(outer, { recursive: true, force: true });
    }

    const fifoConfig = join(mirageDir, "fifo.toml");
    const mk = spawnSync("mkfifo", [fifoConfig]);
    if (mk.status === 0) {
      const fifoVal = runCli(["validate", "--root", root, "--config", ".mirage/fifo.toml"]);
      assert.equal(fifoVal.exitCode, 1);
      assert.match((fifoVal.result.errors as string[]).join("\n"), /Non-regular/);

      const fifoInput = runCli(["state-update", "--root", root, "--input", fifoConfig]);
      assert.equal(fifoInput.exitCode, 1);
      assert.match(String(fifoInput.result.error), /Non-regular/);
    }
  });
});

test("W2-03: stat-identity reports exact identity, catches inode swaps with identical bytes, rejects unsafe paths, and exits 2 on bad flags", () => {
  withTempDir((root) => {
    // (a) Absent without expectations
    const absentOk = statIdentity({ root, path: "docs/domain.md" });
    assert.equal(absentOk.ok, true);
    assert.equal(absentOk.exists, false);
    assert.deepEqual(absentOk.mismatches, []);

    // (b) Absent with expectation fails exit 1
    const absentExp = runCli(["stat-identity", "--root", root, "--path", "docs/domain.md", "--expect-sha256", "a".repeat(64)]);
    assert.equal(absentExp.exitCode, 1);
    assert.equal(absentExp.result.ok, false);
    assert.equal(absentExp.result.exists, false);

    // (c) + (d) Existing file exact identity + matching expectations
    const content = "domain glossary v1\n";
    writeFileSync(join(root, "target.txt"), content);
    const id1 = statIdentity({ root, path: "target.txt" });
    assert.equal(id1.ok, true);
    assert.equal(id1.exists, true);
    assert.equal(id1.nlink, 1);
    assert.equal(id1.size, Buffer.byteLength(content));
    const matchRes = runCli([
      "stat-identity",
      "--root", root,
      "--path", "target.txt",
      "--expect-dev", String(id1.dev),
      "--expect-ino", String(id1.ino),
      "--expect-sha256", String(id1.sha256),
    ]);
    assert.equal(matchRes.exitCode, 0);
    assert.equal(matchRes.result.ok, true);

    // (e) Rename-swap with identical bytes fails --expect-ino
    writeFileSync(join(root, "target-new.txt"), content);
    renameSync(join(root, "target-new.txt"), join(root, "target.txt"));
    const swapIno = runCli([
      "stat-identity",
      "--root", root,
      "--path", "target.txt",
      "--expect-ino", String(id1.ino),
    ]);
    assert.equal(swapIno.exitCode, 1);
    assert.equal(swapIno.result.ok, false);
    assert.match((swapIno.result.mismatches as string[]).join(" "), /ino mismatch/);

    // (f) Modified bytes fail --expect-sha256
    writeFileSync(join(root, "target.txt"), "domain glossary v2\n");
    const badSha = runCli([
      "stat-identity",
      "--root", root,
      "--path", "target.txt",
      "--expect-sha256", String(id1.sha256),
    ]);
    assert.equal(badSha.exitCode, 1);
    assert.match((badSha.result.mismatches as string[]).join(" "), /sha256 mismatch/);

    // (g) Symlink, hard link, FIFO, and escaping path fail exit 1
    symlinkSync(join(root, "target.txt"), join(root, "sym.txt"));
    assert.equal(runCli(["stat-identity", "--root", root, "--path", "sym.txt"]).exitCode, 1);
    linkSync(join(root, "target.txt"), join(root, "hard.txt"));
    assert.equal(runCli(["stat-identity", "--root", root, "--path", "hard.txt"]).exitCode, 1);
    assert.equal(runCli(["stat-identity", "--root", root, "--path", "../escape.txt"]).exitCode, 1);
    const fifoPath = join(root, "pipe.fifo");
    if (spawnSync("mkfifo", [fifoPath]).status === 0) {
      assert.equal(runCli(["stat-identity", "--root", root, "--path", "pipe.fifo"]).exitCode, 1);
    }

    // (h) Malformed expectations exit 2
    for (const badArgs of [
      ["stat-identity", "--root", root, "--path", "target.txt", "--expect-dev", "-1"],
      ["stat-identity", "--root", root, "--path", "target.txt", "--expect-ino", "12abc"],
      ["stat-identity", "--root", root, "--path", "target.txt", "--expect-sha256", "NOTHEX"],
    ]) {
      const res = runCli(badArgs);
      assert.equal(res.exitCode, 2, `Expected exit 2 for ${badArgs.join(" ")}`);
    }
  });
});

test("W3-01: detectGitRemoteHost and inspectRepo handle GitLab/GitHub/other remotes, worktrees, raw forge config, and dxGuardrails", () => {
  withTempDir((base) => {
    // Missing .git -> null
    const noGit = join(base, "no-git");
    mkdirSync(noGit, { recursive: true });
    assert.equal(detectGitRemoteHost(noGit), null);

    // Normal .git/config: comments, pushurl, origin precedence, self-hosted gitlab, non-remote [url "..."]
    const ghRepo = join(base, "gh-repo");
    mkdirSync(join(ghRepo, ".git"), { recursive: true });
    writeFileSync(
      join(ghRepo, ".git/config"),
      [
        '[url "https://github.com/"]',
        '  insteadOf = gh:',
        '[remote "upstream"]',
        '  url = git@gitlab.com:org/repo.git # comment',
        '[remote "origin"]',
        '  url = https://gitlab.corp.example:8443/team/app.git ; semicolon',
        '  pushurl = git@github.com:Acrazie/mirage.git',
      ].join("\n") + "\n",
    );
    assert.equal(detectGitRemoteHost(ghRepo), "github");

    const glSelf = join(base, "gl-self");
    mkdirSync(join(glSelf, ".git"), { recursive: true });
    writeFileSync(
      join(glSelf, ".git/config"),
      '[remote "origin"]\n  url = ssh://git@gitlab.corp.example:2222/team/app.git\n',
    );
    assert.equal(detectGitRemoteHost(glSelf), "gitlab");

    const otherRepo = join(base, "other-repo");
    mkdirSync(join(otherRepo, ".git"), { recursive: true });
    writeFileSync(
      join(otherRepo, ".git/config"),
      '[remote "origin"]\n  url = https://codeberg.org/user/repo.git\n',
    );
    assert.equal(detectGitRemoteHost(otherRepo), "other");

    // Worktree .git + commondir: CRLF accepted, embedded \r/\0 rejected, symlink/hardlink rejected
    const commonGit = join(base, "main/.git");
    const wtGit = join(commonGit, "worktrees/w1");
    const wt = join(base, "wt");
    mkdirSync(wtGit, { recursive: true });
    mkdirSync(wt, { recursive: true });
    writeFileSync(join(commonGit, "config"), '[remote "origin"]\n  url = https://gitlab.com/org/proj.git\n');
    writeFileSync(join(wtGit, "commondir"), "../..\r\n");
    writeFileSync(join(wt, ".git"), `gitdir: ${wtGit}\r\n`);
    assert.equal(detectGitRemoteHost(wt), "gitlab");

    writeFileSync(join(wtGit, "commondir"), "../../bad\rdir\n");
    assert.equal(detectGitRemoteHost(wt), null);
    writeFileSync(join(wtGit, "commondir"), "../../bad\0dir\n");
    assert.equal(detectGitRemoteHost(wt), null);
    writeFileSync(join(wtGit, "commondir"), "../..\n");
    const hardGit = join(base, "hard.git");
    linkSync(join(wt, ".git"), hardGit);
    assert.equal(detectGitRemoteHost(wt), null);

    // inspectRepo: inferred gitlab + default MR template + dxGuardrails separation
    mkdirSync(join(glSelf, ".gitlab/merge_request_templates"), { recursive: true });
    mkdirSync(join(glSelf, ".husky"), { recursive: true });
    writeFileSync(join(glSelf, ".husky/pre-push"), "#!/bin/sh\n");
    writeFileSync(join(glSelf, "lefthook.yml"), "pre-commit: {}\n");
    writeFileSync(join(glSelf, ".gitignore"), ".mirage/state.json\n");
    const glInspect = runCli(["inspect", "--root", glSelf]);
    assert.equal(glInspect.exitCode, 0);
    assert.equal(glInspect.result.effectiveForgeProvider, "gitlab");
    assert.equal(glInspect.result.effectivePrTemplate, ".gitlab/merge_request_templates/Default.md");
    assert.equal((glInspect.result.files as Record<string, boolean>)[".gitlab/merge_request_templates"], true);
    const glGuardrails = glInspect.result.dxGuardrails as Record<string, boolean>;
    assert.equal(glGuardrails.commitMsg, false);
    assert.equal(glGuardrails.prePush, true);
    assert.equal(glGuardrails.preCommit, false);
    assert.equal(glGuardrails.hooksToolConfigPresent, true);
    assert.equal(glGuardrails.stateGitignored, true);

    // Explicit [dx].hooks_tool = "none" suppresses hooksToolConfigPresent; explicit pr_template wins
    mkdirSync(join(glSelf, ".mirage"), { recursive: true });
    writeFileSync(
      join(glSelf, ".mirage/config.toml"),
      'version = 1\n[forge]\nprovider = "gitlab"\npr_template = ".gitlab/custom-mr.md"\n[dx]\nhooks_tool = "none"\n',
    );
    const glExplicit = runCli(["inspect", "--root", glSelf]);
    assert.equal(glExplicit.result.effectivePrTemplate, ".gitlab/custom-mr.md");
    assert.equal((glExplicit.result.dxGuardrails as Record<string, boolean>).hooksToolConfigPresent, false);

    // Explicit provider = "none" overrides github remote
    mkdirSync(join(ghRepo, ".mirage"), { recursive: true });
    writeFileSync(join(ghRepo, ".mirage/config.toml"), 'version = 1\n[forge]\nprovider = "none"\n');
    const noneInspect = runCli(["inspect", "--root", ghRepo]);
    assert.equal(noneInspect.result.effectiveForgeProvider, "none");

    // Symlinked .gitlab/merge_request_templates and symlinked hk.pkl surfaced in confinementErrors
    const symGl = join(base, "sym-gl");
    mkdirSync(join(symGl, ".gitlab"), { recursive: true });
    mkdirSync(join(symGl, ".mirage"), { recursive: true });
    writeFileSync(join(symGl, ".mirage/config.toml"), 'version = 1\n[forge]\nprovider = "gitlab"\n');
    symlinkSync(base, join(symGl, ".gitlab/merge_request_templates"));
    symlinkSync(join(glSelf, "lefthook.yml"), join(symGl, "hk.pkl"));
    const symGlRes = runCli(["inspect", "--root", symGl]);
    const confErrs = symGlRes.result.confinementErrors as string[];
    assert.ok(confErrs.some((e) => /merge_request_templates|Symlink/i.test(e)));
    assert.ok(confErrs.some((e) => /hk\.pkl/i.test(e)));
  });
});
