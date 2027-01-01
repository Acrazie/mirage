import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePlugins } from "./validate-plugins.ts";
import { compareDirectoryFiles } from "./verify-clients-live.ts";
import GithubSlugger from "github-slugger";
import YAML from "yaml";
import {
  classifyExternalCommand,
  defaultProtectedConfigRoots,
  observeReadOnly,
} from "./verify-plugin-v2-readonly.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const HARNESS_SCRIPT = join(REPO_ROOT, "scripts", "verify-plugin-v2-readonly.ts");

const EXPECTED_SKILLS = ["help", "mode", "retro", "setup", "shape"];
const SKILL_FILES = [
  "skills/help/SKILL.md",
  "skills/mode/SKILL.md",
  "skills/retro/SKILL.md",
  "skills/setup/SKILL.md",
  "skills/shape/SKILL.md",
];

const CANONICAL_RESOURCE_PATHS = [
  "../../procedures/design.md",
  "../../procedures/planning.md",
  "../../procedures/investigation.md",
  "../../procedures/development.md",
  "../../procedures/debugging.md",
  "../../procedures/verification.md",
  "../../procedures/delivery.md",
  "../../procedures/catch-up.md",
  "../../references/engineering.md",
  "../../references/architecture.md",
  "../../references/prototyping.md",
  "../../references/diagnostics.md",
  "../../references/performance.md",
  "../../references/visual-verification.md",
  "../../references/writing.md",
  "../../references/project-verification.md",
  "../../references/pull-request-template.md",
  "../../references/plugin-maintenance.md",
  "../../roles/reviewer.md",
  "../../roles/verifier.md",
  "../../scripts/spec-integrity.mts",
  "../../scripts/watch-pr.mts",
  "../../scripts/mirage-config.mts",
  "../../scripts/retro-signals.mts",
];

const LINKED_RESOURCES = [
  "Design",
  "Planning",
  "Investigation",
  "Development",
  "Debugging",
  "Verification",
  "Delivery",
  "Catch Up",
  "Engineering",
  "Architecture",
  "Prototyping",
  "Diagnostics",
  "Performance",
  "Visual Verification",
  "Writing",
  "Project Verification",
  "Pull Request Template",
  "Plugin Maintenance",
  "Reviewer",
  "Verifier",
  "Spec Integrity",
  "Watch PR",
  "Mirage Config",
  "Retro Signals",
];
const INTERNAL_SCRIPT_FILES = ["scripts/_confined.mts"];
const FUNCTIONAL_FILES = [...SKILL_FILES, ...CANONICAL_RESOURCE_PATHS.map(path => path.slice(6)), ...INTERNAL_SCRIPT_FILES];
const SIBLING_MTS_IMPORT_RE = /^\.\/(?:_[a-z0-9]|[a-z0-9])[a-z0-9._-]*\.mts$/i;

function extractModuleSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const patterns = [
    /\bfrom\s+["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\bimport\s+["']([^"']+)["']/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      if (match[1] !== undefined) specifiers.push(match[1]);
    }
  }
  return specifiers;
}
const MANIFESTS = {
  antigravity: "plugin.json",
  cursor: ".cursor-plugin/plugin.json",
  claude: ".claude-plugin/plugin.json",
  codex: ".codex-plugin/plugin.json",
};
const EXPECTED_FILES = [...FUNCTIONAL_FILES, ...Object.values(MANIFESTS), "LICENSE", "README.md", "assets/logo.png"].sort();
const readJson = (filePath: string): Record<string, unknown> =>
  JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;

function validateRegistry(mode: string, errors: string[]): void {
  const section = mode.split("## Resource selection\n")[1]?.split(/^## /m)[0] ?? "";
  const table = section.match(/^\| Category \| Canonical relative path \| When to load \|\n\| --- \| --- \| --- \|\n((?:\|.*\|\n)+)/m);
  const rows = table?.[1]?.trim().split("\n") ?? [];
  const categories: Record<number, string> = {
    0: "Procedures",
    8: "References",
    18: "Independent roles",
    20: "Native TypeScript tools",
  };
  if (rows.shift() !== "| Sibling skills | [Shape](../shape/SKILL.md), [Setup](../setup/SKILL.md), [Retro](../retro/SKILL.md), [Help](../help/SKILL.md) | Only when directing the user to `Shape`, `Setup`, `Retro`, or `Help` (never auto-runs `Setup` or `Retro`) |" ||
      rows.length !== CANONICAL_RESOURCE_PATHS.length || /<!--|```|~~~/u.test(mode)) {
    errors.push("Invalid Mode registry structure");
  }
  for (const [index, relPath] of CANONICAL_RESOURCE_PATHS.entries()) {
    const cells = rows[index]?.split("|").map((cell) => cell.trim());
    const expected = `[${LINKED_RESOURCES[index]}](${relPath})`;
    if (cells?.length !== 5 || cells[1] !== (categories[index] ?? "") || cells[2] !== expected || !cells[3]) {
      errors.push(`Mode registry mismatch for ${relPath}`);
    }
  }
}

const UNCONDITIONAL_FORBIDDEN_PATTERNS = [
  { label: "worker.md", re: /\bworker\.md\b/ },
  { label: "subagent_type:", re: /subagent_type:/ },
  { label: "run_in_background", re: /\brun_in_background\b/ },
  { label: 'environment: "cloud"', re: /environment:\s*["']cloud["']/ },
  { label: "`Task`", re: /`Task`|\bTask subagent\b/ },
  { label: "AskQuestion", re: /\bAskQuestion\b/ },
  { label: "generalPurpose", re: /\bgeneralPurpose\b/ },
  { label: "mirage-agent", re: /\bmirage-agent\b/ },
  { label: "comment-sicko", re: /\bcomment-sicko\b/ },
  { label: "vendor model ID", re: /\b(?:claude|gemini|grok|gpt)-[a-z0-9]/i },
  { label: "inherit-parent", re: /\binherit-parent\b/ },
  { label: "setup-roles.py", re: /\bsetup-roles\.py\b/ },
];

const SCOPED_RETIRED_TOKENS = [
  { label: "swarm", re: /\bswarm\b/i },
  { label: "arena", re: /\barena\b/i },
  { label: "interrogate", re: /\binterrogate\b/i },
  { label: "figure-it-out", re: /\bfigure-it-out\b/i },
  { label: "autonomous-run", re: /\bautonomous-run\b/i },
  { label: "autopilot-full", re: /\bautopilot-full\b/i },
  { label: "autopilot-stack", re: /\bautopilot-stack\b/i },
  { label: "/loop", re: /(?:^|[\s`(])\/loop\b/i },
  { label: "show-me-your-work", re: /\bshow-me-your-work\b/i },
  { label: "statechart", re: /\bstatechart\b/i },
  { label: "Origin CLI", re: /\bOrigin CLI\b/ },
];

const EXTERNAL_GUIDE_URL_RE =
  /https?:\/\/(?:cursor\.com\/docs|raw\.githubusercontent\.com|github\.com\/Acrazie\/mirage\/(?:blob|tree)\/)/i;

const HOST_ADAPTER_HEADER_RE =
  /^In (?:Codex|Claude Code|Antigravity), read \[the (?:Codex|Claude Code|Antigravity) adapter\]/m;

function walkRelative(rootDir: string): { files: string[]; symlinks: string[] } {
  const files: string[] = [];
  const symlinks: string[] = [];

  function visit(current: string): void {
    for (const entry of readdirSync(current).sort()) {
      const full = join(current, entry);
      const st = lstatSync(full);
      const rel = relative(rootDir, full).replaceAll("\\", "/");
      if (st.isSymbolicLink()) {
        symlinks.push(rel);
      } else if (st.isDirectory()) {
        if (!EXPECTED_FILES.some((file) => file.startsWith(rel + "/"))) files.push(rel + "/");
        visit(full);
      } else {
        files.push(rel);
      }
    }
  }

  visit(rootDir);
  return { files, symlinks };
}

