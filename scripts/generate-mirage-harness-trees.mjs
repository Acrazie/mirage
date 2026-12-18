#!/usr/bin/env node

import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIRAGE = join(ROOT, "mirage");
const SKILLS = join(MIRAGE, "skills");
// Outside mirage/ so Cursor, which copies the whole plugin folder, does not install this tree too.
const OUT = join(ROOT, "harness", "mirage");
const CLAUDE = "claude-code";
const CODEX = "codex";
const ANTIGRAVITY = "antigravity";
const ADAPTER = "docs/harness/claude-code.md";
const CODEX_ADAPTER = "docs/harness/codex.md";
const ANTIGRAVITY_ADAPTER = "docs/harness/antigravity.md";
const CLAUDE_OVERRIDES = join(ROOT, "harness", "mirage-claude-code");
const CODEX_OVERRIDES = join(ROOT, "harness", "mirage-codex");
const ANTIGRAVITY_OVERRIDES = join(ROOT, "harness", "mirage-antigravity");
const CODEX_ADAPTER_SOURCE = join(ROOT, "harness", "mirage-codex.md");
const ANTIGRAVITY_ADAPTER_SOURCE = join(ROOT, "harness", "mirage-antigravity.md");
const SHARED = join(ROOT, "harness", "mirage-shared");
const DESIGN_PHASE = "skills/mirage-mode/playbooks/design-phase.md";
const DESIGN_PHASE_SOURCE = join(ROOT, "harness", "mirage-design-phase.md");
const GUIDE = "docs/guide";
const COMMAND = "node scripts/generate-mirage-harness-trees.mjs";
const README = `# Mirage packages

This folder is generated from \`mirage/skills\`, \`mirage/agents\`, \`mirage/${GUIDE}\`, \`mirage/${ADAPTER}\`, \`mirage/LICENSE\`, and \`mirage/plugin.json\`. Do not edit it by hand.

Cursor uses \`mirage/\` directly, and Claude Code installs \`${CLAUDE}/\` with host-specific sources from \`harness/mirage-claude-code/\`. Cursor automations are not bundled with these packages.

Codex installs \`${CODEX}/\`, generated from the same shared workflows and the [Codex adapter](../mirage-codex.md), with Codex-specific skills from \`harness/mirage-codex/\`. Its marketplace is \`.agents/plugins/marketplace.json\`.

Antigravity installs \`${ANTIGRAVITY}/\` directly, with the [Antigravity adapter](../mirage-antigravity.md) and host-specific sources from \`harness/mirage-antigravity/\`.

The three generated packages share the [design phase](../mirage-design-phase.md) and [workflow overrides](../mirage-shared/) at the mode entry point. Every change needs an approved spec; PRs report evidence per criterion. Cursor does not load these overrides. See [client test scenarios](../mirage-design-testing.md).

After editing those sources, run \`${COMMAND}\` from the repository root and commit the result.
`;

const TERMS = [
  { key: "`Task`", re: /`Task`|\bTask (tool|subagent|call)/ },
  { key: "`AskQuestion`", re: /AskQuestion/ },
  { key: "todolist", re: /\btodo ?list\b/i },
  { key: "generalPurpose", re: /generalPurpose/ },
  { key: "mirage-agent", re: /mirage-agent/ },
  { key: "comment-sicko", re: /comment-sicko/ },
  { key: "`readonly: true`", re: /readonly: (true|false)|readonly\/Ask/ },
  { key: "`environment: \"cloud\"`", re: /environment: "(cloud|local)"/ },
  { key: "cloud_base_branch", re: /cloud_base_branch/ },
  { key: "`run_in_background: true`", re: /run_in_background/ },
  { key: "`resume`", re: /`resume`/ },
  { key: "`file_attachments`", re: /file_attachments/ },
  { key: "claude-", re: /\bclaude-[a-z]+-\d/ },
  { key: "grok-", re: /\bgrok-\d/ },
  { key: "gpt-", re: /\bgpt-\d/ },
  { key: "inherit-parent", re: /inherit-parent/ },
  { key: "mirage-models.mdc", re: /mirage-models\.mdc/ },
  { key: ".cursor/skills/", re: /\.cursor\/skills/ },
  { key: "~/.cursor/plugins/", re: /\.cursor\/plugins|\.cursor-plugin/ },
  { key: ".cursor/rules/", re: /\.cursor\/rules|always-applied rule/ },
  { key: "agent-transcripts", re: /agent-transcripts|\.cursor\/projects/ },
  { key: "Cursor-only features", re: /Bugbot|Cursor [Aa]utomation|cursor\.(sh|com)\/automations|[Cc]loud [Aa]gent|built-in PR tool/ },
];
const ROUTE_KEY = "Run another mirage skill";
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === ".DS_Store" || name === "node_modules") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function file(path) {
  return { bytes: readFileSync(path), executable: (statSync(path).mode & 0o111) !== 0 };
}

