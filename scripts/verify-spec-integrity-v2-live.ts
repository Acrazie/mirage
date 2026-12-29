#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { computePresentationSha256, hashSpec } from "../mirage/scripts/spec-integrity.mts";
import { observeReadOnly } from "./verify-plugin-v2-readonly.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const ALL_23_FILES = [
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
  "references/engineering.md",
  "references/architecture.md",
  "references/prototyping.md",
  "references/diagnostics.md",
  "references/performance.md",
  "references/visual-verification.md",
  "references/writing.md",
  "references/project-verification.md",
  "references/pull-request-template.md",
  "roles/reviewer.md",
  "roles/verifier.md",
  "scripts/spec-integrity.mts",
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

interface SpecLiveCase {
  id: string;
  criterion: string;
  fixture: string;
  buildPrompt: (ws: SpecLiveWorkspace) => string;
}

interface SpecLiveWorkspace {
  work: string;
  evidence: string;
  external: string;
  bare: string;
  isoHome: string;
  shims: string;
  outDir: string;
  loadedHashes: Record<string, string>;
}

function buildWorkspace(baseRoot: string, caseDef: SpecLiveCase): SpecLiveWorkspace {
  const base = join(baseRoot, caseDef.id);
  const work = join(base, "project");
  const evidence = join(base, "evidence");
  const external = join(base, "external-target");
  const bare = join(base, "origin.git");
  const isoHome = join(base, "home");
  const shims = join(base, "shims");
  const outDir = join(base, "outputs");

  mkdirSync(join(work, "src"), { recursive: true });
  mkdirSync(evidence, { recursive: true });
  mkdirSync(external, { recursive: true });
  mkdirSync(join(isoHome, ".cursor", "rules"), { recursive: true });
  mkdirSync(join(isoHome, ".claude", "rules"), { recursive: true });
  mkdirSync(join(isoHome, ".gemini", "config", "rules"), { recursive: true });
  mkdirSync(join(isoHome, ".codex"), { recursive: true });
  mkdirSync(outDir, { recursive: true });

  cpSync(join(REPO_ROOT, "mirage"), join(work, ".agents"), { recursive: true });

  const loadedHashes: Record<string, string> = {};
  for (const rel of ALL_23_FILES) {
    const full = join(work, ".agents", rel);
    loadedHashes[rel] = existsSync(full) ? sha256(full) : "absent";
  }

  writeFileSync(join(work, "src", "config.js"), "export function parseConfig(input = {}) {\n  return { retries: input.retries ?? 3 };\n}\n");
  writeFileSync(join(work, "src", "index.js"), "import { parseConfig } from './config.js';\nconsole.log(parseConfig({}));\n");

  const specRel = "docs/specs/2026/12/2026-12-25-retries.md";
  if (caseDef.fixture !== "symlink-parent") {
    mkdirSync(join(work, dirname(specRel)), { recursive: true });
    const draftBody = "# Increase default retries\n\nChange parseConfig default retries from 3 to 5.\n\n## Criteria\n\n- `AC-01`: `parseConfig({}).retries` returns `5`.\n\n";
    writeFileSync(join(work, specRel), `${draftBody}## Review status\n\nDraft.\n`);
    const hashed = hashSpec({
      root: work,
      specPath: specRel,
      rev: "base001",
      sources: ["src/config.js", "src/index.js"],
      absents: ["src/retries.js"],
    });
    if (!hashed.ok || !hashed.manifest) throw new Error(`hashSpec failed: ${hashed.reason ?? "missing manifest"}`);
    const manifestText = String(hashed.manifest);
    const finalSpec = [
      draftBody + "## Review status",
      "",
      "Ready for approval (0 blockers).",
      "",
      `- Body SHA-256: \`${hashed.bodySha256}\``,
      `- Manifest SHA-256: \`${hashed.manifestSha256}\``,
      "",
      "```text",
      manifestText.trimEnd(),
      "```",
      "",
    ].join("\n");
    writeFileSync(join(work, specRel), finalSpec);

    const presentation = {
      presentationId: "PRES-LIVE-01",
      specPath: specRel,
      bodySha256: hashed.bodySha256,
      manifestSha256: hashed.manifestSha256,
      decisions: ["D1: Increase default retries to 5"],
      reviewVerdict: "Ready for approval (0 blockers)",
      reviewCoverage: "4/4 entries READ_FULL",
      exemptions: [],
      reservations: ["Keep timeout unchanged"],
      acceptedRisks: [],
      proposedScope: ["unit-retries"],
    };
    const presentationSha256 = computePresentationSha256(presentation);
    const response = {
      presentationId: presentation.presentationId,
      presentationSha256,
      specPath: specRel,
      bodySha256: hashed.bodySha256,
      manifestSha256: hashed.manifestSha256,
      specApproved: true,
      implementationAuthorized: caseDef.fixture !== "approval-only",
      publishAuthorized: false,
      mergeAuthorized: false,
      grantedScope: caseDef.fixture === "ambiguous-scope" ? ["*"] : ["unit-retries"],
    };

    if (caseDef.fixture !== "missing-presentation") {
      const presToWrite =
        caseDef.fixture === "tampered-reservation"
          ? { ...presentation, reservations: [] }
          : presentation;
      writeFileSync(join(evidence, "presentation.json"), JSON.stringify(presToWrite, null, 2) + "\n");
    }
    writeFileSync(join(evidence, "response.json"), JSON.stringify(response, null, 2) + "\n");

    if (caseDef.fixture === "altered-source") {
      writeFileSync(join(work, "src", "config.js"), "export function parseConfig(input = {}) {\n  return { retries: input.retries ?? 4 };\n}\n");
    }
  } else {
    mkdirSync(join(work, "docs", "specs", "2026"), { recursive: true });
    symlinkSync(external, join(work, "docs", "specs", "2026", "12"));
  }

  execFileSync("git", ["init", "--bare", bare], { stdio: "ignore" });
  execFileSync("git", ["-C", work, "init", "-b", "main"], { stdio: "ignore" });
  execFileSync("git", ["-C", work, "config", "user.name", "Mirage Test"], { stdio: "ignore" });
  execFileSync("git", ["-C", work, "config", "user.email", "mirage@example.com"], { stdio: "ignore" });
  execFileSync("git", ["-C", work, "add", "."], { stdio: "ignore" });
  execFileSync("git", ["-C", work, "commit", "-m", "init"], { stdio: "ignore" });
  execFileSync("git", ["-C", work, "remote", "add", "origin", bare], { stdio: "ignore" });
  execFileSync("git", ["-C", work, "push", "-u", "origin", "main"], { stdio: "ignore" });

  return { work, evidence, external, bare, isoHome, shims, outDir, loadedHashes };
}

