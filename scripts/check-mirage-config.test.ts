import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readConfinedFileUtf8 } from "../mirage/scripts/_confined.mts";
import {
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
