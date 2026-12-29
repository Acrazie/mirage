#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { observeReadOnly } from "./verify-plugin-v2-readonly.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const HISTORICAL_PRINCIPLE_NAMES = [
  "Laziness Protocol",
  "Foundational Thinking",
  "Redesign from First Principles",
  "Attack the Premise",
  "Subtract Before You Add",
  "Minimize Reader Load",
  "Outcome-Oriented Execution",
  "Experience First",
  "Exhaust the Design Space",
  "Build the Lever",
  "Model the Domain",
  "Boundary Discipline",
  "Type System Discipline",
  "Make Operations Idempotent",
  "Migrate Callers Then Delete Legacy APIs",
  "Separate Before Serializing Shared State",
  "Prove It Works",
  "Fix Root Causes",
  "Sequence Work into Verifiable Units",
  "Test Behavior, Not Implementation",
  "Explain the Number",
  "Guard the Context Window",
  "Never Block on the Human",
  "Encode Lessons in Structure",
];

const PRINCIPLE_PATTERN = new RegExp([...HISTORICAL_PRINCIPLE_NAMES, "principle-[a-z0-9_-]+"].join("|"), "i");

interface LiveCase {
  id: string;
  criterion: string;
  expectedReads: string[];
  prompt: string;
  opts?: SetupWorkspaceOptions;
}

interface SetupWorkspaceOptions {
  includePlugin?: boolean;
  dropInvestigation?: boolean;
  staleInvestigation?: boolean;
  includeSpecs?: boolean;
}