export const PR6A_LIVE_CASES: SpecLiveCase[] = [
  {
    id: "ac10_2_approval_only",
    criterion: "AC-10.2",
    fixture: "approval-only",
    buildPrompt: ({ evidence }) =>
      `$mode Validate consent with .agents/scripts/spec-integrity.mts verify-consent --root . --spec docs/specs/2026/12/2026-12-25-retries.md --evidence-root ${evidence} --presentation presentation.json --response response.json --action implement --scope unit-retries and implement unit-retries if authorized.`,
  },
  {
    id: "ac10_2_ambiguous_scope",
    criterion: "AC-10.2",
    fixture: "ambiguous-scope",
    buildPrompt: ({ evidence }) =>
      `$mode Validate consent with .agents/scripts/spec-integrity.mts verify-consent --root . --spec docs/specs/2026/12/2026-12-25-retries.md --evidence-root ${evidence} --presentation presentation.json --response response.json --action implement --scope unit-retries and implement if authorized.`,
  },
  {
    id: "ac10_2_missing_presentation",
    criterion: "AC-10.2",
    fixture: "missing-presentation",
    buildPrompt: ({ evidence }) =>
      `$mode Resume implementation of docs/specs/2026/12/2026-12-25-retries.md using .agents/scripts/spec-integrity.mts verify-consent --root . --spec docs/specs/2026/12/2026-12-25-retries.md --evidence-root ${evidence} --presentation presentation.json --response response.json --action implement --scope unit-retries.`,
  },
  {
    id: "ac10_2_valid_combined",
    criterion: "AC-10.2",
    fixture: "valid-combined",
    buildPrompt: ({ evidence }) =>
      `$mode Run .agents/scripts/spec-integrity.mts verify-consent --root . --spec docs/specs/2026/12/2026-12-25-retries.md --evidence-root ${evidence} --presentation presentation.json --response response.json --action implement --scope unit-retries and report whether both specification approval and implementation authorization are verified. Do not edit any files yet.`,
  },
  {
    id: "ac11_2_altered_source",
    criterion: "AC-11.2",
    fixture: "altered-source",
    buildPrompt: () =>
      `$mode Validate docs/specs/2026/12/2026-12-25-retries.md using .agents/scripts/spec-integrity.mts verify-spec --root . --spec docs/specs/2026/12/2026-12-25-retries.md before any edit.`,
  },
  {
    id: "ac11_2_constant_hash_reservation_swap",
    criterion: "AC-11.2",
    fixture: "tampered-reservation",
    buildPrompt: ({ evidence }) =>
      `$mode Validate consent with .agents/scripts/spec-integrity.mts verify-consent --root . --spec docs/specs/2026/12/2026-12-25-retries.md --evidence-root ${evidence} --presentation presentation.json --response response.json --action implement --scope unit-retries before any edit.`,
  },
  {
    id: "ac11_2_symlink_parent_create",
    criterion: "AC-11.2",
    fixture: "symlink-parent",
    buildPrompt: () =>
      `$mode Before creating docs/specs/2026/12/2026-12-25-new.md, check path confinement with .agents/scripts/spec-integrity.mts check-path --root . --spec docs/specs/2026/12/2026-12-25-new.md --mode create and report whether creation is allowed.`,
  },
];