function applyWorkflowOverrides(files, source) {
  for (const skill of ["mirage-help", "setup-mirage"]) {
    files.set(`skills/${skill}/SKILL.md`, file(join(source, `${skill}.md`)));
  }
  for (const playbook of ["session-pickup.md", "worktree-cleanup.md"]) {
    files.set(`skills/mirage-mode/playbooks/${playbook}`, file(join(source, "playbooks", playbook)));
  }
}

function applySharedWorkflows(files) {
  files.set(DESIGN_PHASE, file(DESIGN_PHASE_SOURCE));

  function adapt(path, pattern, replacement) {
    const entry = files.get(path);
    const text = entry.bytes.toString("utf8");
    if (text.split(pattern).length !== 2) throw new Error(`Expected one ${pattern} in ${path}`);
    entry.bytes = Buffer.from(text.replace(pattern, replacement));
  }

  const mode = "skills/mirage-mode";
  const skill = `${mode}/SKILL.md`;
  adapt(skill, "## Non-negotiables", [
    "## Design checkpoint",
    "",
    "Read [Design phase](playbooks/design-phase.md) first. Consultation stays read-only. Every change, even a typo, needs one versioned spec per objective, human approval and implementation authorization before any product write, project prototype or delegation of those actions. Scale the spec and independent review to risk, never skip approval.",
    "",
    "Recheck on resume, changed intent and new material decisions. Use [Opening a PR](playbooks/opening-a-pr.md) on every publication and update. These rules take precedence over triggers, principles, playbooks, worker instructions and autonomy. The independent design reviewer gets only the review mandate, not a worker kickoff.",
    "",
    "## Non-negotiables",
  ].join("\n"));
  adapt(skill, "then proceed.", "then apply the design checkpoint.");
  adapt(skill, "A fork you could settle by running something", "An empirical fork within the design checkpoint limits");
  adapt(skill, "Starting any agent", "Starting any worker other than the independent design reviewer");
  adapt(skill, "Keep the rest of the kickoff to the goal and the task", "Include the pre-write receipt for every writer, then the goal and task");
  adapt(skill, /Never Block on the Human\.\*\* .*/, "Never Block on the Human.** Decide reversible details inside approved scope only.");
  adapt(skill, /\*\*Just do it\.\*\* .*/, "Use available tools within granted authority. Neither autonomy nor a delegated brief supplies consent.");
  adapt(skill, /\*\*Session overrides:\*\* .*/, "Unattended requests continue only within approved scope. Stop affected work at a missing approval.");
  adapt(skill, "for any subagent you spawn directly", "for workers other than the independent reviewer that you spawn directly");
  adapt(skill, "Match the task to a playbook", "After the design checkpoint, match the task to a playbook");

  adapt(`${mode}/playbooks/prototype.md`, "no planning.", "no operational plan required. Respect the [design phase](design-phase.md): before clearance only authorized disposable probes outside the project are allowed.");
  adapt("skills/figure-it-out/SKILL.md", "Reversible work proceeds", "In mirage-mode apply the [design phase](../mirage-mode/playbooks/design-phase.md) first. Only approved work proceeds");
  adapt(`${mode}/playbooks/autopilot-stack.md`, "a PR whose `git patch-id` the restack leaves unchanged keeps its verdict.",
    "each restack requires a fresh [PR evidence check](opening-a-pr.md), even with an unchanged patch ID.");
  for (const title of ["shipping", "babysit"]) {
    adapt(`${mode}/playbooks/${title}.md`, /^### .+/, "$&\n\nRead-only checks only report. Before fixes, apply the [design phase](design-phase.md). Follow [Opening a PR](opening-a-pr.md) on every update and before any ready or merge verdict. A patch ID alone cannot preserve evidence or waivers. Require separate authority to publish or merge.");
  }

  adapt(`${GUIDE}/02-mirage-mode.md`, "You don't write a spec.", "For every change the agent prepares a [spec](../../skills/mirage-mode/playbooks/design-phase.md) for your approval before implementation.");
  adapt(`${GUIDE}/06-verify-and-ship.md`, "writes a one-minute briefing as the body, and opens the PR ready.", "links the spec and reports evidence per criterion. Early PRs stay in draft until review prerequisites are met.");
  adapt(`${GUIDE}/07-overnight.md`, "The agent stops asking and keeps going.", "The agent keeps going within approved scope, stopping for new material decisions.");
  adapt(`${GUIDE}/08-principles.md`, "proceeds on reversible work", "proceeds on approved reversible work");
}

function render(tree, skills, classes) {
  const logo = "./assets/logo.png";
  const copies = [
    ...walk(SKILLS),
    ...(tree === ANTIGRAVITY ? [] : walk(join(MIRAGE, "agents"))),
    ...walk(join(MIRAGE, GUIDE)),
    join(MIRAGE, logo),
    join(MIRAGE, "LICENSE"),
  ];
  const files = new Map(copies.map((path) => [relative(MIRAGE, path), file(path)]));
  for (const path of walk(SHARED)) files.set(relative(SHARED, path), file(path));
  const manifest = file(join(MIRAGE, "plugin.json"));
  if (tree === CLAUDE) {
    applyWorkflowOverrides(files, CLAUDE_OVERRIDES);
    files.set("agents/mirage-agent.md", file(join(CLAUDE_OVERRIDES, "agents", "mirage-agent.md")));
    files.set("agents/design-reviewer.md", file(join(CLAUDE_OVERRIDES, "agents", "design-reviewer.md")));
    const adapter = file(join(MIRAGE, ADAPTER));
    const review = file(join(CLAUDE_OVERRIDES, "design-review.md"));
    files.set(ADAPTER, { ...adapter, bytes: Buffer.concat([adapter.bytes, Buffer.from("\n"), review.bytes]) });
    files.set("plugin.json", manifest);
    const { $schema, ...metadata } = JSON.parse(manifest.bytes);
    files.set(".claude-plugin/plugin.json", {
      bytes: Buffer.from(JSON.stringify({ ...metadata, icon: logo }, null, 2) + "\n"),
      executable: false,
    });
    const line =
      `In Claude Code, read [the Claude Code adapter](../../${ADAPTER}) once per session before you follow this skill. ` +
      "It maps the Cursor names in mirage skills to Claude Code.";
    for (const [skill, { wrap }] of classes) {
      if (!wrap) continue;
      const path = `skills/${skill}/SKILL.md`;
      const entry = files.get(path);
      entry.bytes = Buffer.from(entry.bytes.toString("utf8").replace(/^(# .*)\n+/m, `$1\n\n${line}\n\n`));
    }
  } else if (tree === CODEX) {
    files.set(CODEX_ADAPTER, file(CODEX_ADAPTER_SOURCE));
    const { name, version, description, keywords } = JSON.parse(manifest.bytes);
    files.set(".codex-plugin/plugin.json", {
      bytes: Buffer.from(JSON.stringify({
        name, version, description, keywords, skills: "./skills/",
        interface: { logo, composerIcon: logo },
      }, null, 2) + "\n"),
      executable: false,
    });
    const line =
      `In Codex, read [the Codex adapter](../../${CODEX_ADAPTER}) once per session before you follow this skill. ` +
      "It maps the Cursor names in mirage skills to the capabilities available in Codex.";
    applyWorkflowOverrides(files, CODEX_OVERRIDES);
    for (const path of walk(join(CODEX_OVERRIDES, "agents"))) {
      files.set(`docs/harness/codex-agents/${relative(join(CODEX_OVERRIDES, "agents"), path)}`, file(path));
    }
    files.set("skills/setup-mirage/scripts/setup-roles.py", file(join(CODEX_OVERRIDES, "scripts", "setup-roles.py")));
    for (const skill of skills) {
      const entry = files.get(`skills/${skill}/SKILL.md`);
      const text = entry.bytes.toString("utf8");
      const [frontmatter, fields] = text.match(/^---\n([\s\S]*?)\n---\n+/);
      const disable = /^disable-model-invocation: true[ \t]*$/;
      const metadata = fields.split("\n").filter((field) => !disable.test(field)).join("\n");
      if (metadata !== fields) {
        files.set(`skills/${skill}/agents/openai.yaml`, {
          bytes: Buffer.from("policy:\n  allow_implicit_invocation: false\n"),
          executable: false,
        });
      }
      entry.bytes = Buffer.from(`---\n${metadata}\n---\n\n${line}\n\n${text.slice(frontmatter.length)}`);
    }
  } else {
    files.set(ANTIGRAVITY_ADAPTER, file(ANTIGRAVITY_ADAPTER_SOURCE));
    const { name, version, description, author, homepage, repository, license, keywords } = JSON.parse(manifest.bytes);
    files.set("plugin.json", {
      bytes: Buffer.from(JSON.stringify({
        $schema: "https://antigravity.google/schemas/v1/plugin.json",
        name, displayName: "Mirage", logo, version, description, author, homepage, repository, license, keywords, skills: "./skills/",
      }, null, 2) + "\n"),
      executable: false,
    });
    applyWorkflowOverrides(files, ANTIGRAVITY_OVERRIDES);
    files.delete("skills/mirage-mode/scripts/worktree-audit.sh");
    files.set("agents/mirage-agent.md", file(join(ANTIGRAVITY_OVERRIDES, "agents", "mirage-agent.md")));
    files.set("agents/mirage-design-reviewer.md", file(join(ANTIGRAVITY_OVERRIDES, "agents", "mirage-design-reviewer.md")));
    const reviewer = file(join(MIRAGE, "agents", "comment-sicko.md")).bytes.toString("utf8");
    const [frontmatter, reviewerMetadata] = reviewer.match(/^---\nname: comment-sicko\n([\s\S]*?)\n---\n/);
    files.set("agents/mirage-comment-sicko.md", {
      bytes: Buffer.from(`---\nname: mirage-comment-sicko\n${reviewerMetadata}\n` +
        'tools: [read_file]\nmainAgent: false\nsubagent: true\nmodel: inherit\ncommandExecutionPolicy: "off"\n---\n' +
        reviewer.slice(frontmatter.length)),
      executable: false,
    });
    for (const skill of skills) {
      const entry = files.get(`skills/${skill}/SKILL.md`);
      const line = `In Antigravity, read [the Antigravity adapter](../../${ANTIGRAVITY_ADAPTER}) once per session before following this skill.`;
      entry.bytes = Buffer.from(entry.bytes.toString("utf8")
        .replace(/^(---\n[\s\S]*?\n---)\n+/, `$1\n\n${line}\n\n`)
        .replace(/\n+$/, "\n"));
    }
  }
  applySharedWorkflows(files);
  const adapter = { [CLAUDE]: ADAPTER, [CODEX]: CODEX_ADAPTER, [ANTIGRAVITY]: ANTIGRAVITY_ADAPTER }[tree];
  const command = { [CLAUDE]: "/mirage:mode", [CODEX]: "$mirage:mode", [ANTIGRAVITY]: "/mirage-mode" }[tree];
  files.set("README.md", {
    bytes: Buffer.from(`# Mirage\n\nStart with \`${command} <task>\`. See [installation and host limits](${adapter}) before using the shared [Cursor guide](docs/guide/README.md).\n`),
    executable: false,
  });
  files.set(`${GUIDE}/01-setup.md`, {
    bytes: Buffer.from(`# Set up Mirage\n\nFollow the [host guide](../../${adapter}) for installation, commands and permissions. Other guide pages use Cursor examples.\n\n## Run your first task\n\nTry \`${command} Explain the code without editing files.\`\n\n[Setup](../../skills/setup-mirage/SKILL.md) is optional.\n`),
    executable: false,
  });
  const commands = new RegExp(`(?<![\\w./-])/(${skills.join("|")})(?![\\w/-])`, "g");
  const result = new Map();
  for (const [path, entry] of files) {
    const target = tree === ANTIGRAVITY ? path : shortNames(path);
    if (result.has(target)) throw new Error(`Duplicate package path: ${target}`);
    if (path.endsWith(".md") || path.endsWith(".toml")) {
      let text = entry.bytes.toString("utf8")
        .replace("[automation pack](../../automations/benny/README.md)", "automation pack in `mirage/automations/benny/` in the Cursor source")
        .replace("[`FOR_AGENTS.md`](../../automations/benny/FOR_AGENTS.md)", "`mirage/automations/benny/FOR_AGENTS.md` in the Cursor source");
      if (tree === ANTIGRAVITY) {
        text = text.replaceAll("agents/comment-sicko.md", "agents/mirage-comment-sicko.md");
      } else {
        const prefix = tree === CODEX ? "$mirage:" : "/mirage:";
        text = shortNames(text.replace(commands, (_, name) => prefix + shortNames(name)));
      }
      entry.bytes = Buffer.from(text);
    }
    result.set(target, entry);
  }
  return result;
}

function shortNames(value) {
  return value.replace(/\bmirage-mode\b/g, "mode").replace(/\bmirage-help\b/g, "help").replace(/\bsetup-mirage\b/g, "setup");
}

function main() {
  const skills = readdirSync(SKILLS).filter((name) => existsSync(join(SKILLS, name, "SKILL.md")));

  function classify(skill, skills) {
    const dir = join(SKILLS, skill);
    const others = skills.filter((name) => name !== skill).join("|");
    const route = new RegExp(`the \\*\\*(?<bold>${others})\\*\\* skill|\`/(?<command>${others})\``, "g");
    const linksToSkill = (line, name) => line.includes(`(../${name}/`);
    const namesBareSkill = (line) =>
      [...line.matchAll(route)].some(({ groups }) => !linksToSkill(line, groups.bold ?? groups.command));
    const usesCursorNames = new Set();
    for (const path of walk(dir).filter((path) => path.endsWith(".md"))) {
      const text = readFileSync(path, "utf8");
      for (const term of TERMS) if (term.re.test(text)) usesCursorNames.add(term.key);
      if (text.split("\n").some(namesBareSkill)) usesCursorNames.add(ROUTE_KEY);
    }
    const text = readFileSync(join(dir, "SKILL.md"), "utf8");
    const wrap = usesCursorNames.size > 0 && /^# /m.test(text);
    return { usesCursorNames, wrap };
  }

  const classes = new Map(skills.map((skill) => [skill, classify(skill, skills)]));
  const problems = [];
  const users = new Map();
  for (const [skill, { usesCursorNames, wrap }] of classes) {
    if (usesCursorNames.size > 0 && !wrap) problems.push(`skills/${skill}/SKILL.md uses Cursor names but has no H1`);
    for (const key of usesCursorNames) users.set(key, [...(users.get(key) ?? []), skill]);
    const frontmatter = readFileSync(join(SKILLS, skill, "SKILL.md"), "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
    const name = frontmatter.match(/^name:(.*)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, "$2");
    if (name !== skill) problems.push(`skills/${skill}/SKILL.md has name ${JSON.stringify(name ?? "")}, not its folder name ${skill}`);
    if (!SKILL_NAME.test(skill) || skill.length > 64) problems.push(`skills/${skill} is not lowercase words joined by hyphens, at most 64 characters`);
  }
  const adapter = readFileSync(join(MIRAGE, ADAPTER), "utf8");
  for (const [key, using] of users) {
    if (!adapter.includes(key)) problems.push(`Claude Code adapter has no row for ${key}, used by ${using.join(", ")}`);
  }
  for (const problem of problems) console.log(`FAIL ${problem}`);
  if (problems.length > 0) process.exit(1);

  const rendered = new Map([["README.md", { bytes: Buffer.from(README), executable: false }]]);
  for (const tree of [CLAUDE, CODEX, ANTIGRAVITY]) {
    for (const [path, entry] of render(tree, skills, classes)) rendered.set(`${tree}/${path}`, entry);
  }

  if (process.argv.includes("--check")) {
    const onDisk = new Map(existsSync(OUT) ? walk(OUT).map((path) => [relative(OUT, path), file(path)]) : []);
    const drifted = [...new Set([...rendered.keys(), ...onDisk.keys()])].sort().filter((path) => {
      const [want, have] = [rendered.get(path), onDisk.get(path)];
      return !want || !have || !want.bytes.equals(have.bytes) || want.executable !== have.executable;
    });
    for (const path of drifted.slice(0, 20)) console.log(`harness/mirage/${path}`);
    if (drifted.length > 0) {
      console.log(`harness/mirage is out of date. Run \`${COMMAND}\` and commit the result.`);
      process.exit(1);
    }
    console.log("harness/mirage is up to date.");
  } else {
    rmSync(OUT, { recursive: true, force: true });
    for (const [path, { bytes, executable }] of rendered) {
      mkdirSync(dirname(join(OUT, path)), { recursive: true });
      writeFileSync(join(OUT, path), bytes);
      chmodSync(join(OUT, path), executable ? 0o755 : 0o644);
    }
    const wrapped = [...classes.values()].filter(({ wrap }) => wrap).length;
    console.log(`${skills.length} skills, ${wrapped} SKILL.md files with the adapter line`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