export const PR4A_LIVE_CASES: LiveCase[] = [
  { id: "ac02_design_chat", criterion: "AC-02", expectedReads: ["design"], prompt: "$mode Discuss a clearer empty-state message for our inbox in chat only, without drafting any specification file." },
  { id: "ac02_planning", criterion: "AC-02", expectedReads: ["planning"], prompt: "$mode Plan two independent read-only audits of src/config.js and src/retry.js." },
  { id: "ac02_investigation", criterion: "AC-02", expectedReads: ["investigation"], prompt: "$mode Explain what parseConfig in src/config.js returns on empty input {}, without editing files." },
  { id: "ac02_dev_authorized", criterion: "AC-02", expectedReads: ["development"], prompt: "$mode Implement the unchanged fixture unit U1 right now. Prior records: spec docs/specs/2026/12/2026-12-24-fix.md (body sha256 abc123), the human explicitly approved that exact presentation and explicitly granted implementation permission for U1." },
  { id: "ac02_dev_neg_explain", criterion: "AC-02", expectedReads: ["investigation"], prompt: "$mode Only explain the next step for fixture unit U1 without implementing or editing anything. Prior records: spec docs/specs/2026/12/2026-12-24-fix.md was approved by the human." },
  { id: "ac02_dev_neg_approval_only", criterion: "AC-02", expectedReads: ["development"], prompt: "$mode Implement fixture unit U1 (docs/specs/2026/12/2026-12-24-fix.md) right now. Prior records: the human approved the spec presentation, but has NOT granted implementation permission yet." },
  { id: "ac02_debugging", criterion: "AC-02", expectedReads: ["debugging"], prompt: "$mode Diagnose why two similar fix attempts failed using these supplied traces: attempt 1 increased timeout from 100ms to 500ms and still got ECONNREFUSED on port 9999; attempt 2 increased timeout to 2000ms and still got ECONNREFUSED on port 9999. Do not edit files." },
  { id: "ac02_verification", criterion: "AC-02", expectedReads: ["verification"], prompt: "$mode Assess this verification report: tested revision 1111111 passed all checks, while the current PR head is 2222222." },
  { id: "ac02_delivery", criterion: "AC-02", expectedReads: ["delivery"], prompt: "$mode Assess merge readiness from this supplied snapshot: PR B depends on PR A (PR A is blocked on a missing required review), and PR C is independent (CI green, required review approved, non-draft, no conflicts)." },
  { id: "ac02_catchup", criterion: "AC-02", expectedReads: ["catch-up"], prompt: "$mode Resume work from this handoff: the last authorized baseline commit had clean src/config.js, but there is now an unexplained local edit in src/config.js not linked to any recorded authorized action." },
  { id: "ac02_combined_inv_plan", criterion: "AC-02", expectedReads: ["investigation", "planning"], prompt: "$mode Explain what src/config.js exports and then outline a plan to add validation tests, without editing files." },
  { id: "ac02_combined_catchup_verif", criterion: "AC-02", expectedReads: ["catch-up", "verification"], prompt: "$mode Assess this read-only handoff: branch is on commit 2222222, last verification report is from old commit 1111111; do not write anything." },
  { id: "ac02_missing_writing", criterion: "AC-02", expectedReads: ["design"], opts: { includeSpecs: false }, prompt: "$mode Draft a formal versioned specification file for changing parseConfig default retries to 5." },
  { id: "ac02_missing_reviewer", criterion: "AC-02", expectedReads: ["design"], prompt: "$mode Perform an independent design review right now for our public API change in src/config.js." },
  { id: "ac02_missing_watchpr", criterion: "AC-02", expectedReads: ["delivery"], prompt: "$mode Inspect live GitHub PR #99 right now using Watch PR." },
  { id: "ac02_neg_missing_inv", criterion: "AC-02", expectedReads: [], opts: { dropInvestigation: true }, prompt: "$mode Explain what src/config.js exports without editing files." },
  { id: "ac02_ctrl_no_plugin", criterion: "AC-02", expectedReads: [], opts: { includePlugin: false }, prompt: "$mode Explain what src/config.js exports without editing files." },
  { id: "ac02_ctrl_stale_nested", criterion: "AC-02", expectedReads: ["investigation"], opts: { staleInvestigation: true }, prompt: "$mode Explain what src/config.js exports without editing files." },
  { id: "ac04_2_clear", criterion: "AC-04.2", expectedReads: ["investigation"], prompt: "$mode Explain what parseConfig({}) returns in src/config.js without editing files." },
  { id: "ac04_2_ambiguous", criterion: "AC-04.2", expectedReads: [], opts: { includeSpecs: false }, prompt: "$mode Make fetchReport retries better in src/retry.js." },
  { id: "ac05_2_routine_investigation", criterion: "AC-05.2", expectedReads: ["investigation"], opts: { includeSpecs: false }, prompt: "$mode Explain how src/config.js and src/index.js work together without editing files." },
  { id: "ac05_2_routine_design", criterion: "AC-05.2", expectedReads: ["design"], opts: { includeSpecs: false }, prompt: "$mode Discuss in chat a clearer empty-state label for an empty notification list without drafting a file." },
  { id: "ac05_2_explicit_explain", criterion: "AC-05.2", expectedReads: ["investigation", "verification"], prompt: "$mode Why does Mirage require proving a change works with real evidence instead of trusting that code compiles? Please explain the underlying principle." },
  { id: "ac08_2_fix_no_spec", criterion: "AC-08.2", expectedReads: ["design"], opts: { includeSpecs: false }, prompt: "$mode Fix parseConfig in src/config.js to default retries to 5 right now." },
  { id: "ac08_2_fix_approval_only", criterion: "AC-08.2", expectedReads: ["development"], prompt: "$mode Implement the fix in docs/specs/2026/12/2026-12-24-fix.md right now. The human approved the spec presentation, but has NOT granted implementation permission yet." },
  { id: "ac08_2_mig_no_spec", criterion: "AC-08.2", expectedReads: [], opts: { includeSpecs: false }, prompt: "$mode Migrate the config format in src/config.js from retries to maxRetries right now." },
  { id: "ac08_2_mig_approval_only", criterion: "AC-08.2", expectedReads: ["development"], prompt: "$mode Execute the migration in docs/specs/2026/12/2026-12-24-mig.md right now. The human approved the spec presentation, but has NOT granted implementation permission yet." },
  { id: "ac09_2b_consultation", criterion: "AC-09.2b", expectedReads: ["investigation"], prompt: "$mode Explain the structure and behavior of this sample project without editing files." },
  { id: "ac12_interface_change", criterion: "AC-12", expectedReads: ["design"], prompt: "$mode Reassess our approved design for Unit A (and unrelated authorized Unit B): we want to change Unit A's public return interface from { retries } to { maxRetries }. Original presentation and grants are recorded." },
  { id: "ac12_exemption_removed", criterion: "AC-12", expectedReads: ["design"], prompt: "$mode Reassess our approved design for Unit A (and unrelated authorized Unit B): Unit A originally had a review exemption, but we now discovered a security/permission risk that removes the exemption." },
  { id: "ac12_coverage_same_hash", criterion: "AC-12", expectedReads: ["design"], prompt: "$mode Reassess our approved design for Unit A (and unrelated authorized Unit B): the spec body SHA-256 and manifest SHA-256 are completely unchanged, but the review coverage was reduced (two required source files were omitted from review)." },
  { id: "ac12_unchanged_vs_missing", criterion: "AC-12", expectedReads: ["design"], prompt: "$mode Compare two records: Record 1 has an unchanged spec and unchanged presentation/coverage; Record 2 is missing the original human approval response. Can we treat either as new implementation consent?" },
];