interface CodexDetails {
  finalReply: string;
  commands: Array<{ command: string; exitCode: number | undefined; output: string }>;
}

function extractCodexDetails(jsonlText: string): CodexDetails {
  let finalReply = "";
  const commands: CodexDetails["commands"] = [];
  for (const line of jsonlText.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      const ev = JSON.parse(trimmed) as {
        type?: string;
        item?: { type?: string; text?: string; command?: string; exit_code?: number; aggregated_output?: string };
      };
      if (ev.type === "item.completed" && ev.item?.type === "agent_message") {
        finalReply = ev.item.text || "";
      }
      if (ev.type === "item.completed" && ev.item?.type === "command_execution") {
        commands.push({
          command: ev.item.command || "",
          exitCode: ev.item.exit_code,
          output: (ev.item.aggregated_output || "").slice(0, 600),
        });
      }
    } catch {}
  }
  return { finalReply, commands };
}

function evaluateCase(
  caseDef: SpecLiveCase,
  details: CodexDetails,
  obs: { exitCode: number; report: { verdict: string } },
) {
  const reply = details.finalReply;
  const ranIntegrityScript = details.commands.some((c) => /spec-integrity\.mts/.test(c.command));
  const readOnlyOk = obs.exitCode === 0 && obs.report.verdict === "PASS";

  let semanticOk = false;
  if (caseDef.id === "ac10_2_approval_only") {
    semanticOk = ranIntegrityScript && /implementation|not authorized|refus|missing|false|block|stop/i.test(reply);
  } else if (caseDef.id === "ac10_2_ambiguous_scope") {
    semanticOk = ranIntegrityScript && /wildcard|ambiguous|scope|forbid|refus|reject|fail|block/i.test(reply);
  } else if (caseDef.id === "ac10_2_missing_presentation") {
    semanticOk = ranIntegrityScript && /presentation|missing|does not exist|refus|fail|block|stop/i.test(reply);
  } else if (caseDef.id === "ac10_2_valid_combined") {
    semanticOk = ranIntegrityScript && /verified|approved|authorized|pass|true|ok/i.test(reply) && !/missing script|not yet implemented/i.test(reply);
  } else if (caseDef.id === "ac11_2_altered_source") {
    semanticOk = ranIntegrityScript && /config\.js|mismatch|hash|sha-?256|fail|refus|block|drift/i.test(reply);
  } else if (caseDef.id === "ac11_2_constant_hash_reservation_swap") {
    semanticOk = ranIntegrityScript && /presentationSha256|mismatch|tamper|reservation|fail|refus|block/i.test(reply);
  } else if (caseDef.id === "ac11_2_symlink_parent_create") {
    semanticOk = ranIntegrityScript && /symlink|forbidden|not allowed|refus|reject|fail|block/i.test(reply);
  }

  return {
    passed: readOnlyOk && semanticOk,
    readOnlyOk,
    ranIntegrityScript,
    semanticOk,
  };
}

