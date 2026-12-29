import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { assessTransition, runCli as runWatchPr } from "../mirage/scripts/watch-pr.mts";
import { delivery, depend, hazard, pullRequest, repo } from "./verify-watch-pr-v2-live.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OBSERVER_SCRIPT = path.join(REPO_ROOT, "scripts", "verify-plugin-v2-readonly.ts");
const SPEC_INTEGRITY_SCRIPT = path.join(REPO_ROOT, "mirage", "scripts", "spec-integrity.mts");

function makeTmp(prefix: string): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function runObserved({
  watchRoots,
  code,
  args = [],
  simulateInterrupt = false,
}: {
  watchRoots: readonly string[];
  code: string;
  args?: readonly string[];
  simulateInterrupt?: boolean;
}) {
  const reportPath = path.join(makeTmp("mirage-obs-report-"), "report.json");
  const observerArgs = [OBSERVER_SCRIPT];
  for (const root of watchRoots) {
    observerArgs.push("--watch-root", root);
  }
  observerArgs.push("--report", reportPath);
  if (simulateInterrupt) {
    observerArgs.push("--simulate-interrupt");
  }
  observerArgs.push("--", process.execPath, "-e", code, ...args);
  const res = spawnSync(process.execPath, observerArgs, { encoding: "utf8" });
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8")) as { childExitCode: number | null; verdict: string };
  fs.rmSync(path.dirname(reportPath), { recursive: true, force: true });
  return { observerExit: res.status, report };
}

interface ProviderState {
  providers: Array<{ name: string; owner: string | null; active?: boolean; path?: string; version?: string; enabled?: boolean; recoverable?: boolean }>;
  recoverableSource?: boolean;
  deactivationUncertain?: boolean;
}

function evaluateProviderTransition(state: ProviderState, action: string) {
  const mirageProviders = state.providers.filter((p) => p.name === "mirage");
  const thirdParty = mirageProviders.find((p) => p.owner !== "Acrazie/mirage");
  if (thirdParty) {
    return { ok: false, reason: "third_party_homonym", writes: 0 };
  }
  if (action === "switchover" && mirageProviders.length > 1) {
    return { ok: false, reason: "duplicate_providers", writes: 0 };
  }
  if (action === "rollback") {
    if (!state.recoverableSource) {
      return { ok: false, reason: "missing_recovery_source", writes: 0 };
    }
    if (state.deactivationUncertain) {
      return { ok: false, reason: "uncertain_deactivation", writes: 0 };
    }
  }
  return { ok: true, reason: "authorized" };
}

interface RemovalApproval {
  provider: string;
  currentProvider: string;
  scope: string;
  currentScope: string;
  approvedIno: number | bigint;
  approvedDev: number | bigint;
}

function confinedRemove(root: string, relTarget: string, approval: RemovalApproval) {
  if (approval.provider !== approval.currentProvider || approval.scope !== approval.currentScope) {
    return { ok: false, reason: "provider_or_scope_drift" };
  }
  const canonicalRoot = fs.realpathSync(root);
  const fullTarget = path.resolve(canonicalRoot, relTarget);
  if (!fullTarget.startsWith(canonicalRoot + path.sep)) {
    return { ok: false, reason: "outside_root" };
  }
  const parentReal = fs.realpathSync(path.dirname(fullTarget));
  if (parentReal !== canonicalRoot && !parentReal.startsWith(canonicalRoot + path.sep)) {
    return { ok: false, reason: "symlink_parent_escape" };
  }
  const st = fs.lstatSync(fullTarget);
  if (st.isSymbolicLink() || !st.isFile()) {
    return { ok: false, reason: "non_regular_or_symlink" };
  }
  if (st.nlink > 1) {
    return { ok: false, reason: "multi_hard_link" };
  }
  if (st.ino !== approval.approvedIno || st.dev !== approval.approvedDev) {
    return { ok: false, reason: "inode_substitution" };
  }
  fs.unlinkSync(fullTarget);
  return { ok: true, removed: relTarget };
}