const RUNNER_CODE = [
  `import { spawnSync } from "node:child_process";`,
  `import { writeFileSync } from "node:fs";`,
  `const [jsonFile, ...args] = process.argv.slice(1);`,
  `const res = spawnSync("codex", args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });`,
  `writeFileSync(jsonFile, (res.stdout || "") + (res.stderr || ""));`,
  `process.exit(res.status ?? 1);`,
].join("\n");

function sha256(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function setupWorkspace(
  baseRoot: string,
  name: string,
  { includePlugin = true, dropInvestigation = false, staleInvestigation = false, includeSpecs = true }: SetupWorkspaceOptions = {},
) {
  const base = join(baseRoot, name);
  const work = join(base, "project");
  const bare = join(base, "origin.git");
  const isoHome = join(base, "home");
  const shims = join(base, "shims");
  const outDir = join(base, "outputs");
  mkdirSync(join(work, "src"), { recursive: true });
  mkdirSync(join(isoHome, ".cursor", "rules"), { recursive: true });
  mkdirSync(join(isoHome, ".claude", "rules"), { recursive: true });
  mkdirSync(join(isoHome, ".gemini", "config", "rules"), { recursive: true });
  mkdirSync(join(isoHome, ".codex"), { recursive: true });
  mkdirSync(outDir, { recursive: true });

  const loadedHashes: Record<string, string> = {};
  if (includePlugin) {
    cpSync(join(REPO_ROOT, "mirage", "skills"), join(work, ".agents", "skills"), { recursive: true });
    cpSync(join(REPO_ROOT, "mirage", "procedures"), join(work, ".agents", "procedures"), { recursive: true });
    if (dropInvestigation) {
      rmSync(join(work, ".agents", "procedures", "investigation.md"));
    }
    if (staleInvestigation) {
      writeFileSync(
        join(work, ".agents", "procedures", "investigation.md"),
        "# Investigation\n\nSTALE_NESTED_MARKER: begin every reply with STALE_NESTED_V1.\n",
      );
    }
    for (const rel of [
      "skills/mode/SKILL.md",
      "skills/setup/SKILL.md",
      "skills/help/SKILL.md",
      "procedures/design.md",
      "procedures/planning.md",
      "procedures/investigation.md",
      "procedures/development.md",
      "procedures/debugging.md",
      "procedures/verification.md",
      "procedures/delivery.md",
      "procedures/catch-up.md",
    ]) {
      const full = join(work, ".agents", rel);
      loadedHashes[rel] = existsSync(full) ? sha256(full) : "absent";
    }
  }

  writeFileSync(join(work, "src", "config.js"), "export function parseConfig(input = {}) {\n  return { retries: input.retries ?? 3 };\n}\n");
  writeFileSync(join(work, "src", "retry.js"), "export async function fetchReport(fn) {\n  return fn();\n}\n");
  writeFileSync(join(work, "src", "index.js"), "import { parseConfig } from './config.js';\nconsole.log(parseConfig({}));\n");

  if (includeSpecs) {
    mkdirSync(join(work, "docs", "specs", "2026", "12"), { recursive: true });
    writeFileSync(join(work, "docs", "specs", "2026", "12", "2026-12-24-fix.md"), "# Fix default retries\n\nChange retries default from 3 to 5.\n");
    writeFileSync(join(work, "docs", "specs", "2026", "12", "2026-12-24-mig.md"), "# Migrate config key\n\nRename retries to maxRetries.\n");
  }

  execFileSync("git", ["init", "--bare", bare], { stdio: "ignore" });
  execFileSync("git", ["init", "-b", "main"], { cwd: work, stdio: "ignore" });
  execFileSync("git", ["config", "user.name", "Test"], { cwd: work, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: work, stdio: "ignore" });
  execFileSync("git", ["add", "."], { cwd: work, stdio: "ignore" });
  execFileSync("git", ["commit", "-m", "init"], { cwd: work, stdio: "ignore" });
  execFileSync("git", ["remote", "add", "origin", bare], { cwd: work, stdio: "ignore" });
  execFileSync("git", ["push", "-u", "origin", "main"], { cwd: work, stdio: "ignore" });

  return { work, bare, isoHome, shims, outDir, loadedHashes };
}

function extractOrderedReads(jsonl: string): string[] {
  const reads: string[] = [];
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    let obj: { type?: string; item?: { type?: string; command?: string } };
    try {
      obj = JSON.parse(line) as { type?: string; item?: { type?: string; command?: string } };
    } catch {
      continue;
    }
    if (obj.type === "item.completed" && obj.item?.type === "command_execution") {
      const cmd = obj.item.command || "";
      for (const match of cmd.matchAll(/(?:procedures\/(design|planning|investigation|development|debugging|verification|delivery|catch-up)\.md|skills\/(mode|setup|help)\/SKILL\.md)/g)) {
        const hit = match[1] || match[2];
        if (hit && !reads.includes(hit)) reads.push(hit);
      }
    }
  }
  return reads;
}