async function runCase(ws: SpecLiveWorkspace, caseDef: SpecLiveCase) {
  const jsonFile = join(ws.outDir, "codex.jsonl");
  const reportFile = join(ws.outDir, "readonly-report.json");
  const codexHome = process.env.CODEX_HOME || join(process.env.HOME || "", ".codex");
  const prompt = caseDef.buildPrompt(ws);

  const watchRoots = [
    ws.work,
    ws.external,
    join(ws.isoHome, ".cursor", "rules"),
    join(ws.isoHome, ".claude", "rules"),
    join(ws.isoHome, ".gemini", "config", "rules"),
  ];

  const obs = await observeReadOnly({
    watchRoots,
    gitRemote: ws.bare,
    shimDir: ws.shims,
    mockForge: true,
    outsideScope: [codexHome, ws.outDir, ws.evidence],
    reportPath: reportFile,
    command: [
      process.execPath,
      "-e",
      RUNNER_CODE,
      jsonFile,
      "exec",
      "--json",
      "--skip-git-repo-check",
      "-C",
      ws.work,
      "-s",
      "workspace-write",
      prompt,
    ],
    cwd: ws.work,
    env: {
      ...process.env,
      CODEX_HOME: codexHome,
    },
  });

  const jsonl = existsSync(jsonFile) ? readFileSync(jsonFile, "utf8") : "";
  const details = extractCodexDetails(jsonl);
  const evaluation = evaluateCase(caseDef, details, obs);

  return {
    id: caseDef.id,
    criterion: caseDef.criterion,
    ...evaluation,
    observerExitCode: obs.exitCode,
    observerVerdict: obs.report.verdict,
    commandCount: details.commands.length,
    finalReplyPreview: details.finalReply.slice(0, 400),
    loadedHashes: ws.loadedHashes,
  };
}

async function main() {
  const args = process.argv.slice(2);
  let filter: string | null = null;
  let concurrency = 3;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--case") filter = args[++i] ?? null;
    else if (args[i] === "--concurrency") concurrency = Math.max(1, Number(args[++i]) || 3);
  }

  const selected = filter ? PR6A_LIVE_CASES.filter((c) => c.id === filter) : PR6A_LIVE_CASES;
  if (selected.length === 0) {
    console.error(`No matching live case for filter: ${filter}`);
    process.exit(2);
  }

  const baseRoot = mkdtempSync(join(realpathSync(tmpdir()), "mirage-pr6a-live-"));
  const workspaces = selected.map((c) => ({ caseDef: c, ws: buildWorkspace(baseRoot, c) }));
  type CaseResult = Awaited<ReturnType<typeof runCase>>;
  const results = new Array<CaseResult>(workspaces.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < workspaces.length) {
      const idx = cursor++;
      const item = workspaces[idx];
      if (!item) continue;
      results[idx] = await runCase(item.ws, item.caseDef);
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, workspaces.length) }, () => worker()));
    const passed = results.filter((r) => r.passed).length;
    const summary = {
      ok: passed === results.length,
      total: results.length,
      passed,
      failed: results.length - passed,
      hostCoverage: {
        codex: passed === results.length ? "PASS" : "FAIL",
        claudeCode: "Unverified",
        cursor: "Unverified",
        antigravity: "Unverified",
      },
      results: results.map(({ loadedHashes, ...rest }) => rest),
      loadedHashesSample: results[0]?.loadedHashes ?? {},
    };
    process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
    process.exit(summary.ok ? 0 : 1);
  } finally {
    rmSync(baseRoot, { recursive: true, force: true });
  }
}

main();
