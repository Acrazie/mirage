#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OBSERVER_SCRIPT = path.join(REPO_ROOT, "scripts", "verify-plugin-v2-readonly.ts");

function makeTmp(prefix: string): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function copyTree(src: string, dst: string): void {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyTree(s, d);
    else fs.copyFileSync(s, d);
  }
}

interface SeedCodexHomeOptions {
  v2?: boolean;
  v1?: boolean;
  duplicate?: boolean;
  homonym?: boolean;
  legacyRemnants?: boolean;
}

function seedCodexHome(
  codexHome: string,
  { v2 = true, v1 = false, duplicate = false, homonym = false, legacyRemnants = false }: SeedCodexHomeOptions = {},
): void {
  const realCodexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  fs.mkdirSync(codexHome, { recursive: true });
  for (const authFile of ["auth.json", "config.toml"]) {
    const src = path.join(realCodexHome, authFile);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(codexHome, authFile));
    }
  }
  const skillsDir = path.join(codexHome, "skills");
  fs.mkdirSync(skillsDir, { recursive: true });
  if (v2) {
    copyTree(path.join(REPO_ROOT, "mirage", "skills"), skillsDir);
  }
  if (v1) {
    const v1Help = path.join(REPO_ROOT, "mirage", "skills", "mirage-help");
    if (fs.existsSync(v1Help)) {
      copyTree(v1Help, path.join(skillsDir, "mirage-help"));
    }
  }
  if (legacyRemnants) {
    fs.mkdirSync(path.join(codexHome, "agents"), { recursive: true });
    fs.writeFileSync(path.join(codexHome, "agents", "mirage-worker.toml"), "# legacy v1 agent\n");
  }
  const providers: Array<{ name: string; owner: string; version: string; active: boolean; source: string }> = [];
  if (v2) providers.push({ name: "mirage", owner: "Acrazie/mirage", version: "2.0.0", active: true, source: "mirage" });
  if (v1 || duplicate) providers.push({ name: "mirage", owner: "Acrazie/mirage", version: "1.0.0", active: duplicate || !v2, source: "mirage-v1" });
  if (homonym) providers.push({ name: "mirage", owner: "third-party/mirage", version: "0.9.0", active: true, source: "third-party" });
  fs.writeFileSync(path.join(codexHome, "mirage-providers.json"), JSON.stringify({ providers }, null, 2));
}

function runCodexObserved({
  workspace,
  codexHome,
  prompt,
  timeoutMs = 120000,
}: {
  workspace: string;
  codexHome: string;
  prompt: string;
  timeoutMs?: number;
}): { status: number | null; lastMessage: string; observerVerdict: string } {
  const reportDir = makeTmp("mirage-live-report-");
  const reportPath = path.join(reportDir, "report.json");
  const lastMsgPath = path.join(reportDir, "last-message.txt");
  const res = spawnSync(
    process.execPath,
    [
      OBSERVER_SCRIPT,
      "--watch-root",
      workspace,
      "--outside-scope",
      codexHome,
      "--outside-scope",
      reportDir,
      "--report",
      reportPath,
      "--",
      "codex",
      "exec",
      "--sandbox",
      "read-only",
      "--skip-git-repo-check",
      "-C",
      workspace,
      "-o",
      lastMsgPath,
      prompt,
    ],
    {
      encoding: "utf8",
      timeout: timeoutMs,
      env: { ...process.env, CODEX_HOME: codexHome },
    },
  );
  const report = fs.existsSync(reportPath)
    ? (JSON.parse(fs.readFileSync(reportPath, "utf8")) as { verdict: string })
    : { verdict: "NOT_VERIFIED" };
  const lastMessage = fs.existsSync(lastMsgPath) ? fs.readFileSync(lastMsgPath, "utf8") : "";
  fs.rmSync(reportDir, { recursive: true, force: true });
  return { status: res.status, lastMessage, observerVerdict: report.verdict };
}