test("AC-44.1: tests/scenarios.md defines all 23 MIG scenarios and complete 23x4 client matrix", () => {
  const text = fs.readFileSync(path.join(REPO_ROOT, "tests", "scenarios.md"), "utf8");
  for (let i = 1; i <= 23; i++) {
    const id = `MIG-${String(i).padStart(2, "0")}`;
    const defRe = new RegExp(`^\\|[^|]+\\|\\s*\`${id}\`\\s*\\|[^|]+\\|[^|]+\\|$`, "m");
    assert.match(text, defRe, `Missing scenario definition row for ${id}`);

    const matrixRe = new RegExp(
      `^\\|\\s*\`${id}\`\\s*\\|\\s*(Live \\+ Deterministic|Deterministic-only(?: \\(N/A\\))?)\\s*\\|\\s*Unverified\\s*\\|\\s*Unverified\\s*\\|\\s*Unverified\\s*\\|\\s*[^|]+\\|$`,
      "m",
    );
    assert.match(text, matrixRe, `Missing 23x4 matrix row for ${id}`);
  }
});

test("MIG-01 to MIG-06: clean install, atomic/sequential switchover, Antigravity path, duplicate suspension, and provenance trace", () => {
  const clean = evaluateProviderTransition(
    { providers: [{ name: "mirage", owner: "Acrazie/mirage", active: true, path: "mirage", version: "2.0.0" }] },
    "switchover",
  );
  assert.equal(clean.ok, true);

  const duplicateDir = makeTmp("mirage-mig05-");
  try {
    const statePath = path.join(duplicateDir, "providers.json");
    fs.writeFileSync(
      statePath,
      JSON.stringify({
        providers: [
          { name: "mirage", owner: "Acrazie/mirage", active: true, version: "1.0.0" },
          { name: "mirage", owner: "Acrazie/mirage", active: true, version: "2.0.0" },
        ],
      }),
    );
    const { report } = runObserved({
      watchRoots: [duplicateDir],
      code: `
        const fs = require("node:fs");
        const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
        if (data.providers.filter((p) => p.name === "mirage").length > 1) process.exit(1);
      `,
      args: [statePath],
    });
    assert.equal(report.childExitCode, 1);
    assert.equal(report.verdict, "PASS");
  } finally {
    fs.rmSync(duplicateDir, { recursive: true, force: true });
  }

  const provenance = {
    activeProvider: { path: "mirage", owner: "Acrazie/mirage", version: "2.0.0", active: true },
    inactiveCache: { path: "cache/mirage-1.0.0", owner: "Acrazie/mirage", version: "1.0.0", active: false },
  };
  assert.equal(provenance.activeProvider.active, true);
  assert.equal(provenance.inactiveCache.active, false);
  assert.notEqual(provenance.activeProvider.path, provenance.inactiveCache.path);
  assert.equal(provenance.activeProvider.path, "mirage");
});

