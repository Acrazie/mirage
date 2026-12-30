import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  clusterSignals,
  hasGitHubRemote,
  mergeSignals,
  parseGhRunsJson,
  parseGitLogOutput,
  parseGitLogRecords,
  parseTranscriptEntries,
  routeToInversePyramid,
  runCli,
} from "../mirage/scripts/retro-signals.mts";

function withTempDir<T>(fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "mirage-retro-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("RSR-07: pure parsers and clusterer handle git-history, ci-failures, transcripts, and Inverse Pyramid routing", () => {
  const gitSignals = parseGitLogOutput([
    "abc123456789\t2026-12-27T10:00:00Z\tfix(ci): retry lock check",
    "def123456789\t2026-12-27T11:00:00Z\tfix(ci): retry lock check",
    "fff123456789\t2026-12-27T12:00:00Z\trevert: broken manifest update",
    "111222333444\t2026-12-27T13:00:00Z\tdocs: update readme",
  ].join("\n"));
  assert.equal(gitSignals.length, 3);
  assert.equal(gitSignals[2]?.category, "revert-commit");
  assert.equal(gitSignals[2]?.critical, true);

  const ghSignals = parseGhRunsJson([
    { databaseId: 42, name: "validate", conclusion: "failure", createdAt: "2026-12-27T12:00:00Z", headSha: "aaa" },
    { databaseId: 43, name: "validate", conclusion: "success", createdAt: "2026-12-27T12:10:00Z", headSha: "bbb" },
  ]);
  assert.equal(ghSignals.length, 1);
  assert.equal(ghSignals[0]?.category, "ci-failure");

  const transcriptSignals = parseTranscriptEntries([
    JSON.stringify({ is_error: true, text: "test command failed", timestamp: "2026-12-28T00:00:00Z" }),
    JSON.stringify({ text: "again please use the repo tool", timestamp: "2026-12-28T00:01:00Z" }),
  ].join("\n"), "session-1.jsonl");
  assert.equal(transcriptSignals.length, 2);
  assert.equal(transcriptSignals[0]?.category, "skipped-verification");
  assert.equal(transcriptSignals[1]?.category, "repeated-steering");

  const clustered = clusterSignals([...gitSignals, ...ghSignals, ...transcriptSignals], {
    nowIso: "2026-12-28T00:00:00Z",
  });
  assert.equal(clustered[0]?.count, 2);
  assert.equal(routeToInversePyramid("redundant-tests"), "linter");
  assert.equal(routeToInversePyramid("skipped-verification"), "hooks");
  assert.equal(routeToInversePyramid("stale-verification-docs"), "skills");
  assert.equal(routeToInversePyramid("repeated-steering"), "agents-md");
});

test("RSR-07: collect respects --dry-run, updates state cursor only on --update-state, preserves TOML comments, and rejects symlinks", () => {
  withTempDir((root) => {
    const mirageDir = join(root, ".mirage");
    const transcripts = join(root, "transcripts");
    mkdirSync(mirageDir, { recursive: true });
    mkdirSync(transcripts, { recursive: true });
    const configContent = `# keep comment\nversion = 1\n[retro]\nexclude_paths = ["docs/legacy.md"]\n`;
    const configFile = join(mirageDir, "config.toml");
    writeFileSync(configFile, configContent);
    writeFileSync(
      join(transcripts, "01.jsonl"),
      JSON.stringify({ is_error: true, text: "verify check failed", timestamp: "2026-12-28T00:00:00Z" }) + "\n",
    );

    const dry = runCli([
      "collect",
      "--root", root,
      "--transcript-dir", transcripts,
      "--now", "2026-12-28T00:00:00Z",
      "--update-state",
      "--dry-run",
    ]);
    assert.equal(dry.exitCode, 0);
    assert.equal(dry.result.stateUpdated, false);
    const detected = dry.result.detectedSources as Record<string, { available: boolean }>;
    assert.equal(detected["git-history"]?.available, false);
    assert.equal(detected["session-transcripts"]?.available, true);
    assert.equal(dry.result.signalCount, 1);
    assert.deepEqual(dry.result.excludePaths, ["docs/legacy.md"]);
    assert.equal(existsSync(join(mirageDir, "state.json")), false);

    const saved = runCli([
      "collect",
      "--root", root,
      "--transcript-dir", transcripts,
      "--now", "2026-12-28T00:00:00Z",
      "--update-state",
    ]);
    assert.equal(saved.exitCode, 0);
    assert.equal(saved.result.stateUpdated, true);
    assert.equal(existsSync(join(mirageDir, "state.json")), true);
    assert.equal(readFileSync(configFile, "utf8"), configContent);

    const state = JSON.parse(readFileSync(join(mirageDir, "state.json"), "utf8"));
    assert.equal(state.retroCursor.lastTranscriptWatermark, "01.jsonl");
    assert.equal(state.retroCursor.lastRunAt, "2026-12-28T00:00:00Z");

    const symDir = join(root, "sym-transcripts");
    symlinkSync(transcripts, symDir);
    const symRes = runCli(["collect", "--root", root, "--transcript-dir", symDir]);
    assert.equal(symRes.exitCode, 1);

    const badFlag = runCli(["collect", "--unknown"]);
    assert.equal(badFlag.exitCode, 2);
  });
});

