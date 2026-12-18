#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GUIDE = "docs/guide";

const EXTERNAL = new Set(["add-plugin", "autopilot", "create-skill", "in-cloud", "loop", "plugin"]);
const RENAMED = new Map([["babysit", "autopilot"]]);

const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const CLAIM = /\b(?:(all|has|of|ships|the|with) )?(\d+|[a-z]+(?:-[a-z]+)?) (short )?(skills|principles|playbooks|agents)\b/gi;
const SLASH = /(?<=^|[\s`(|"'>])\/(?:mirage:)?([a-z][a-z0-9-]*)(?![\w/<-])/gm;
const LINK = /\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;
const AGENT = /subagent_type: "([^"]+)"/g;
const MODEL_ID = /\b(?:claude-[a-z]+|grok|gpt)-\d(?:[\w.-]*\w)?/g;
const MODEL_PROSE = /\b(opus|sonnet|grok) (\d+(?:\.\d+)?)\b/gi;
const URI_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const REPO_ROOT_ANCHOR = /^https:\/\/github\.com\/Acrazie\/mirage\/?#(.+)$/i;
const REPO_PATH_LINK = /^https:\/\/github\.com\/Acrazie\/mirage\/(blob|tree)\/[^/]+\/([^#]+?)(?:#(.+))?$/i;
const PACKAGE_PATH = /^(mirage|harness\/mirage)(\/|$)/i;
const ROOT_DOCS = ["README.md", "AGENTS.md", "CONTRIBUTING.md", "SECURITY.md"];

function names(dir, keep) {
  return existsSync(dir) ? readdirSync(dir).filter((name) => keep(join(dir, name))).sort() : [];
}
const isSkill = (path) => existsSync(join(path, "SKILL.md"));
const isMarkdown = (path) => path.endsWith(".md") && statSync(path).isFile();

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

export function checkMirageDocs(rootDir = DEFAULT_ROOT) {
  const mirageDir = join(rootDir, "mirage");
  const setupPath = join(mirageDir, "skills", "setup-mirage", "SKILL.md");

  const skills = names(join(mirageDir, "skills"), isSkill);
  const principles = skills.filter((name) => name.startsWith("principle-"));
  const commands = skills.filter((name) => !name.startsWith("principle-"));
  const playbooks = names(join(mirageDir, "skills", "mirage-mode", "playbooks"), isMarkdown).map((name) => name.slice(0, -3));
  const agents = names(join(mirageDir, "agents"), isMarkdown).map((name) => name.slice(0, -3));
  const teamKit = ["deslop", "control-cli", "control-ui"];
  const docs = ["README.md", ...names(join(mirageDir, GUIDE), isMarkdown).map((name) => `${GUIDE}/${name}`)];
  const text = new Map(docs.map((doc) => [doc, readFileSync(join(mirageDir, doc), "utf8")]));
  const setup = existsSync(setupPath) ? readFileSync(setupPath, "utf8") : "";

  const problems = [];
  const lineOf = (doc, index) => text.get(doc).slice(0, index).split("\n").length;
  const fail = (doc, index, message) => problems.push(`${doc}:${lineOf(doc, index)} ${message}`);

  const expected = {
    skills: [skills.length, commands.length],
    principles: [principles.length],
    playbooks: [playbooks.length],
    agents: [agents.length],
  };
  const named = new Map(docs.map((doc) => [doc, new Set()]));
  let slashes = 0;
  let links = 0;
  let rootLinks = 0;

  function checkLink(baseRoot, doc, href, { isPackage }) {
    const label = `${baseRoot}/${doc} links to ${href}`;
    if (URI_SCHEME.test(href)) {
      const rootAnchor = href.match(REPO_ROOT_ANCHOR);
      if (rootAnchor) {
        const rootReadme = join(rootDir, "README.md");
        if (!existsSync(rootReadme) || !anchors(rootReadme).has(rootAnchor[1])) {
          problems.push(`${label}: missing heading`);
        }
        return;
      }
      const repoLink = href.match(REPO_PATH_LINK);
      if (repoLink) {
        const repoPath = posix.normalize(repoLink[2]).replace(/\/$/, "");
        const repoAnchor = repoLink[3];
        if (isPackage && PACKAGE_PATH.test(repoPath)) {
          problems.push(`${label}: use a package-relative link`);
          return;
        }
        const file = join(rootDir, repoPath);
        if (repoPath === ".." || repoPath.startsWith("../") || !existsSync(file)) {
          problems.push(`${label}: missing repository target`);
        } else if (repoAnchor && repoPath.endsWith(".md") && !anchors(file).has(repoAnchor)) {
          problems.push(`${label}: missing heading`);
        }
      }
      return;
    }

    const [target, anchor] = href.split("#");
    const path = target ? posix.normalize(posix.join(posix.dirname(doc), target)).replace(/\/$/, "") : doc;
    const file = join(baseRoot, path);
    if (path === ".." || path.startsWith("../") || !existsSync(file)) {
      problems.push(`${label}: ${isPackage ? "missing package target" : "missing repository target"}`);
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
    const root = join(rootDir, dir);
    if (!existsSync(root)) continue;
    for (const doc of readdirSync(root, { recursive: true })) {
      if (!doc.endsWith(".md") || doc.split("/").includes("node_modules")) continue;
      const body = readFileSync(join(root, doc), "utf8");
      for (const [, href] of body.matchAll(LINK)) {
        if (href === "URL" && doc.endsWith("/references/pull_request_template.md")) continue;
        links++;
        checkLink(root, doc, href, { isPackage: true });
      }
    }
  }

  const repoDocs = [
    ...ROOT_DOCS.filter((doc) => existsSync(join(rootDir, doc))),
    ...names(join(rootDir, "docs"), isMarkdown).map((name) => `docs/${name}`),
  ];
  for (const doc of repoDocs) {
    const body = readFileSync(join(rootDir, doc), "utf8");
    for (const [, href] of body.matchAll(LINK)) {
      rootLinks++;
      checkLink(rootDir, doc, href, { isPackage: false });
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

  return {
    skills,
    commands,
    principles,
    playbooks,
    agents,
    docs,
    repoDocs,
    slashes,
    links,
    rootLinks,
    inDocs,
    unnamed,
    problems,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = checkMirageDocs();
  console.log(
    `tree: ${result.skills.length} skills (${result.commands.length} commands, ${result.principles.length} principles), ` +
      `${result.playbooks.length} playbooks, ${result.agents.length} agents`,
  );
  console.log(
    `docs: ${result.docs.length} package files, ${result.repoDocs.length} repo files, ${result.slashes} slash mentions, ` +
      `${result.links} package links, ${result.rootLinks} repo links, ` +
      `${result.commands.filter((name) => result.inDocs.has(name)).length} of ${result.commands.length} commands named, ` +
      `${result.commands.length - result.unnamed.length} of ${result.commands.length} in the guide`,
  );
  if (result.unnamed.length > 0) console.log(`note: the guide never names ${result.unnamed.map((name) => `/${name}`).join(", ")}`);
  for (const problem of result.problems) console.log(`FAIL ${problem}`);
  console.log(`${result.problems.length} problems`);
  if (result.problems.length > 0) process.exit(1);
}