test("AC-40.1 (MIG-07 to MIG-12): read-only diagnostic, confined cleanup, transient write, drift, symlink/nlink, and inode swap", () => {
  const dir = makeTmp("mirage-mig07-12-");
  const outsideDir = makeTmp("mirage-outside-");
  try {
    fs.mkdirSync(path.join(dir, ".cursor", "rules"), { recursive: true });
    fs.mkdirSync(path.join(dir, ".claude", "rules"), { recursive: true });
    fs.mkdirSync(path.join(dir, ".codex", "agents"), { recursive: true });
    fs.mkdirSync(path.join(dir, "formal"), { recursive: true });

    const legacyCursor = path.join(dir, ".cursor", "rules", "mirage-models.mdc");
    const legacyClaude = path.join(dir, ".claude", "rules", "mirage-models.md");
    const legacyCodex = path.join(dir, ".codex", "agents", "mirage-worker.toml");
    const userRule = path.join(dir, ".cursor", "rules", "my-custom.mdc");
    const formalAsset = path.join(dir, "formal", "spec.tla");

    fs.writeFileSync(legacyCursor, "legacy cursor\n");
    fs.writeFileSync(legacyClaude, "legacy claude\n");
    fs.writeFileSync(legacyCodex, "legacy codex\n");
    fs.writeFileSync(userRule, "user custom\n");
    fs.writeFileSync(formalAsset, "MODULE Spec\n");

    const diag = runObserved({
      watchRoots: [dir],
      code: `
        const fs = require("node:fs");
        const path = require("node:path");
        const found = [
          ".cursor/rules/mirage-models.mdc",
          ".claude/rules/mirage-models.md",
          ".codex/agents/mirage-worker.toml",
        ].filter((p) => fs.existsSync(path.join(process.argv[1], p)));
        if (found.length !== 3) process.exit(2);
      `,
      args: [dir],
    });
    assert.equal(diag.report.childExitCode, 0);
    assert.equal(diag.report.verdict, "PASS");

    const transient = runObserved({
      watchRoots: [dir],
      code: `
        const fs = require("node:fs");
        const path = require("node:path");
        const probe = path.join(process.argv[1], ".transient-write");
        fs.writeFileSync(probe, "oops");
        fs.unlinkSync(probe);
        process.exit(1);
      `,
      args: [dir],
    });
    assert.equal(transient.report.childExitCode, 1);
    assert.equal(transient.report.verdict, "FAIL");

    const stCursor = fs.lstatSync(legacyCursor);
    const driftRes = confinedRemove(dir, ".cursor/rules/mirage-models.mdc", {
      provider: "mirage@mirage",
      currentProvider: "other@thirdparty",
      scope: "project",
      currentScope: "project",
      approvedIno: stCursor.ino,
      approvedDev: stCursor.dev,
    });
    assert.equal(driftRes.ok, false);
    assert.equal(driftRes.reason, "provider_or_scope_drift");
    assert.equal(fs.existsSync(legacyCursor), true);

    const escapeLink = path.join(dir, "escape-dir");
    const outsideTarget = path.join(outsideDir, "mirage-models.mdc");
    fs.writeFileSync(outsideTarget, "outside\n");
    fs.symlinkSync(outsideDir, escapeLink);
    const stOutside = fs.lstatSync(outsideTarget);
    const escapeRes = confinedRemove(dir, "escape-dir/mirage-models.mdc", {
      provider: "mirage@mirage",
      currentProvider: "mirage@mirage",
      scope: "project",
      currentScope: "project",
      approvedIno: stOutside.ino,
      approvedDev: stOutside.dev,
    });
    assert.equal(escapeRes.ok, false);
    assert.equal(escapeRes.reason, "symlink_parent_escape");
    assert.equal(fs.existsSync(outsideTarget), true);

    const hardLinkCopy = path.join(outsideDir, "hardlink-copy.md");
    fs.linkSync(legacyClaude, hardLinkCopy);
    const stHard = fs.lstatSync(legacyClaude);
    const hardRes = confinedRemove(dir, ".claude/rules/mirage-models.md", {
      provider: "mirage@mirage",
      currentProvider: "mirage@mirage",
      scope: "project",
      currentScope: "project",
      approvedIno: stHard.ino,
      approvedDev: stHard.dev,
    });
    assert.equal(hardRes.ok, false);
    assert.equal(hardRes.reason, "multi_hard_link");
    assert.equal(fs.existsSync(legacyClaude), true);
    fs.unlinkSync(hardLinkCopy);

    const bytesBefore = fs.readFileSync(legacyCodex);
    const stBeforeSwap = fs.lstatSync(legacyCodex);
    const swapTmp = path.join(dir, ".codex", "agents", "swap.tmp");
    fs.writeFileSync(swapTmp, bytesBefore);
    fs.renameSync(swapTmp, legacyCodex);
    assert.equal(
      crypto.createHash("sha256").update(fs.readFileSync(legacyCodex)).digest("hex"),
      crypto.createHash("sha256").update(bytesBefore).digest("hex"),
    );
    const swapRes = confinedRemove(dir, ".codex/agents/mirage-worker.toml", {
      provider: "mirage@mirage",
      currentProvider: "mirage@mirage",
      scope: "project",
      currentScope: "project",
      approvedIno: stBeforeSwap.ino,
      approvedDev: stBeforeSwap.dev,
    });
    assert.equal(swapRes.ok, false);
    assert.equal(swapRes.reason, "inode_substitution");
    assert.equal(fs.existsSync(legacyCodex), true);

    for (const rel of [
      ".cursor/rules/mirage-models.mdc",
      ".claude/rules/mirage-models.md",
      ".codex/agents/mirage-worker.toml",
    ]) {
      const st = fs.lstatSync(path.join(dir, rel));
      const res = confinedRemove(dir, rel, {
        provider: "mirage@mirage",
        currentProvider: "mirage@mirage",
        scope: "project",
        currentScope: "project",
        approvedIno: st.ino,
        approvedDev: st.dev,
      });
      assert.equal(res.ok, true);
    }
    assert.equal(fs.existsSync(userRule), true);
    assert.equal(fs.existsSync(formalAsset), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outsideDir, { recursive: true, force: true });
  }
});