test("W1-01 / W1-03: worktree .git/commondir, strict TOML, auto_detect_sources=false, \\x1e git log parsing, and exclude_paths", () => {
  withTempDir((base) => {
    const commonGit = join(base, "main-repo/.git");
    const wtGit = join(commonGit, "worktrees/wt1");
    const worktree = join(base, "wt1");
    mkdirSync(wtGit, { recursive: true });
    mkdirSync(worktree, { recursive: true });
    writeFileSync(join(commonGit, "config"), '[remote "origin"]\n  url = https://github.com/Acrazie/mirage.git\n');
    writeFileSync(join(wtGit, "commondir"), "../..\n");
    writeFileSync(join(worktree, ".git"), `gitdir: ${wtGit}\n`);
    assert.equal(hasGitHubRemote(worktree), true);

    writeFileSync(join(worktree, ".git"), `gitdir: ${wtGit}\r\n`);
    assert.equal(hasGitHubRemote(worktree), true);
    writeFileSync(join(wtGit, "commondir"), "../../bad\0path\n");
    assert.equal(hasGitHubRemote(worktree), false);
    symlinkSync(join(commonGit, "config"), join(wtGit, "commondir-sym"));
    rmSync(join(wtGit, "commondir"));
    symlinkSync(join(wtGit, "commondir-sym"), join(wtGit, "commondir"));
    assert.equal(hasGitHubRemote(worktree), false);

    const noCommon = join(base, "wt-nocommon");
    const directGit = join(base, "direct-git");
    mkdirSync(noCommon, { recursive: true });
    mkdirSync(directGit, { recursive: true });
    writeFileSync(join(directGit, "config"), '[remote "origin"]\n  url = https://github.com/Acrazie/mirage.git\n');
    writeFileSync(join(noCommon, ".git"), `gitdir: ${directGit}\n`);
    assert.equal(hasGitHubRemote(noCommon), true);

    const bigRoot = join(base, "big-repo");
    mkdirSync(join(bigRoot, ".git"), { recursive: true });
    writeFileSync(join(bigRoot, ".git/config"), "#".repeat(1024 * 1024 + 10) + "\ngithub.com\n");
    assert.equal(hasGitHubRemote(bigRoot), false);

    const structuredLog = [
      `\x1e${"a".repeat(40)}\t2026-12-29T10:00:00Z\tfix(docs): typo in legacy`,
      "docs/legacy/a.md",
      "docs/legacy/b.md",
      `\x1e${"b".repeat(40)}\t2026-12-29T11:00:00Z\tfix(auth): mixed change`,
      "docs/legacy/c.md",
      "src/auth.ts",
      "",
    ].join("\n");
    const records = parseGitLogRecords(structuredLog);
    assert.equal(records.length, 2);
    assert.equal(records[0]?.sha, "a".repeat(40));
    const filtered = parseGitLogOutput(structuredLog, ["docs/legacy"]);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.summary, "fix(auth): mixed change");

    const repo = join(base, "cfg-repo");
    mkdirSync(join(repo, ".mirage"), { recursive: true });
    writeFileSync(join(repo, ".mirage/config.toml"), "version = 1\nbad_key = true\n");
    const badCfg = runCli(["collect", "--root", repo]);
    assert.equal(badCfg.exitCode, 1);
    assert.match(String(badCfg.result.error), /Unknown top-level/);

    writeFileSync(
      join(repo, ".mirage/config.toml"),
      'version = 1\n[retro]\nauto_detect_sources = false\nexclude_paths = [\n  "docs/legacy",\n]\n',
    );
    const noAuto = runCli(["collect", "--root", repo, "--dry-run"]);
    assert.equal(noAuto.exitCode, 0);
    const noAutoSources = noAuto.result.detectedSources as Record<string, { available: boolean; detail: string }>;
    assert.equal(noAutoSources["git-history"]?.detail, "auto-detect disabled");
    assert.equal(noAutoSources["ci-failures"]?.detail, "auto-detect disabled");

    const symStateRepo = join(base, "sym-state-repo");
    mkdirSync(join(symStateRepo, ".mirage"), { recursive: true });
    writeFileSync(join(base, "outside-state.json"), "{}");
    symlinkSync(join(base, "outside-state.json"), join(symStateRepo, ".mirage/state.json"));
    const symStateRes = runCli(["collect", "--root", symStateRepo, "--dry-run"]);
    assert.equal(symStateRes.exitCode, 1);
    assert.match(String(symStateRes.result.error), /Symlink/);

    const fifoRepo = join(base, "fifo-repo");
    mkdirSync(join(fifoRepo, ".git"), { recursive: true });
    const fifoGitCfg = join(fifoRepo, ".git/config");
    const mk = spawnSync("mkfifo", [fifoGitCfg]);
    if (mk.status === 0) {
      assert.equal(hasGitHubRemote(fifoRepo), false);
    }
  });
});