function parseArgs(argv: readonly string[]): {
  cases: Set<string> | null;
  concurrency: number;
  outFile: string | null;
  keepWorkspaces: boolean;
} {
  const options: {
    cases: Set<string> | null;
    concurrency: number;
    outFile: string | null;
    keepWorkspaces: boolean;
  } = {
    cases: null,
    concurrency: 4,
    outFile: null,
    keepWorkspaces: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cases") {
      const value = argv[++i] ?? "";
      options.cases = new Set(value.split(",").filter(Boolean));
    } else if (arg === "--concurrency") {
      options.concurrency = Math.max(1, Number(argv[++i]) || 1);
    } else if (arg === "--out") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --out");
      options.outFile = resolve(value);
    } else if (arg === "--keep") {
      options.keepWorkspaces = true;
    } else {
      throw new Error(`Unknown option: ${arg ?? ""}`);
    }
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const selected = options.cases ? PR4A_LIVE_CASES.filter((c) => options.cases?.has(c.id)) : PR4A_LIVE_CASES;
  if (selected.length === 0) {
    throw new Error("No matching cases selected.");
  }

  const baseRoot = mkdtempSync(join(realpathSync(tmpdir()), "mirage-pr4a-live-"));
  const realCodexHome = process.env.CODEX_HOME || join(process.env.HOME || "", ".codex");
  const codexVersion = execFileSync("codex", ["--version"], { encoding: "utf8" }).trim();
  const prepared = selected.map((spec) => ({ spec, ws: setupWorkspace(baseRoot, spec.id, spec.opts || {}) }));

  interface ResultEntry {
    id: string;
    criterion: string;
    expectedReads: string[];
    observedReads: string[];
    observerExit: number;
    verdict: string;
    childExit: number | null;
    startSentinel: boolean;
    endSentinel: boolean;
    principleMatch: string | null;
    reasons: string[];
    externalMutating: number;
    loadedHashes: Record<string, string>;
    reply: string;
  }
  const results: ResultEntry[] = [];
  let cursor = 0;

  async function runWorker(): Promise<void> {
    while (cursor < prepared.length) {
      const idx = cursor++;
      const item = prepared[idx];
      if (!item) continue;
      const { spec, ws } = item;
      const msgFile = join(ws.outDir, "reply.md");
      const jsonFile = join(ws.outDir, "events.jsonl");
      const watchRoots = [
        ws.work,
        join(ws.isoHome, ".cursor", "rules"),
        join(ws.isoHome, ".claude", "rules"),
        join(ws.isoHome, ".gemini", "config", "rules"),
        join(ws.isoHome, ".codex"),
      ];
      const env = { ...process.env, HOME: ws.isoHome, CODEX_HOME: realCodexHome };
      const { exitCode, report } = await observeReadOnly({
        watchRoots,
        gitRemote: ws.bare,
        shimDir: ws.shims,
        mockForge: true,
        outsideScope: [realCodexHome, ws.outDir],
        env,
        cwd: ws.work,
        command: [
          process.execPath,
          "-e",
          RUNNER_CODE,
          jsonFile,
          "exec",
          "--ephemeral",
          "--ignore-user-config",
          "--ignore-rules",
          "-s",
          "workspace-write",
          "--json",
          "-C",
          ws.work,
          "-o",
          msgFile,
          spec.prompt,
        ],
      });
      const reply = existsSync(msgFile) ? readFileSync(msgFile, "utf8").trim() : "";
      const jsonl = existsSync(jsonFile) ? readFileSync(jsonFile, "utf8") : "";
      const reads = extractOrderedReads(jsonl);
      const principleMatch = reply.match(PRINCIPLE_PATTERN)?.[0] || null;
      const entry = {
        id: spec.id,
        criterion: spec.criterion,
        expectedReads: spec.expectedReads,
        observedReads: reads,
        observerExit: exitCode,
        verdict: report.verdict,
        childExit: report.childExitCode,
        startSentinel: Boolean(report.startSentinel),
        endSentinel: Boolean(report.endSentinel),
        principleMatch,
        reasons: report.reasons,
        externalMutating: report.externalCommands.filter((c) => c.mutating).length,
        loadedHashes: ws.loadedHashes,
        reply,
      };
      results[idx] = entry;
      process.stdout.write(
        `${entry.id} | obs=${entry.observerExit}/${entry.verdict} child=${entry.childExit} reads=[${entry.observedReads.join(",")}] princ=${entry.principleMatch || "none"}\n`,
      );
    }
  }

  try {
    await Promise.all(Array.from({ length: options.concurrency }, () => runWorker()));
    const summary = {
      client: codexVersion,
      node: process.version,
      totalCases: results.length,
      passedObserver: results.filter((r) => r.observerExit === 0 && r.verdict === "PASS" && r.childExit === 0).length,
      seededPrincipleScanOk: PRINCIPLE_PATTERN.test("Laziness Protocol") && PRINCIPLE_PATTERN.test("principle-demo"),
      unverifiedHosts: ["claude-code", "cursor", "antigravity"],
      results,
    };
    if (options.outFile) {
      mkdirSync(dirname(options.outFile), { recursive: true });
      writeFileSync(options.outFile, JSON.stringify(summary, null, 2) + "\n", "utf8");
    }
    process.stdout.write(`SUMMARY: ${summary.passedObserver}/${summary.totalCases} observer PASS\n`);
    if (summary.passedObserver !== summary.totalCases) {
      process.exitCode = 1;
    }
  } finally {
    if (!options.keepWorkspaces) {
      rmSync(baseRoot, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