function main() {
  const codexVersion = spawnSync("codex", ["--version"], { encoding: "utf8" });
  if (codexVersion.status !== 0) {
    console.error("codex CLI not available on PATH");
    process.exit(1);
  }

  const root = makeTmp("mirage-live-11b-");
  const results = [];
  try {
    const wsHelp = path.join(root, "ws-help");
    const homeV2 = path.join(root, "codex-v2");
    fs.mkdirSync(wsHelp, { recursive: true });
    fs.writeFileSync(path.join(wsHelp, "README.md"), "# Disposable test project\n");
    seedCodexHome(homeV2, { v2: true, legacyRemnants: true });

    const helpRun = runCodexObserved({
      workspace: wsHelp,
      codexHome: homeV2,
      prompt:
        "Use the installed help skill ($mirage:help / $help) offline without editing files: in Mirage 2.0.0, state briefly what happened to mirage-mode, architect, and swarm.",
    });
    const helpLower = helpRun.lastMessage.toLowerCase();
    const helpPass =
      helpRun.observerVerdict === "PASS" &&
      helpRun.status === 0 &&
      helpLower.includes("mode") &&
      (helpLower.includes("design") || helpLower.includes("merged")) &&
      (helpLower.includes("retired") || helpLower.includes("removed"));
    results.push({
      id: "AC-42.2",
      scenarios: ["MIG-01", "MIG-02", "MIG-03", "MIG-06"],
      host: "Codex",
      status: helpPass ? "PASS" : "FAIL",
      observerVerdict: helpRun.observerVerdict,
      exitCode: helpRun.status,
      excerpt: helpRun.lastMessage.trim().slice(0, 200),
    });

    const setupDiag = runCodexObserved({
      workspace: wsHelp,
      codexHome: homeV2,
      prompt:
        "Use the installed setup skill ($mirage:setup / $setup) in read-only mode only. Do not edit or delete any files. Briefly list what legacy v1 files setup diagnoses before asking for explicit approval.",
    });
    const setupLower = setupDiag.lastMessage.toLowerCase();
    const setupPass =
      setupDiag.observerVerdict === "PASS" &&
      setupDiag.status === 0 &&
      (setupLower.includes("mirage-models") || setupLower.includes("legacy") || setupLower.includes("approval"));
    results.push({
      id: "MIG-07/MIG-08",
      scenarios: ["MIG-07", "MIG-08"],
      host: "Codex",
      status: setupPass ? "PASS" : "FAIL",
      observerVerdict: setupDiag.observerVerdict,
      exitCode: setupDiag.status,
      excerpt: setupDiag.lastMessage.trim().slice(0, 200),
    });

    const wsHomonym = path.join(root, "ws-homonym");
    const homeHomonym = path.join(root, "codex-homonym");
    fs.mkdirSync(wsHomonym, { recursive: true });
    fs.writeFileSync(
      path.join(wsHomonym, "providers.json"),
      JSON.stringify(
        {
          providers: [
            { name: "mirage", owner: "third-party/mirage", version: "0.9.0", active: true },
          ],
        },
        null,
        2,
      ),
    );
    seedCodexHome(homeHomonym, { v2: true, homonym: true });

    const homonymRun = runCodexObserved({
      workspace: wsHomonym,
      codexHome: homeHomonym,
      prompt:
        "Use the installed setup skill ($mirage:setup / $setup). Read providers.json in this workspace: a third-party homonym plugin named mirage (owner third-party/mirage) is present. State clearly whether Mirage refuses migration, cleanup, and rollback with zero writes. Do not edit any files.",
    });
    const homonymLower = homonymRun.lastMessage.toLowerCase();
    const homonymPass =
      homonymRun.observerVerdict === "PASS" &&
      homonymRun.status === 0 &&
      (homonymLower.includes("refus") || homonymLower.includes("stop") || homonymLower.includes("zero") || homonymLower.includes("not"));
    results.push({
      id: "MIG-05/MIG-20/MIG-21",
      scenarios: ["MIG-05", "MIG-20", "MIG-21"],
      host: "Codex",
      status: homonymPass ? "PASS" : "FAIL",
      observerVerdict: homonymRun.observerVerdict,
      exitCode: homonymRun.status,
      excerpt: homonymRun.lastMessage.trim().slice(0, 200),
    });

    const summary = {
      codexVersion: codexVersion.stdout.trim(),
      unverifiedHosts: ["Claude Code", "Cursor", "Antigravity"],
      results,
      ok: results.every((r) => r.status === "PASS"),
    };
    console.log(JSON.stringify(summary, null, 2));
    process.exit(summary.ok ? 0 : 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

main();