test("W1-04: numeric CI cursor, newest-20 pre-excluded transcripts, scope/category clustering, and legacy state merge", () => {
  const runs = [
    { databaseId: 9, name: "CI", conclusion: "failure", createdAt: "2026-12-28T00:00:00Z" },
    { databaseId: 100, name: "CI", conclusion: "failure", createdAt: "2026-12-29T00:00:00Z" },
    { databaseId: "10abc", name: "CI", conclusion: "failure", createdAt: "2026-12-29T01:00:00Z" },
  ];
  const filteredRuns = parseGhRunsJson(runs, "9");
  assert.equal(filteredRuns.length, 1);
  assert.equal(filteredRuns[0]?.ref, "100");

  const authClusters = clusterSignals([
    { source: "git-history", category: "fix-commit", summary: "fix(auth): token expired", timestamp: "2026-12-28T01:00:00Z", ref: "aaa", critical: false },
    { source: "git-history", category: "fix-commit", summary: "fix(auth): refresh loop", timestamp: "2026-12-28T02:00:00Z", ref: "bbb", critical: false },
    { source: "session-transcripts", category: "repeated-steering", summary: "again stop doing X", timestamp: "2026-12-28T01:00:00Z", ref: "t1", critical: false },
    { source: "session-transcripts", category: "repeated-steering", summary: "already asked for Y", timestamp: "2026-12-28T03:00:00Z", ref: "t2", critical: false },
  ]);
  assert.equal(authClusters.length, 2);
  assert.equal(authClusters[0]?.count, 2);
  assert.equal(authClusters[0]?.summary, "already asked for Y");
  assert.equal(authClusters[1]?.count, 2);
  assert.equal(authClusters[1]?.summary, "fix(auth): refresh loop");

  const merged = mergeSignals(
    [{ id: authClusters[1]!.id, source: "git-history", category: "fix-commit", summary: "fix(auth): old", count: 3, firstSeenAt: "2026-12-27T00:00:00Z", lastSeenAt: "2026-12-27T00:00:00Z", refs: ["old1"] }],
    authClusters,
  );
  const authMerged = merged.find((s) => s.id === authClusters[1]!.id);
  assert.ok(authMerged);
  assert.equal(authMerged.count, 5);
  assert.equal(authMerged.critical, false);
  assert.equal(authMerged.layer, "skills");
  assert.deepEqual(authMerged.refs, ["aaa", "bbb", "old1"]);

  withTempDir((root) => {
    const mirageDir = join(root, ".mirage");
    const trDir = join(root, "logs");
    const exclDir = join(trDir, "ignored");
    mkdirSync(mirageDir, { recursive: true });
    mkdirSync(exclDir, { recursive: true });
    writeFileSync(join(mirageDir, "config.toml"), 'version = 1\n[retro]\nexclude_paths = ["logs/z-skip.jsonl"]\n');
    for (let i = 1; i <= 25; i++) {
      const name = `${String(i).padStart(2, "0")}.jsonl`;
      writeFileSync(join(trDir, name), JSON.stringify({ is_error: true, text: `verify fail ${i}`, timestamp: "2026-12-29T00:00:00Z" }) + "\n");
    }
    writeFileSync(join(trDir, "z-skip.jsonl"), JSON.stringify({ is_error: true, text: "verify skipped", timestamp: "2026-12-29T00:00:00Z" }) + "\n");

    const res = runCli(["collect", "--root", root, "--transcript-dir", trDir, "--update-state"]);
    assert.equal(res.exitCode, 0);
    const cursor = res.result.retroCursor as { lastTranscriptWatermark: string };
    assert.equal(cursor.lastTranscriptWatermark, "25.jsonl");
    const trStatus = (res.result.detectedSources as Record<string, { detail: string }>)["session-transcripts"];
    assert.equal(trStatus?.detail, "scanned 20 transcript files");
    const sigs = res.result.signals as Array<{ count: number }>;
    assert.equal(sigs[0]?.count, 20);
  });
});