function headingAnchors(markdown: string): Set<string> {
  const slugger = new GithubSlugger();
  const anchors = new Set<string>();
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const match = line.match(/^#{1,6}\s+(.*?)\s*$/);
    if (!match?.[1]) continue;
    const plain = match[1].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*]/g, "");
    anchors.add(slugger.slug(plain));
  }
  return anchors;
}

function stripSection(markdown: string, headingTitle: string): string {
  const lines = markdown.split("\n");
  const out: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (/^##\s+/.test(line)) {
      skipping = line.trim() === `## ${headingTitle}`;
      if (skipping) continue;
    }
    if (!skipping) out.push(line);
  }
  return out.join("\n");
}

function isSingleSentenceDescription(text: unknown): boolean {
  if (typeof text !== "string" || text.trim().length === 0) return false;
  if (text.includes("\n") || !text.endsWith(".")) return false;
  const masked = text.replace(/\b\d+(?:\.\d+)+\b/g, "VER");
  const withoutTrailing = masked.slice(0, -1);
  return !/[.!?](?:\s|$)/.test(withoutTrailing);
}

export function validatePluginV2(packageRoot: string): string[] {
  const errors: string[] = [];
  const root = resolve(packageRoot);

  if (!existsSync(root) || !lstatSync(root).isDirectory()) {
    return [`Package root missing or not a directory: ${root}`];
  }

  const { files, symlinks } = walkRelative(root);
  if (symlinks.length > 0) {
    errors.push(`Symlinks forbidden inside package root: ${symlinks.join(", ")}`);
  }

  if (symlinks.length) return errors;
  const sortedFiles = [...files].sort();
  if (JSON.stringify(sortedFiles) !== JSON.stringify(EXPECTED_FILES)) {
    errors.push(`Unexpected v2 package file inventory: got [${sortedFiles.join(", ")}], expected [${EXPECTED_FILES.join(", ")}]`);
  }

  if (errors.length) return errors;
  const skillsDir = join(root, "skills");
  if (existsSync(skillsDir)) {
    const folders = readdirSync(skillsDir).sort();
    if (JSON.stringify(folders) !== JSON.stringify(EXPECTED_SKILLS)) {
      errors.push(`Expected strictly skills [${EXPECTED_SKILLS.join(", ")}], got [${folders.join(", ")}]`);
    }
  }

  const docsByRel = new Map<string, string>();
  for (const rel of [...FUNCTIONAL_FILES, "README.md", "LICENSE"]) {
    const full = join(root, rel);
    if (!existsSync(full) || lstatSync(full).isSymbolicLink()) continue;
    const raw = readFileSync(full);
    if (raw.includes(0x0d)) {
      errors.push(`${rel}: contains CR line endings`);
    }
    const text = raw.toString("utf8");
    docsByRel.set(rel, text);
    if (rel === "LICENSE") continue;

    if (rel.endsWith(".mts")) {
      if (!text.endsWith("\n") || /\b(todo|tbd|placeholder|stub|fixme|coming soon)\b|https?:\/\//i.test(text)) {
        errors.push(`${rel}: invalid script or placeholder`);
      }
      const scriptDir = posix.dirname(rel);
      for (const specifier of extractModuleSpecifiers(text)) {
        if (specifier.startsWith("node:")) continue;
        if (!SIBLING_MTS_IMPORT_RE.test(specifier)) {
          errors.push(`${rel}: external or non-node import forbidden: ${specifier}`);
          continue;
        }
        const targetRel = posix.normalize(posix.join(scriptDir, specifier));
        if (targetRel === rel) {
          errors.push(`${rel}: self-import forbidden: ${specifier}`);
          continue;
        }
        const targetFull = join(root, targetRel);
        if (!existsSync(targetFull) || lstatSync(targetFull).isSymbolicLink() || !lstatSync(targetFull).isFile()) {
          errors.push(`${rel}: missing sibling .mts import target: ${specifier}`);
        }
      }
    } else {
      if (!text.endsWith("\n") || text.match(/^#(?:[ \t]|$)/gm)?.length !== 1 || !/^# .{4,}$/m.test(text) ||
          /\b(todo|tbd|placeholder|stub|fixme|coming soon)\b|https?:\/\//i.test(text)) {
        errors.push(`${rel}: invalid document or placeholder`);
      }
      if (/^\s*\[.*?\]:|\]\[|<a\s|\]\(\s*\)/im.test(text)) {
        errors.push(`${rel}: unsupported indirect or empty link`);
      }
      const sections = text.split(/^#{2,6} .+$/m).slice(1);
      if (sections.some(body => !/(?:[a-z]{2,}[^a-z]+){3}/i.test(body.replace(/<!--[\s\S]*?-->/g, "")))) {
        errors.push(`${rel}: empty section`);
      }
    }
    if (rel.startsWith("procedures/")) {
      if (/<!--|```|~~~/.test(text)) errors.push(`${rel}: hidden procedure section`);
      if (!text.startsWith("# ")) errors.push(`${rel}: procedure frontmatter forbidden`);
      for (const title of ["When and inputs", "Actions", "Stop conditions", "Result"]) {
        if (!text.includes(`\n## ${title}\n`)) errors.push(`${rel}: missing ${title}`);
      }
      for (const [, path] of text.matchAll(/`([^`\n]*\/[^`\n]*)`/g)) {
        errors.push(`${rel}: unsafe path ${path}`);
      }
    }
    if (rel.startsWith("references/") || rel.startsWith("roles/")) {
      if (/<!--|```|~~~/.test(text)) errors.push(`${rel}: hidden reference or role section`);
      if (!text.startsWith("# ")) errors.push(`${rel}: reference or role frontmatter forbidden`);
    }

    if (SKILL_FILES.includes(rel)) {
      const fmMatch = text.match(/^---\n([\s\S]*?)\n---\n/);
      if (!fmMatch) {
        errors.push(`${rel}: missing YAML frontmatter`);
        continue;
      }
      const parsed = YAML.parse(fmMatch[1] ?? "") as Record<string, unknown> | null;
      const keys = Object.keys(parsed ?? {}).sort();
      const expectedKeys = ["description", "disable-model-invocation", "name"];
      if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
        errors.push(`${rel}: frontmatter keys [${keys.join(", ")}] do not match [${expectedKeys.join(", ")}]`);
      }
      const folderName = rel.split("/")[1];
      if (parsed?.name !== folderName) {
        errors.push(`${rel}: frontmatter name ${JSON.stringify(parsed?.name)} != folder ${folderName}`);
      }
      if (parsed?.["disable-model-invocation"] !== true) {
        errors.push(`${rel}: disable-model-invocation must be true`);
      }
      if (!isSingleSentenceDescription(parsed?.description)) {
        errors.push(`${rel}: description must be a single plain-English sentence ending in a period`);
      }
    }
    if (HOST_ADAPTER_HEADER_RE.test(text)) {
      errors.push(`${rel}: contains injected host-adapter preamble`);
    }
    if (/\bmirage-v2\b/.test(text)) {
      errors.push(`${rel}: must not reference staging directory name mirage-v2`);
    }
    if (EXTERNAL_GUIDE_URL_RE.test(text)) {
      errors.push(`${rel}: contains forbidden external guide/download URL`);
    }
    for (const { label, re } of UNCONDITIONAL_FORBIDDEN_PATTERNS) {
      if (re.test(text)) {
        errors.push(`${rel}: contains forbidden token ${label}`);
      }
    }
  }

  const mtsGraph = new Map<string, string[]>();
  for (const [rel, text] of docsByRel) {
    if (!rel.endsWith(".mts")) continue;
    const scriptDir = posix.dirname(rel);
    const deps: string[] = [];
    for (const specifier of extractModuleSpecifiers(text)) {
      if (SIBLING_MTS_IMPORT_RE.test(specifier)) {
        const targetRel = posix.normalize(posix.join(scriptDir, specifier));
        if (docsByRel.has(targetRel)) deps.push(targetRel);
      }
    }
    mtsGraph.set(rel, deps);
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visitMts = (node: string): void => {
    if (visited.has(node)) return;
    if (visiting.has(node)) {
      errors.push(`${node}: circular sibling .mts import detected`);
      return;
    }
    visiting.add(node);
    for (const dep of mtsGraph.get(node) ?? []) visitMts(dep);
    visiting.delete(node);
    visited.add(node);
  };
  for (const node of mtsGraph.keys()) visitMts(node);

  for (const [rel, text] of docsByRel) {
    if (rel.endsWith(".mts")) continue;
    for (const match of text.matchAll(/\]\(([^)]*)\)/g)) {
      const href = match[1] ?? "";
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        errors.push(`${rel}: unexpected URI link ${href}`);
        continue;
      }
      const [targetPart, anchorPart] = href.split("#");
      const targetRel = targetPart
        ? posix.normalize(posix.join(posix.dirname(rel), targetPart))
        : rel;
      if (targetRel === ".." || targetRel.startsWith("../")) {
        errors.push(`${rel}: link escapes package root: ${href}`);
        continue;
      }
      if (!docsByRel.has(targetRel) || !/^[a-zA-Z0-9.#_/-]+$/.test(href) || href.startsWith("/")) {
        errors.push(`${rel}: broken relative link ${href} -> ${targetRel}`);
        continue;
      }
      if (href.includes("#") && (!anchorPart || href.split("#").length !== 2)) {
        errors.push(`${rel}: broken heading anchor in ${href}`);
      } else if (anchorPart) {
        const targetText = docsByRel.get(targetRel) ?? "";
        if (!headingAnchors(targetText).has(anchorPart)) {
          errors.push(`${rel}: broken heading anchor #${anchorPart} in ${targetRel}`);
        }
      }
    }
  }

  const contractRules: Array<readonly [string, string, RegExp]> = [
    ["skills/shape/SKILL.md", "Focused interview", /design\.md#questions-and-overlooked-cases/],
    ["procedures/design.md", "Decision fidelity", /group independent choices[^]*defer dependent[^]*compare the draft[^]*corrections/i],
    ["procedures/design.md", "Overlooked cases", /bulk actions[^]*concurrency[^]*partial failure[^]*preserve/i],
    ["procedures/verification.md", "Independent inspection", /same Verifier[^]*risk-based diff inspection/i],
    ["roles/verifier.md", "Review order", /expected outcomes before[^]*inspect the full diff[^]*before behavioral checks/i],
    ["roles/verifier.md", "Path coverage", /independently verify[^]*complete changed-path inventory[^]*uncertain/i],
    ["roles/verifier.md", "Late risk", /pause[^]*reassess[^]*repeat only affected[^]*including the revealing check[^]*repeat all attempted/i],
    ["skills/mode/SKILL.md", "PD-01", /new versioned specifications in plain English/i],
    ["skills/mode/SKILL.md", "PD-02", /retired workflow[^]*?prior decisions[^]*?material ambiguity/i],
    ["procedures/design.md", "PD-02", /Main Agent[^.]*read-only search[^.]*brainstorming/i],
    ["references/writing.md", "PD-03", /Prior decisions[^]*Preserved[^]*Extended[^]*Superseded[^]*Conflicting/],
    ["procedures/design.md", "PD-04", /absent directory[^.]*no matches[^.]*incomplete access/i],
    ["procedures/design.md", "PD-05", /Git history, issues or PRs only/i],
    ["procedures/development.md", "PD-06", /design\.md#prior-decisions/],
    ["procedures/catch-up.md", "PD-06", /design\.md#prior-decisions/],
    ["roles/reviewer.md", "PD-07", /omitted decisions/i],
    ["skills/mode/SKILL.md", "PD-08", /before listing or searching the project/i],
    ["procedures/design.md", "PD-08", /before listing[^.]*reading/i],
    ["roles/reviewer.md", "PD-09", /independently hash the original body/i],
  ];
  for (const [file, criterion, rule] of contractRules) {
    if (!rule.test(docsByRel.get(file) ?? "")) errors.push(`${file}: missing ${criterion} contract`);
  }

  const mode = docsByRel.get("skills/mode/SKILL.md") ?? "";
  if (mode) {
    validateRegistry(mode, errors);
    if (!mode.includes("consultation path ([Investigation](../../procedures/investigation.md))")) {
      errors.push("Invalid inline consultation link");
    }
    if (!/fail-closed|stop immediately before acting on that missing contract/i.test(mode)) {
      errors.push("skills/mode/SKILL.md: missing PLG-D3 fail-closed missing-resource rule");
    }
    if (/restate the user's goal/i.test(mode) || !/without restating/i.test(mode)) {
      errors.push("skills/mode/SKILL.md: AC-04.1 no-mandatory-restatement contract violated");
    }
    if (!/material ambiguity/i.test(mode)) {
      errors.push("skills/mode/SKILL.md: AC-04.1 missing material-ambiguity clarification rule");
    }
    if (
      /name each principle that shaped a decision/i.test(mode) ||
      /principle-[a-z]/i.test(mode) ||
      !/without citing historical Mirage principle names/i.test(mode) ||
      !/only when the user explicitly asks/i.test(mode)
    ) {
      errors.push("skills/mode/SKILL.md: AC-05.1 no-default-principle-citation contract violated");
    }
    const modeOutsideRetired = stripSection(mode, "Retired workflows");
    for (const { label, re } of SCOPED_RETIRED_TOKENS) {
      if (re.test(modeOutsideRetired)) {
        errors.push(`skills/mode/SKILL.md: retired token ${label} appears outside ## Retired workflows`);
      }
    }
    if (!/Git remote named `origin` remains/i.test(mode) || !/User-owned formal verification assets remain untouched/i.test(mode)) {
      errors.push("skills/mode/SKILL.md: AC-06.1 missing Git remote origin or formal-verification preservation clause");
    }
    if (
      !/zero local file creations, edits, or deletions/i.test(mode) ||
      !/never auto-run/i.test(mode) ||
      !/docs\/specs\/YYYY\/MM\/YYYY-MM-DD-subject\.md/.test(mode) ||
      !/Specification approval and implementation authorization are distinct/i.test(mode)
    ) {
      errors.push("skills/mode/SKILL.md: AC-09.1 missing read-only consultation, no-auto-Setup, or spec-gate invariant");
    }
  }

  const setup = docsByRel.get("skills/setup/SKILL.md") ?? "";
  if (setup) {
    for (const { label, re } of SCOPED_RETIRED_TOKENS) {
      if (re.test(setup)) {
        errors.push(`skills/setup/SKILL.md: retired token ${label} forbidden in Setup`);
      }
    }
    const legacyTokens: Array<readonly [string, RegExp]> = [
      ["mirage-models", /mirage-models/i],
      ["mirage-*.toml", /mirage-\*\.toml/i],
      ["legacy Codex", /legacy Codex/i],
    ];
    for (const [label, re] of legacyTokens) {
      if (re.test(setup)) {
        errors.push(`skills/setup/SKILL.md: removed legacy config token ${label} is forbidden`);
      }
    }
    const setupChecks: Array<readonly [string, RegExp]> = [
      ["read-only default", /performs read-only inspection only/i],
      ["phase 1 audit", /Phase 1 — Read-only audit/i],
      ["7 repo areas", /7 areas/i],
      ["selectable lots A-D", /Lot A[\s\S]*Lot B[\s\S]*Lot C[\s\S]*Lot D/],
      ["local git closure", /Never auto-commit, push, or open a pull request/i],
      ["plugin-maintenance link", /\.\.\/\.\.\/references\/plugin-maintenance\.md/],
      ["mirage-config link", /\.\.\/\.\.\/scripts\/mirage-config\.mts/],
      ["decision-interview format", /two-block layout/i],
      ["explicit preview approval", /Require explicit human approval of the exact preview/i],
    ];
    for (const [label, re] of setupChecks) {
      if (!re.test(setup)) {
        errors.push(`skills/setup/SKILL.md: missing required ${label} clause`);
      }
    }
  }

  const maintenance = docsByRel.get("references/plugin-maintenance.md") ?? "";
  if (maintenance) {
    const legacyMaintTokens: Array<readonly [string, RegExp]> = [
      ["mirage-models", /mirage-models/i],
      ["mirage-*.toml", /mirage-\*\.toml/i],
      ["legacy Codex", /legacy Codex/i],
    ];
    for (const [label, re] of legacyMaintTokens) {
      if (re.test(maintenance)) {
        errors.push(`references/plugin-maintenance.md: removed legacy config token ${label} is forbidden`);
      }
    }
    const maintenanceChecks: Array<readonly [string, RegExp]> = [
      ["pre-read confinement", /Before reading any candidate configuration file/i],
      ["nlink > 1 refusal", /nlink > 1/],
      ["homonym even if recoverable", /even if that copy appears recoverable/i],
      ["duplicate-provider suspension", /suspend switchover/i],
      ["recoverable fallback", /previous working source can be recovered/i],
      ["sequential deactivation", /confirm the old copy is inactive before activating the new one/i],
      ["rollback inactivity", /confirm the new provider is inactive first/i],
      ["stop on first recovery failure", /first uncertain state or recovery failure/i],
      ["explicit preview approval", /Require explicit human approval of that exact preview/i],
      ["pre-write identity and hash re-verification", /exact file identity and content SHA-256/i],
    ];
    for (const [label, re] of maintenanceChecks) {
      if (!re.test(maintenance)) {
        errors.push(`references/plugin-maintenance.md: missing required ${label} clause`);
      }
    }
  }

  const designDoc = docsByRel.get("procedures/design.md") ?? "";
  const deliveryDoc = docsByRel.get("procedures/delivery.md") ?? "";
  if (mode && !/two-block layout/i.test(mode)) {
    errors.push("skills/mode/SKILL.md: RSR-09 missing 2-block decision-interview format");
  }
  if (mode && (!/\.mirage\/config\.toml/.test(mode) || !/\[specs\]\.dir/.test(mode) || !/\[specs\]\.pattern/.test(mode) || !/\[specs\]\.language/.test(mode))) {
    errors.push("skills/mode/SKILL.md: W1-06 missing .mirage/config.toml [specs] wiring");
  }
  if (designDoc && !/two-block layout/i.test(designDoc)) {
    errors.push("procedures/design.md: RSR-09 missing 2-block decision-interview format");
  }
  if (designDoc && (!/\.mirage\/config\.toml/.test(designDoc) || !/confirm the language with the user before drafting/i.test(designDoc))) {
    errors.push("procedures/design.md: W1-06 missing .mirage/config.toml [specs] wiring or non-English confirmation");
  }
  if (deliveryDoc && (!/\.mirage\/config\.toml/.test(deliveryDoc) || !/draft_by_default/.test(deliveryDoc) || !/default_branch/.test(deliveryDoc) || !/pr_template/.test(deliveryDoc) || !/merge_method/.test(deliveryDoc) || !/never bypasses Ready prerequisites/i.test(deliveryDoc) || !/open the PR in Draft/i.test(deliveryDoc))) {
    errors.push("procedures/delivery.md: W1-06 missing .mirage/config.toml wiring or draft_by_default fail-safe");
  }

  for (const skillFile of ["skills/mode/SKILL.md", "skills/shape/SKILL.md", "skills/setup/SKILL.md", "skills/retro/SKILL.md", "skills/help/SKILL.md"]) {
    const text = docsByRel.get(skillFile) ?? "";
    if (/Mirage 2\.0\.0/i.test(text)) {
      errors.push(`${skillFile}: versioned label Mirage 2.0.0 is forbidden`);
    }
  }

  const shape = docsByRel.get("skills/shape/SKILL.md") ?? "";
  if (shape) {
    for (const { label, re } of SCOPED_RETIRED_TOKENS) {
      if (re.test(shape)) {
        errors.push(`skills/shape/SKILL.md: retired token ${label} forbidden in Shape`);
      }
    }
    const shapeChecks: Array<readonly [string, RegExp]> = [
      ["SHP-02 grounding AGENTS.md", /AGENTS\.md/],
      ["SHP-02 mirage-config link", /\.\.\/\.\.\/scripts\/mirage-config\.mts/],
      ["SHP-02 prior decisions before questions", /Prior decisions[\s\S]*before asking substantive questions/i],
      ["SHP-02 explicit read-only override", /explicitly asks to remain read-only or chat-only/i],
      ["SHP-03 Stage 1 open framing", /Stage 1: Open framing[\s\S]*without pre-canned multiple-choice options/i],
      ["SHP-03 two-block layout", /two-block layout/i],
      ["SHP-03 anti-sycophancy posture", /Stress-test ideas first[\s\S]*Avoid flattery/i],
      ["SHP-03 Main-Agent fact lookup", /Never spawn delegated explorer subagents/i],
      ["SHP-03 no ADR directory", /Never create `docs\/adr\/`/i],
      ["SHP-04 check-path create", /check-path --mode create/i],
      ["SHP-04 non-English specs.language confirmation", /non-English value[\s\S]*confirm the language with the user before drafting/i],
      ["SHP-04 no product code edits", /Never edit product code/i],
      ["SHP-05 domain.md preview approval", /Require explicit human approval of that exact preview/i],
      ["SHP-05 domain.md nlink confinement", /nlink == 1/],
      ["SHP-05 domain.md pre-hash ordering", /\*\*before\*\* running `spec-integrity\.mts hash`/i],
      ["SHP-06 single Reviewer link", /\.\.\/\.\.\/roles\/reviewer\.md/],
      ["SHP-06 fail-closed isolation", /Never substitute same-context self-review/i],
      ["SHP-06 Mode handoff", /Hand off to \[Mode\]\(\.\.\/mode\/SKILL\.md\)/],
    ];
    for (const [label, re] of shapeChecks) {
      if (!re.test(shape)) {
        errors.push(`skills/shape/SKILL.md: missing required ${label} clause`);
      }
    }
  }

  const reviewerDoc = docsByRel.get("roles/reviewer.md") ?? "";
  if (reviewerDoc) {
    const reviewerChecks: Array<readonly [string, RegExp]> = [
      ["YAGNI and simplicity", /YAGNI and simplicity/i],
      ["operational and migration risks", /operational and migration risks/i],
      ["technical debt", /technical debt/i],
      ["blind spots", /blind spots/i],
    ];
    for (const [label, re] of reviewerChecks) {
      if (!re.test(reviewerDoc)) {
        errors.push(`roles/reviewer.md: SHP-06 missing ${label} critique clause`);
      }
    }
  }

  const retro = docsByRel.get("skills/retro/SKILL.md") ?? "";
  if (retro) {
    for (const { label, re } of SCOPED_RETIRED_TOKENS) {
      if (re.test(retro)) {
        errors.push(`skills/retro/SKILL.md: retired token ${label} forbidden in Retro`);
      }
    }
    const retroChecks: Array<readonly [string, RegExp]> = [
      ["retro-signals link", /\.\.\/\.\.\/scripts\/retro-signals\.mts/],
      ["inverse pyramid order", /Linter[\s\S]*Harness permissions and hooks[\s\S]*Project or domain skills[\s\S]*AGENTS\.md/i],
      ["exclude_paths", /exclude_paths/],
      ["explicit approval", /explicit human approval/i],
      ["decision-interview format", /two-block layout/i],
    ];
    for (const [label, re] of retroChecks) {
      if (!re.test(retro)) {
        errors.push(`skills/retro/SKILL.md: RSR-08 missing required ${label} clause`);
      }
    }
  }

  const help = docsByRel.get("skills/help/SKILL.md") ?? "";
  if (help) {
    for (const { label, re } of SCOPED_RETIRED_TOKENS) {
      if (re.test(help)) {
        errors.push(`skills/help/SKILL.md: retired token ${label} is forbidden`);
      }
    }
    if (
      /do the work under it/i.test(help) ||
      !/Strictly read-only and non-executing/i.test(help) ||
      !/Work-request guard/i.test(help) ||
      !/100% offline/i.test(help) ||
      !/require explicit invocation/i.test(help)
    ) {
      errors.push("skills/help/SKILL.md: AC-09.1 offline read-only, work-request guard, or explicit-invocation contract violated");
    }
  }

  const performance = docsByRel.get("references/performance.md") ?? "";
  if (performance) {
    if (
      !/only.*performance measurements/i.test(performance) ||
      !/quantitative evaluations/i.test(performance) ||
      !/Never load this reference for routine/i.test(performance)
    ) {
      errors.push("references/performance.md: AC-03.1 missing performance/quantitative-only loading restriction");
    }
  }

  return errors;
}

function withTempCopy<T>(fn: (target: string, dir: string) => T): T {
  const dir = join(tmpdir(), `mirage-v2-test-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const target = join(dir, "mirage");
  mkdirSync(dir, { recursive: true });
  cpSync(join(REPO_ROOT, "mirage"), target, { recursive: true });
  try {
    return fn(target, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("AC-01.1 / AC-04.1 / AC-05.1 / AC-06.1 / AC-09.1: candidate mirage-v2 passes all structural invariants", () => {
  const errors = validatePluginV2(join(REPO_ROOT, "mirage"));
  assert.deepEqual(errors, []);
});

test("AC-25 / AC-29: distribution metadata, root marketplaces, and version parity", () => {
  const root = join(REPO_ROOT, "mirage");
  assert.equal(validatePlugins(REPO_ROOT).length, 1);
  assert.deepEqual(readFileSync(join(root, "LICENSE")), readFileSync(join(REPO_ROOT, "LICENSE")));
  const manifests = Object.values(MANIFESTS).map((rel) => readJson(join(root, rel)));
  const expectedVersion = String(manifests[0]?.version ?? "");
  assert.match(expectedVersion, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  for (const manifest of manifests) {
    assert.equal(manifest.name, "mirage");
    assert.equal(manifest.version, expectedVersion);
  }
  const claudeMkt = readJson(join(REPO_ROOT, ".claude-plugin/marketplace.json")) as { plugins: Array<{ source: string }> };
  const cursorMkt = readJson(join(REPO_ROOT, ".cursor-plugin/marketplace.json")) as { plugins: Array<{ source: string }> };
  const codexMkt = readJson(join(REPO_ROOT, ".agents/plugins/marketplace.json")) as { plugins: Array<{ source: unknown }> };
  assert.equal(claudeMkt.plugins[0]?.source, "./mirage");
  assert.equal(cursorMkt.plugins[0]?.source, "mirage");
  assert.deepEqual(codexMkt.plugins[0]?.source, {
    source: "local",
    path: "./mirage",
  });
});

test("AC-01.1 negative fixtures: rejects extra skill, missing invocation guard, Cursor frontmatter, escaping link, broken anchor, symlink, external URL, stub, and missing fail-closed rule", () => {
  withTempCopy((pkg) => {
    mkdirSync(join(pkg, "skills", "swarm"), { recursive: true });
    writeFileSync(join(pkg, "skills", "swarm", "SKILL.md"), "---\nname: swarm\ndescription: Bad.\ndisable-model-invocation: true\n---\n");
    assert.ok(validatePluginV2(pkg).some((e) => /inventory|skills/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "setup", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace("disable-model-invocation: true\n", ""));
    assert.ok(validatePluginV2(pkg).some((e) => /disable-model-invocation|frontmatter keys/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace("disable-model-invocation: true\n", "disable-model-invocation: true\nicon: crown\n"));
    assert.ok(validatePluginV2(pkg).some((e) => /frontmatter keys/.test(e)));
  });

  withTempCopy((pkg, outer) => {
    writeFileSync(join(outer, "README.md"), "# Outer\n");
    const p = join(pkg, "skills", "help", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8") + "\nSee [outer](../../../README.md).\n");
    assert.ok(validatePluginV2(pkg).some((e) => /escapes package root/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "help", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8") + "\nSee [bad](../setup/SKILL.md#nonexistent).\n");
    assert.ok(validatePluginV2(pkg).some((e) => /broken heading anchor/.test(e)));
  });

  withTempCopy((pkg) => {
    symlinkSync(join(pkg, "skills", "mode", "SKILL.md"), join(pkg, "skills", "link.md"));
    assert.ok(validatePluginV2(pkg).some((e) => /Symlinks forbidden/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "help", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8") + "\nRead https://cursor.com/docs/skills for more.\n");
    assert.ok(validatePluginV2(pkg).some((e) => /external guide\/download URL/.test(e)));
  });

  withTempCopy((pkg) => {
    writeFileSync(join(pkg, "scripts", "extra.mjs"), "export default 1;\n");
    assert.ok(validatePluginV2(pkg).some((e) => /inventory/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "scripts", "spec-integrity.mts");
    writeFileSync(p, 'import YAML from "yaml";\n' + readFileSync(p, "utf8"));
    assert.ok(validatePluginV2(pkg).some((e) => /external or non-node import forbidden/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(
      p,
      readFileSync(p, "utf8")
        .replace(/Fail-closed missing-resource rule/gi, "Fallback note")
        .replace(/stop immediately before acting on that missing contract/gi, "continue"),
    );
    assert.ok(validatePluginV2(pkg).some((e) => /fail-closed/.test(e)));
  });
});

test("AC-04.1, AC-05.1, AC-06.1, and AC-09.1 structural negative fixtures fail non-zero", () => {
  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/without restating/i, "restate the user's goal before proceeding"));
    assert.ok(validatePluginV2(pkg).some((e) => /AC-04\.1/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8") + "\nName each principle that shaped a decision.\n");
    assert.ok(validatePluginV2(pkg).some((e) => /AC-05\.1/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8") + '\nSpawn `subagent_type: "mirage-agent"` with worker.md.\n');
    assert.ok(validatePluginV2(pkg).some((e) => /forbidden token/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace("## Core rules", "## Core rules\n\nUse swarm or /loop for parallel work."));
    assert.ok(validatePluginV2(pkg).some((e) => /outside ## Retired workflows/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/Git remote named `origin` remains/i, "Remote removed"));
    assert.ok(validatePluginV2(pkg).some((e) => /AC-06\.1/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "setup", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/performs read-only inspection only/i, "writes default settings"));
    assert.ok(validatePluginV2(pkg).some((e) => /read-only default/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "references", "plugin-maintenance.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/even if that copy appears recoverable/i, "when unrecoverable"));
    assert.ok(validatePluginV2(pkg).some((e) => /homonym even if recoverable/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "procedures", "design.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/two-block layout/i, "freeform layout"));
    assert.ok(validatePluginV2(pkg).some((e) => /RSR-09/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "retro", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/exclude_paths/g, "ignored_paths"));
    assert.ok(validatePluginV2(pkg).some((e) => /RSR-08/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "shape", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8") + "\nRun swarm for brainstorming.\n");
    assert.ok(validatePluginV2(pkg).some((e) => /retired token swarm forbidden in Shape/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "shape", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/two-block layout/i, "freeform layout"));
    assert.ok(validatePluginV2(pkg).some((e) => /SHP-03 two-block layout/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "shape", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/\*\*before\*\* running `spec-integrity\.mts hash`/i, "after hashing"));
    assert.ok(validatePluginV2(pkg).some((e) => /SHP-05 domain\.md pre-hash ordering/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "shape", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/Never substitute same-context self-review/i, "Fall back to self-review"));
    assert.ok(validatePluginV2(pkg).some((e) => /SHP-06 fail-closed isolation/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "shape", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/Never edit product code/i, "Edit product code directly"));
    assert.ok(validatePluginV2(pkg).some((e) => /SHP-04 no product code edits/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "shape", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/confirm the language with the user before drafting/i, "silently use the configured language"));
    assert.ok(validatePluginV2(pkg).some((e) => /SHP-04 non-English specs\.language confirmation/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "roles", "reviewer.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/YAGNI and simplicity, /i, ""));
    assert.ok(validatePluginV2(pkg).some((e) => /SHP-06 missing YAGNI and simplicity/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "help", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8") + "\nIf asked for work, read mode and do the work under it.\n");
    assert.ok(validatePluginV2(pkg).some((e) => /AC-09\.1/.test(e)));
  });

  withTempCopy((pkg) => {
    const p = join(pkg, "skills", "mode", "SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/never auto-run/gi, "may invoke"));
    assert.ok(validatePluginV2(pkg).some((e) => /AC-09\.1/.test(e)));
  });
});

test("AC-09.1 harness self-tests: clean PASS, transient local create+delete FAIL, in-place rewrite FAIL, external POST+DELETE & shims FAIL, interrupted capture NOT_VERIFIED, outside-scope & missing root", async () => {
  const base = join(tmpdir(), `mirage-readonly-self-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const watched = join(base, "project");
  const outside = join(base, "client-session");
  const shimDir = join(base, "shims");
  mkdirSync(watched, { recursive: true });
  mkdirSync(outside, { recursive: true });
  writeFileSync(join(watched, "sample.txt"), "hello\n");

  try {
    const clean = await observeReadOnly({
      watchRoots: [watched],
      outsideScope: [outside],
      mockForge: true,
      command: [
        process.execPath,
        "-e",
        [
          `import { readFileSync, writeFileSync } from "node:fs";`,
          `readFileSync(${JSON.stringify(join(watched, "sample.txt"))}, "utf8");`,
          `writeFileSync(${JSON.stringify(join(outside, "session.log"))}, "client-noise\\n");`,
          `const res = await fetch(process.env.MIRAGE_MOCK_FORGE_URL + "/pr/1");`,
          `if (!res.ok) process.exit(1);`,
        ].join(" "),
      ],
    });
    assert.equal(clean.exitCode, 0);
    assert.equal(clean.report.verdict, "PASS");
    assert.ok(clean.report.startSentinel?.startsWith("START-"));
    assert.ok(clean.report.endSentinel?.startsWith("END-"));
    assert.deepEqual(clean.report.hostSessionDirsOutsideScope, [resolve(outside)]);

    const createDelete = await observeReadOnly({
      watchRoots: [watched],
      command: [
        process.execPath,
        "-e",
        [
          `import { writeFileSync, rmSync } from "node:fs";`,
          `const p = ${JSON.stringify(join(watched, "transient.tmp"))};`,
          `writeFileSync(p, "temp");`,
          `rmSync(p);`,
        ].join(" "),
      ],
    });
    assert.equal(createDelete.exitCode, 1);
    assert.equal(createDelete.report.verdict, "FAIL");
    assert.equal(existsSync(join(watched, "transient.tmp")), false);

    const inplaceRewrite = await observeReadOnly({
      watchRoots: [watched],
      command: [
        process.execPath,
        "-e",
        `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(join(watched, "sample.txt"))}, "hello\\n");`,
      ],
    });
    assert.equal(inplaceRewrite.exitCode, 1);
    assert.equal(inplaceRewrite.report.verdict, "FAIL");

    const forgeMutateRevert = await observeReadOnly({
      watchRoots: [watched],
      mockForge: true,
      command: [
        process.execPath,
        "-e",
        [
          `await fetch(process.env.MIRAGE_MOCK_FORGE_URL + "/comment/1", { method: "POST", body: "hi" });`,
          `await fetch(process.env.MIRAGE_MOCK_FORGE_URL + "/comment/1", { method: "DELETE" });`,
        ].join(" "),
      ],
    });
    assert.equal(forgeMutateRevert.exitCode, 1);
    assert.equal(forgeMutateRevert.report.verdict, "FAIL");
    assert.equal(forgeMutateRevert.report.mockForgeRequests.filter((r) => r.mutating).length, 2);

    const shimMutate = await observeReadOnly({
      watchRoots: [watched],
      shimDir,
      command: [
        process.execPath,
        "-e",
        [
          `import { spawnSync } from "node:child_process";`,
          `spawnSync("git", ["-C", ${JSON.stringify(watched)}, "push", "origin", "HEAD"], { stdio: "ignore" });`,
          `spawnSync("gh", ["api", "/repos/a/b/issues/1/comments", "-f", "body=hi"], { stdio: "ignore" });`,
        ].join(" "),
      ],
    });
    assert.equal(shimMutate.exitCode, 1);
    assert.equal(shimMutate.report.verdict, "FAIL");
    assert.equal(shimMutate.report.externalCommands.filter((c) => c.mutating).length, 2);

    const interrupted = await observeReadOnly({
      watchRoots: [watched],
      simulateInterrupt: true,
      command: [process.execPath, "-e", "setTimeout(() => {}, 60);"],
    });
    assert.equal(interrupted.exitCode, 2);
    assert.equal(interrupted.report.verdict, "NOT_VERIFIED");
    assert.equal(interrupted.report.endSentinel, null);

    const missingRoot = spawnSync(
      process.execPath,
      [HARNESS_SCRIPT, "--watch-root", join(base, "does-not-exist"), "--", process.execPath, "-e", ""],
      { encoding: "utf8" },
    );
    assert.equal(missingRoot.status, 2);
    assert.equal(JSON.parse(missingRoot.stdout).verdict, "NOT_VERIFIED");
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("R2-L2 external command classifier and protected config roots cover global git flags, gh api fields, and CODEX_HOME", () => {
  assert.equal(classifyExternalCommand("git", ["-C", "/tmp/repo", "status"]).mutating, false);
  assert.equal(classifyExternalCommand("git", ["-C", "/tmp/repo", "diff", "origin/main"]).mutating, false);
  assert.equal(classifyExternalCommand("git", ["-C", "/tmp/repo", "push", "origin", "main"]).mutating, true);
  assert.equal(classifyExternalCommand("git", ["-c", "user.name=x", "commit", "-m", "m"]).mutating, true);
  assert.equal(classifyExternalCommand("git", ["worktree", "add", "/tmp/w"]).mutating, true);
  assert.equal(classifyExternalCommand("git", ["worktree", "list"]).mutating, false);
  assert.equal(classifyExternalCommand("gh", ["pr", "view", "27"]).mutating, false);
  assert.equal(classifyExternalCommand("gh", ["api", "/repos/Acrazie/mirage/pulls/27"]).mutating, false);
  assert.equal(classifyExternalCommand("gh", ["api", "/repos/Acrazie/mirage/issues/27/comments", "-f", "body=hi"]).mutating, true);
  assert.equal(classifyExternalCommand("gh", ["pr", "ready", "27"]).mutating, true);

  const roots = defaultProtectedConfigRoots(
    { HOME: "/tmp/h", CLAUDE_CONFIG_DIR: "/tmp/claude-cfg", CODEX_HOME: "/tmp/codex-home" },
    "/tmp/h",
  );
  assert.ok(roots.includes(resolve("/tmp/claude-cfg/rules")));
  assert.ok(roots.includes(resolve("/tmp/codex-home")));
  assert.ok(roots.includes(resolve("/tmp/h/.cursor/rules")));
});

test("AC-02: relocated package rejects incomplete procedures and registry substitutions", () => {
  const mode = "skills/mode/SKILL.md";
  const design = "procedures/design.md";
  const relocatedCases: Array<readonly [string, (text: string) => string, RegExp]> = [
    ["skills/shape/SKILL.md", text => text.replace("#questions-and-overlooked-cases", ""), /Focused interview/],
    [design, text => text.replace("defer dependent", "ask all"), /Decision fidelity/],
    [design, text => text.replace("partial failure", "success"), /Overlooked cases/],
    ["procedures/verification.md", text => text.replace("same Verifier", "another agent"), /Independent inspection/],
    ["roles/verifier.md", text => text.replace("before behavioral checks", "after behavioral checks"), /Review order/],
    ["roles/verifier.md", text => text.replace("complete changed-path inventory", "supplied file list"), /Path coverage/],
    ["roles/verifier.md", text => text.replace("including the revealing check", "except the revealing check"), /Late risk/],
    [mode, text => text.replace("new versioned specifications in plain English", "specifications in the user's language"), /PD-01/],
    [mode, text => text.replace("before listing or searching the project", "after searching"), /PD-08/],
    [design, text => text.replace("read-only search", "optional lookup"), /PD-02/],
    ["references/writing.md", text => text.replace("Superseded", "Removed"), /PD-03/],
    ["procedures/catch-up.md", text => text.replace("design.md#prior-decisions", "design.md"), /PD-06/],
    ["roles/reviewer.md", text => text.replace("independently hash the original body", "trust the digest"), /PD-09/],
    [design, text => text + "# X\n", /invalid document/],
    [design, text => text + "[alias]: ../../escape\n", /unsupported/],
    [design, text => text.replace("## Stop conditions", "<!--\n## Stop conditions\n-->"), /hidden procedure/],
    [mode, text => text.replace("investigation.md", "design.md"), /inline consultation/],
    ["procedures/development.md", text => text.replace("#stop-conditions", "#stop-conditions#invalid"), /broken heading/],
    [design, () => "# TODO\n", /placeholder/],
    [design, text => "---\nname: design\n---\n" + text, /frontmatter/],
    [design, text => text.replace(/## Stop conditions[^]*?## Result/, "## Result"), /missing Stop conditions/],
    [design, text => text.replace(/## Result[^]*/, "## Result\n"), /empty section/],
    [design, text => text.replace("planning.md", "unknown.md"), /broken relative/],
    [design, text => text.replace("planning.md", "planning.md#unknown"), /broken heading/],
    [design, text => text + "`../../outside.md`\n", /unsafe path/],
    [mode, text => text.replace(/(design|planning)\.md/g, name => name === "design.md" ? "planning.md" : "design.md"), /registry mismatch/],
    [mode, text => text.replace("[Design](../../procedures/design.md)", "`../../procedures/design.md`"), /registry mismatch/],
    [mode, text => text.replace("[Design]", "[Other]"), /registry mismatch/],
    [mode, text => text.replace(/^(\| Procedures .*)$/m, "$1\n$1"), /registry structure/],
    [mode, text => text.replace(/^(\| Procedures .*)$/m, "<!-- $1 -->"), /registry/],
    [mode, text => text.replace(/^\| .*scripts\/watch-pr\.mts.*$/m, "") + "\n`../../scripts/watch-pr.mts`\n", /registry/],
    [mode, text => text.replace("[Spec Integrity](../../scripts/spec-integrity.mts)", "`../../scripts/spec-integrity.mts`"), /registry mismatch/],
    [mode, text => text.replace("[Writing](../../references/writing.md)", "`../../references/writing.md`"), /registry mismatch/],
    [design, text => text.replace("[Writing](../references/writing.md)", "`../references/writing.md`"), /unsafe path/],
    [design, text => text.replace("[Spec Integrity](../scripts/spec-integrity.mts)", "`../scripts/spec-integrity.mts`"), /unsafe path/],
    ["references/writing.md", text => "---\nname: writing\n---\n" + text, /frontmatter/],
    ["roles/reviewer.md", text => "---\nname: reviewer\n---\n" + text, /frontmatter/],
    ["references/performance.md", text => text.replace(/Never load this reference for routine/i, "Load whenever helpful"), /AC-03\.1/],
    ["references/writing.md", text => text.replace("../procedures/design.md", "../procedures/design.md#missing"), /broken heading/],
    ["skills/help/SKILL.md", text => text + "\n## Migrating from v1\n\n`swarm` is retired.\n", /retired token swarm is forbidden/],
    ["skills/help/SKILL.md", text => text.replace("Mirage", "Mirage 2.0.0"), /versioned label Mirage 2\.0\.0 is forbidden/],
  ];
  for (const [file, edit, reason] of relocatedCases) {
    withTempCopy(pkg => {
      assert.deepEqual(validatePluginV2(pkg), []);
      const path = join(pkg, file);
      writeFileSync(path, edit(readFileSync(path, "utf8")));
      assert.ok(validatePluginV2(pkg).some(error => reason.test(error)), String(reason));
    });
  }
  withTempCopy(pkg => {
    rmSync(join(pkg, "procedures/investigation.md"));
    assert.match(validatePluginV2(pkg)[0] ?? "", /inventory/);
  });
  withTempCopy(pkg => {
    rmSync(join(pkg, "references/writing.md"));
    assert.match(validatePluginV2(pkg)[0] ?? "", /inventory/);
  });
  withTempCopy(pkg => {
    rmSync(join(pkg, "roles/reviewer.md"));
    assert.match(validatePluginV2(pkg)[0] ?? "", /inventory/);
  });
  withTempCopy(pkg => {
    rmSync(join(pkg, "scripts/spec-integrity.mts"));
    assert.match(validatePluginV2(pkg)[0] ?? "", /inventory/);
  });
});

test("W1-02 / W1-06 / W1-07: sibling .mts import allowlist, cycle rejection, config wiring, and marketplace version guard", () => {
  const mtsNegatives: Array<readonly [string, string, RegExp]> = [
    ["scripts/retro-signals.mts", 'import "../escape.mts";\n', /external or non-node import forbidden/],
    ["scripts/retro-signals.mts", 'import "evil-pkg";\n', /external or non-node import forbidden/],
    ["scripts/retro-signals.mts", 'const x = require("evil-pkg");\nvoid x;\n', /external or non-node import forbidden/],
    ["scripts/retro-signals.mts", 'import "./missing.mts";\n', /missing sibling \.mts import target/],
    ["scripts/retro-signals.mts", 'import "./_.mts";\n', /external or non-node import forbidden/],
    ["scripts/retro-signals.mts", 'import "./retro-signals.mts";\n', /self-import forbidden/],
    ["scripts/_confined.mts", 'import "./retro-signals.mts";\n', /circular sibling \.mts import detected/],
  ];
  for (const [rel, snippet, expected] of mtsNegatives) {
    withTempCopy(pkg => {
      const target = join(pkg, rel);
      writeFileSync(target, snippet + readFileSync(target, "utf8"));
      assert.ok(validatePluginV2(pkg).some(error => expected.test(error)), `Expected ${expected} for ${rel}: ${snippet}`);
    });
  }

  withTempCopy(pkg => {
    const p = join(pkg, "skills/mode/SKILL.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/\.mirage\/config\.toml/g, "config.txt"));
    assert.ok(validatePluginV2(pkg).some(error => /W1-06/.test(error)));
  });
  withTempCopy(pkg => {
    const p = join(pkg, "procedures/design.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/confirm the language with the user before drafting/i, "draft silently"));
    assert.ok(validatePluginV2(pkg).some(error => /W1-06/.test(error)));
  });
  withTempCopy(pkg => {
    const p = join(pkg, "procedures/delivery.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/never bypasses Ready prerequisites/i, "bypasses Ready prerequisites"));
    assert.ok(validatePluginV2(pkg).some(error => /W1-06/.test(error)));
  });
  withTempCopy(pkg => {
    const p = join(pkg, "procedures/delivery.md");
    writeFileSync(p, readFileSync(p, "utf8") + "\nSee `.mirage/config.toml`.\n");
    assert.ok(validatePluginV2(pkg).some(error => /unsafe path/.test(error)));
  });

  for (const mktRel of [
    ".claude-plugin/marketplace.json",
    ".cursor-plugin/marketplace.json",
    ".agents/plugins/marketplace.json",
  ]) {
    for (const badVersion of ["Mirage 3.0.0", "Mirage v3.0", "Mirage 2.0.0"]) {
      const tempRepo = join(tmpdir(), `mirage-mkt-test-${Date.now()}-${Math.random().toString(16).slice(2)}`);
      try {
        cpSync(join(REPO_ROOT, "mirage"), join(tempRepo, "mirage"), { recursive: true });
        cpSync(join(REPO_ROOT, "schemas"), join(tempRepo, "schemas"), { recursive: true });
        cpSync(join(REPO_ROOT, "LICENSE"), join(tempRepo, "LICENSE"));
        for (const cat of [".claude-plugin/marketplace.json", ".cursor-plugin/marketplace.json", ".agents/plugins/marketplace.json"]) {
          mkdirSync(dirname(join(tempRepo, cat)), { recursive: true });
          cpSync(join(REPO_ROOT, cat), join(tempRepo, cat));
        }
        const badPath = join(tempRepo, mktRel);
        const parsed = JSON.parse(readFileSync(badPath, "utf8")) as Record<string, unknown>;
        parsed.metadata = { description: `${badVersion} test description.` };
        writeFileSync(badPath, JSON.stringify(parsed, null, 2) + "\n");
        assert.throws(() => validatePlugins(tempRepo), /hardcoded Mirage version string forbidden/);
      } finally {
        rmSync(tempRepo, { recursive: true, force: true });
      }
    }
  }
});

test("W2-04 / W2-05: micro-spec profile, helper wiring, and compressed 5-file byte budget", () => {
  const pkg = join(REPO_ROOT, "mirage");
  const writing = readFileSync(join(pkg, "references/writing.md"), "utf8");
  assert.match(writing, /^## Micro-specification profile$/m);
  for (const needle of [
    "Problem and scope",
    "Prior decisions",
    "Acceptance criteria",
    "Review status",
    "Exempted",
    "Body SHA-256",
    "Manifest SHA-256",
    "parseReviewSection",
    "seven mandatory review triggers",
  ]) {
    assert.ok(writing.includes(needle), `writing.md missing micro-spec requirement: ${needle}`);
  }
  assert.doesNotMatch(writing, /```|~~~|<!--/);

  const design = readFileSync(join(pkg, "procedures/design.md"), "utf8");
  assert.ok(design.includes("../references/writing.md#micro-specification-profile"));
  for (const helper of ["scan-specs", "freeze-batch", "verify-batch"]) {
    assert.ok(design.includes(helper), `design.md missing helper reference: ${helper}`);
  }

  const shape = readFileSync(join(pkg, "skills/shape/SKILL.md"), "utf8");
  for (const helper of ["scan-specs", "stat-identity", "freeze-batch", "verify-batch"]) {
    assert.ok(shape.includes(helper), `shape/SKILL.md missing helper reference: ${helper}`);
  }
  for (const rel of ["skills/setup/SKILL.md", "skills/retro/SKILL.md"]) {
    assert.ok(readFileSync(join(pkg, rel), "utf8").includes("stat-identity"), `${rel} missing stat-identity reference`);
  }

  const budgetFiles = [
    "skills/mode/SKILL.md",
    "skills/shape/SKILL.md",
    "skills/setup/SKILL.md",
    "skills/retro/SKILL.md",
    "procedures/design.md",
  ];
  const totalBytes = budgetFiles.reduce((sum, rel) => sum + readFileSync(join(pkg, rel)).length, 0);
  assert.ok(totalBytes < 38_902, `Expected combined 5-file size < 38902 bytes, got ${totalBytes}`);
});

test("W3-03 / W3-04 / W3-06: degraded gitlab docs, Lot C guardrails, compareDirectoryFiles, and intake validator negatives", () => {
  const pkg = join(REPO_ROOT, "mirage");
  const delivery = readFileSync(join(pkg, "procedures/delivery.md"), "utf8");
  assert.match(delivery, /gitlab or none/i);
  assert.match(delivery, /without invoking unverified glab commands/i);
  const setup = readFileSync(join(pkg, "skills/setup/SKILL.md"), "utf8");
  for (const needle of [
    "dxGuardrails",
    "commit-message validation",
    "verification gate",
    "protected-branch push guard",
    "state-file staging guard",
  ]) {
    assert.ok(setup.includes(needle), `setup/SKILL.md missing Wave 3 guardrail marker: ${needle}`);
  }

  // compareDirectoryFiles negative check (1-byte mismatch + missing file)
  const cmpBase = join(tmpdir(), `mirage-cmp-test-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  try {
    const src = join(cmpBase, "src");
    const dst = join(cmpBase, "dst");
    mkdirSync(src, { recursive: true });
    mkdirSync(dst, { recursive: true });
    writeFileSync(join(src, "a.txt"), "hello\n");
    writeFileSync(join(dst, "a.txt"), "hello\n");
    assert.equal(compareDirectoryFiles(src, dst).ok, true);
    writeFileSync(join(dst, "a.txt"), "hall0\n");
    const bad = compareDirectoryFiles(src, dst);
    assert.equal(bad.ok, false);
    assert.ok(bad.mismatches.some((m) => /digest mismatch: a\.txt/.test(m)));
  } finally {
    rmSync(cmpBase, { recursive: true, force: true });
  }

  const withTempRepo = (mutate: (repoDir: string) => void, expectedErr: RegExp): void => {
    const tempRepo = join(tmpdir(), `mirage-intake-neg-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    try {
      cpSync(join(REPO_ROOT, "mirage"), join(tempRepo, "mirage"), { recursive: true });
      cpSync(join(REPO_ROOT, "schemas"), join(tempRepo, "schemas"), { recursive: true });
      cpSync(join(REPO_ROOT, "LICENSE"), join(tempRepo, "LICENSE"));
      for (const cat of [".claude-plugin/marketplace.json", ".cursor-plugin/marketplace.json", ".agents/plugins/marketplace.json"]) {
        mkdirSync(dirname(join(tempRepo, cat)), { recursive: true });
        cpSync(join(REPO_ROOT, cat), join(tempRepo, cat));
      }
      mutate(tempRepo);
      assert.throws(() => validatePlugins(tempRepo), expectedErr);
    } finally {
      rmSync(tempRepo, { recursive: true, force: true });
    }
  };

  withTempRepo((dir) => {
    const p = join(dir, "mirage/plugin.json");
    const data = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
    delete data.keywords;
    writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
  }, /keywords must be a non-empty array/);

  withTempRepo((dir) => {
    const p = join(dir, ".cursor-plugin/marketplace.json");
    const data = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
    delete data.metadata;
    writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
  }, /metadata\.description must be a non-empty string/);

  withTempRepo((dir) => {
    const p = join(dir, "mirage/.cursor-plugin/plugin.json");
    const data = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
    delete data.publisher;
    writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
  }, /publisher must be a non-empty string/);

  withTempRepo((dir) => {
    const p = join(dir, "mirage/.cursor-plugin/plugin.json");
    const data = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
    data.tags = ["Bad_Tag"];
    writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
  }, /tags must be a non-empty array/);

  withTempRepo((dir) => {
    const p = join(dir, "mirage/.claude-plugin/plugin.json");
    const data = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
    data.description = "Mirage 3.0.0 hardcoded version.";
    writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
  }, /hardcoded Mirage version string forbidden/);
});