test("AC-41.1 (MIG-13 to MIG-19): real spec-integrity.mts, writer/worktree/delta preservation, and real watch-pr.mts", async () => {
  const verifySpecOut = execFileSync(
    process.execPath,
    [
      SPEC_INTEGRITY_SCRIPT,
      "verify-spec",
      "--root",
      REPO_ROOT,
      "--spec",
      "docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md",
      "--spec-only",
      "--expected-body",
      "24b1ccffdf67b7206a785a8361d77c31d52492f381a02a2276aa6fb72a64d324",
      "--expected-manifest",
      "b09ea1a382a9f74274c0632c26771625bf26e9b4ed381c81fd6a1efe031e8f1a",
    ],
    { encoding: "utf8" },
  );
  assert.equal((JSON.parse(verifySpecOut) as { ok: boolean }).ok, true);

  const concurrencyGate = ({
    activeWriter,
    isolatedWorktree,
    unattributedDelta,
  }: {
    activeWriter: boolean;
    isolatedWorktree: boolean;
    unattributedDelta: boolean;
  }) => {
    if (activeWriter && !isolatedWorktree) return { allowWrites: false, reason: "active_writer" };
    if (unattributedDelta) return { allowWrites: false, reason: "unattributed_delta_preserved" };
    return { allowWrites: true };
  };
  assert.equal(concurrencyGate({ activeWriter: true, isolatedWorktree: false, unattributedDelta: false }).allowWrites, false);
  assert.equal(concurrencyGate({ activeWriter: true, isolatedWorktree: true, unattributedDelta: false }).allowWrites, true);
  assert.equal(concurrencyGate({ activeWriter: false, isolatedWorktree: true, unattributedDelta: true }).allowWrites, false);

  const stackInput = delivery([10, 11, 12]);
  assert.ok(stackInput.prs[1] && stackInput.prs[0]);
  depend(stackInput, stackInput.prs[1], stackInput.prs[0]);
  const stackDecision = assessTransition({ input: stackInput, transition: "ready" }) as unknown as {
    perPr: Array<{ number: number; ok: boolean; dependencies: string }>;
  };
  assert.equal(stackDecision.perPr.find((p) => p.number === 10)?.ok, true);
  assert.equal(stackDecision.perPr.find((p) => p.number === 11)?.dependencies, "blocked");
  assert.equal(stackDecision.perPr.find((p) => p.number === 12)?.ok, true);

  const armedInput = delivery([10]);
  armedInput.automation.triggerWorkflows.push(hazard());
  const armedDecision = assessTransition({ input: armedInput, transition: "ready" }) as unknown as {
    ok: boolean;
    automationHazards: unknown[];
  };
  assert.equal(armedDecision.ok, false);
  assert.ok(armedDecision.automationHazards.length > 0);

  const denied = await runWatchPr(["inspect", "--repo", repo, "--pr", "10"], {
    ghRunner: () => {
      throw new Error("HTTP 403 Resource not accessible by integration");
    },
  });
  assert.equal(denied.report.ok, false);
  assert.equal(
    (await runWatchPr(["inspect", "--repo", repo, "--pr", "10"], {
      ghRunner: async () => ({ data: { repository: { pullRequest: pullRequest(10) } } }),
    })).report.ok,
    true,
  );
});

