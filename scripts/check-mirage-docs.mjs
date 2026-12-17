#!/usr/bin/env node

// Lists mirage's skills, playbooks, and agents from the tree and checks what mirage/README.md and mirage/docs/guide
// say about them: slash commands, relative links and anchors, the README tables, counts, and model names.
// Exits 1 when the docs drift from the tree.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIRAGE = join(ROOT, "mirage");
const GUIDE = "docs/guide";
const SETUP = join(MIRAGE, "skills", "setup-mirage", "SKILL.md");

// Commands that ship with Cursor or Claude Code, not in this repository. Nothing here can verify them, so add a name
// only after a public Cursor or Claude Code doc shows it.
const EXTERNAL = new Set(["add-plugin", "autopilot", "create-skill", "in-cloud", "loop", "plugin"]);
const RENAMED = new Map([["babysit", "autopilot"]]);

const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
// "The twenty-three playbooks" claims the whole set. "Three playbooks scale it up" names a subset, so it is not checked.
const CLAIM = /\b(?:(all|has|of|ships|the|with) )?(\d+|[a-z]+(?:-[a-z]+)?) (short )?(skills|principles|playbooks|agents)\b/gi;
const SLASH = /(?<=^|[\s`(|"'>])\/(?:mirage:)?([a-z][a-z0-9-]*)(?![\w/<-])/gm;
const LINK = /\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;
const AGENT = /subagent_type: "([^"]+)"/g;
const MODEL_ID = /\b(?:claude-[a-z]+|grok|gpt)-\d(?:[\w.-]*\w)?/g;
const MODEL_PROSE = /\b(opus|sonnet|grok) (\d+(?:\.\d+)?)\b/gi;

function names(dir, keep) {
  return existsSync(dir) ? readdirSync(dir).filter((name) => keep(join(dir, name))).sort() : [];
}
const isSkill = (path) => existsSync(join(path, "SKILL.md"));
const isMarkdown = (path) => path.endsWith(".md") && statSync(path).isFile();

const skills = names(join(MIRAGE, "skills"), isSkill);
const principles = skills.filter((name) => name.startsWith("principle-"));
const commands = skills.filter((name) => !name.startsWith("principle-"));
const playbooks = names(join(MIRAGE, "skills", "mirage-mode", "playbooks"), isMarkdown).map((name) => name.slice(0, -3));
const agents = names(join(MIRAGE, "agents"), isMarkdown).map((name) => name.slice(0, -3));
const teamKit = ["deslop", "control-cli", "control-ui"];
const docs = ["README.md", ...names(join(MIRAGE, GUIDE), isMarkdown).map((name) => `${GUIDE}/${name}`)];
const text = new Map(docs.map((doc) => [doc, readFileSync(join(MIRAGE, doc), "utf8")]));
const setup = readFileSync(SETUP, "utf8");

const problems = [];
const lineOf = (doc, index) => text.get(doc).slice(0, index).split("\n").length;
const fail = (doc, index, message) => problems.push(`${doc}:${lineOf(doc, index)} ${message}`);

function toNumber(word) {
  if (/^\d+$/.test(word)) return Number(word);
  const [tens, unit] = word.toLowerCase().split("-");
  if (unit === undefined && SMALL.includes(tens)) return SMALL.indexOf(tens);
  const ones = unit === undefined ? 0 : SMALL.indexOf(unit);
  return TENS.indexOf(tens) > 1 && ones >= 0 && ones < 10 ? TENS.indexOf(tens) * 10 + ones : undefined;
}

function anchors(path) {
  const seen = new Map();
  const found = new Set();
  let fenced = false;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const heading = !fenced && line.match(/^#{1,6}\s+(.*?)\s*$/);
    if (!heading) continue;
    const plain = heading[1].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*]/g, "");
    const slug = plain.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
    const repeat = seen.get(slug) ?? 0;
    seen.set(slug, repeat + 1);
    found.add(repeat ? `${slug}-${repeat}` : slug);
  }
  return found;
}

const expected = {
  skills: [skills.length, commands.length],
  principles: [principles.length],
  playbooks: [playbooks.length],
  agents: [agents.length],
};
const named = new Map(docs.map((doc) => [doc, new Set()]));
let slashes = 0;
let links = 0;

function checkLink(root, doc, href) {
  const [target, anchor] = href.split("#");
  const path = target ? posix.normalize(posix.join(posix.dirname(doc), target)).replace(/\/$/, "") : doc;
  const file = join(root, path);
  const label = `${root}/${doc} links to ${href}`;
  if (/^https?:/i.test(href)) {
    if (/^https:\/\/github\.com\/Acrazie\/mirage\/(blob|tree)\//i.test(href)) {
      problems.push(`${label}: use a package-relative link`);
    }
  } else if (path === ".." || path.startsWith("../") || !existsSync(file)) {
    problems.push(`${label}: missing package target`);
  } else if (anchor && path.endsWith(".md") && !anchors(file).has(anchor)) {
    problems.push(`${label}: missing heading`);
  }
}

for (const [doc, body] of text) {
  for (const { 0: match, 1: whole, 2: word, 3: short, 4: noun, index } of body.matchAll(CLAIM)) {
    const claimed = toNumber(word);
    const kind = short ? "principles" : noun.toLowerCase();
    if ((whole || short) && claimed !== undefined && !expected[kind].includes(claimed)) {
      fail(doc, index, `says "${match}", but the tree has ${expected[kind].join(" or ")}`);
    }
  }
  for (const { 1: name, index } of body.matchAll(SLASH)) {
    slashes++;
    if (skills.includes(name)) named.get(doc).add(name);
    else if (RENAMED.has(name)) fail(doc, index, `names /${name}, which Cursor now ships as /${RENAMED.get(name)}`);
    else if (!teamKit.includes(name) && !EXTERNAL.has(name)) {
      fail(doc, index, `names /${name}, which no mirage skill, cursor-team-kit skill, or listed built-in provides`);
    }
  }
  for (const [, href] of body.matchAll(LINK)) {
    const skill = href.match(/skills\/([^/]+)\/SKILL\.md/);
    if (skill) named.get(doc).add(skill[1]);
  }
  for (const { 1: name, index } of body.matchAll(AGENT)) {
    if (!agents.includes(name)) fail(doc, index, `names subagent_type "${name}", which mirage/agents does not ship`);
  }
  for (const { 0: id, index } of body.matchAll(MODEL_ID)) {
    if (!setup.includes(id)) fail(doc, index, `names model ${id}, which setup-mirage does not use`);
  }
  for (const { 0: match, 1: family, 2: version, index } of body.matchAll(MODEL_PROSE)) {
    const prefix = family.toLowerCase() === "grok" ? `grok-${version}` : `claude-${family.toLowerCase()}-${version.replace(".", "-")}`;
    if (!setup.includes(prefix)) fail(doc, index, `says "${match}", but setup-mirage has no ${prefix} default`);
  }
}

for (const dir of ["mirage", "harness/mirage/claude-code", "harness/mirage/codex", "harness/mirage/antigravity"]) {
  const root = join(ROOT, dir);
  for (const doc of readdirSync(root, { recursive: true })) {
    if (!doc.endsWith(".md") || doc.split("/").includes("node_modules")) continue;
    const body = readFileSync(join(root, doc), "utf8");
    for (const [, href] of body.matchAll(LINK)) {
      if (href === "URL" && doc.endsWith("/references/pull_request_template.md")) continue;
      links++;
      checkLink(root, doc, href);
    }
  }
}

const readme = text.get("README.md");
for (const skill of skills) {
  if (!readme.includes(`(./skills/${skill}/SKILL.md)`)) problems.push(`README.md does not list skill ${skill}`);
}
for (const playbook of playbooks) {
  if (!readme.includes(`(./skills/mirage-mode/playbooks/${playbook}.md)`)) problems.push(`README.md does not list playbook ${playbook}`);
}
for (const agent of agents) {
  if (!readme.includes(`(./agents/${agent}.md)`)) problems.push(`README.md does not link agent ${agent}`);
}

const inDocs = new Set([...named.values()].flatMap((set) => [...set]));
const inGuide = new Set(docs.filter((doc) => doc !== "README.md").flatMap((doc) => [...named.get(doc)]));
const unnamed = commands.filter((name) => !inGuide.has(name));
console.log(
  `tree: ${skills.length} skills (${commands.length} commands, ${principles.length} principles), ` +
    `${playbooks.length} playbooks, ${agents.length} agents`,
);
console.log(
  `docs: ${docs.length} files, ${slashes} slash mentions, ${links} package links, ` +
    `${commands.filter((name) => inDocs.has(name)).length} of ${commands.length} commands named, ` +
    `${commands.length - unnamed.length} of ${commands.length} in the guide`,
);
if (unnamed.length > 0) console.log(`note: the guide never names ${unnamed.map((name) => `/${name}`).join(", ")}`);
for (const problem of problems) console.log(`FAIL ${problem}`);
console.log(`${problems.length} problems`);
if (problems.length > 0) process.exit(1);
