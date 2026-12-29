import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  clusterSignals,
  parseGhRunsJson,
  parseGitLogOutput,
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