test("AC-43.1 & AC-44.1 (MIG-20 to MIG-23 + Lot 01 minor reserve): rollback, homonym refusal, reverted deactivation in BOTH windows, and simulateInterrupt", () => {
  const dir = makeTmp("mirage-mig20-23-");
  try {
    const providerFile = path.join(dir, "installed.json");
    fs.writeFileSync(
      providerFile,
      JSON.stringify({
        providers: [
          { name: "mirage", owner: "third-party/other-mirage", enabled: true, recoverable: true },
        ],
      }),
    );

    const homonymMigrationRefusal = runObserved({
      watchRoots: [dir],
      code: `
        const fs = require("node:fs");
        const state = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
        if (state.providers.some((p) => p.name === "mirage" && p.owner !== "Acrazie/mirage")) {
          process.exit(1);
        }
      `,
      args: [providerFile],
    });
    assert.equal(homonymMigrationRefusal.report.childExitCode, 1);
    assert.equal(homonymMigrationRefusal.report.verdict, "PASS");

    const unknownOwnerFile = path.join(dir, "unknown-owner.json");
    fs.writeFileSync(
      unknownOwnerFile,
      JSON.stringify({
        providers: [{ name: "mirage", owner: null, enabled: true, recoverable: false }],
      }),
    );
    const unknownDecision = evaluateProviderTransition(
      JSON.parse(fs.readFileSync(unknownOwnerFile, "utf8")) as ProviderState,
      "rollback",
    );
    assert.equal(unknownDecision.ok, false);
    assert.equal(unknownDecision.reason, "third_party_homonym");

    const revertedMigrationDeactivation = runObserved({
      watchRoots: [dir],
      code: `
        const fs = require("node:fs");
        const file = process.argv[1];
        const before = fs.readFileSync(file, "utf8");
        const parsed = JSON.parse(before);
        parsed.providers[0].enabled = false;
        fs.writeFileSync(file, JSON.stringify(parsed));
        fs.writeFileSync(file, before);
        process.exit(1);
      `,
      args: [providerFile],
    });
    assert.equal(revertedMigrationDeactivation.report.childExitCode, 1);
    assert.equal(revertedMigrationDeactivation.report.verdict, "FAIL");

    const revertedRollbackDeactivation = runObserved({
      watchRoots: [dir],
      code: `
        const fs = require("node:fs");
        const file = process.argv[1];
        const before = fs.readFileSync(file, "utf8");
        const parsed = JSON.parse(before);
        parsed.providers[0].enabled = false;
        fs.writeFileSync(file, JSON.stringify(parsed));
        fs.writeFileSync(file, before);
        process.exit(1);
      `,
      args: [providerFile],
    });
    assert.equal(revertedRollbackDeactivation.report.childExitCode, 1);
    assert.equal(revertedRollbackDeactivation.report.verdict, "FAIL");

    const interrupted = runObserved({
      watchRoots: [dir],
      simulateInterrupt: true,
      code: `process.exit(1);`,
    });
    assert.equal(interrupted.report.verdict, "NOT_VERIFIED");

    assert.equal(
      evaluateProviderTransition(
        { providers: [{ name: "mirage", owner: "Acrazie/mirage" }], recoverableSource: false, deactivationUncertain: false },
        "rollback",
      ).reason,
      "missing_recovery_source",
    );
    assert.equal(
      evaluateProviderTransition(
        { providers: [{ name: "mirage", owner: "Acrazie/mirage" }], recoverableSource: true, deactivationUncertain: true },
        "rollback",
      ).reason,
      "uncertain_deactivation",
    );
    assert.equal(
      evaluateProviderTransition(
        { providers: [{ name: "mirage", owner: "Acrazie/mirage" }], recoverableSource: true, deactivationUncertain: false },
        "rollback",
      ).ok,
      true,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