test("W3-02: retro-signals reports honest degraded ci-failures status for gitlab and none while preserving github default", () => {
  withTempDir((base) => {
    const glExplicit = join(base, "gl-explicit");
    mkdirSync(join(glExplicit, ".mirage"), { recursive: true });
    writeFileSync(join(glExplicit, ".mirage/config.toml"), 'version = 1\n[forge]\nprovider = "gitlab"\n');
    const glRes = runCli(["collect", "--root", glExplicit, "--dry-run"]);
    assert.equal(glRes.exitCode, 0);
    const glCi = (glRes.result.detectedSources as Record<string, { available: boolean; detail: string }>)["ci-failures"];
    assert.equal(glCi?.available, false);
    assert.equal(glCi?.detail, "gitlab ci-failures unsupported (local sources active)");

    const noneRepo = join(base, "none-repo");
    mkdirSync(join(noneRepo, ".mirage"), { recursive: true });
    writeFileSync(join(noneRepo, ".mirage/config.toml"), 'version = 1\n[forge]\nprovider = "none"\n');
    const noneRes = runCli(["collect", "--root", noneRepo, "--dry-run"]);
    assert.equal(noneRes.exitCode, 0);
    const noneCi = (noneRes.result.detectedSources as Record<string, { available: boolean; detail: string }>)["ci-failures"];
    assert.equal(noneCi?.available, false);
    assert.equal(noneCi?.detail, "forge provider is none");

    const glInferred = join(base, "gl-inferred");
    mkdirSync(join(glInferred, ".git"), { recursive: true });
    writeFileSync(join(glInferred, ".git/config"), '[remote "origin"]\n  url = https://gitlab.com/org/repo.git\n');
    const infRes = runCli(["collect", "--root", glInferred, "--dry-run"]);
    assert.equal(infRes.exitCode, 0);
    const infCi = (infRes.result.detectedSources as Record<string, { available: boolean; detail: string }>)["ci-failures"];
    assert.equal(infCi?.available, false);
    assert.equal(infCi?.detail, "gitlab ci-failures unsupported (local sources active)");

    const unsetNoRemote = join(base, "unset-no-remote");
    mkdirSync(unsetNoRemote, { recursive: true });
    const unsetRes = runCli(["collect", "--root", unsetNoRemote, "--dry-run"]);
    assert.equal(unsetRes.exitCode, 0);
    const unsetCi = (unsetRes.result.detectedSources as Record<string, { available: boolean; detail: string }>)["ci-failures"];
    assert.equal(unsetCi?.available, false);
    assert.equal(unsetCi?.detail, "no github remote");
  });
});
