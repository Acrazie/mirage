#!/usr/bin/env node

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import GithubSlugger from "github-slugger";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GUIDE = "docs/guide";

const EXTERNAL = new Set(["add-plugin", "autopilot", "create-skill", "in-cloud", "loop", "plugin"]);
const RENAMED = new Map([["babysit", "autopilot"]]);

const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const CLAIM = /\b(?:(all|has|of|ships|the|with) )?(\d+|[a-z]+(?:-[a-z]+)?) (short )?(skills|principles|playbooks|agents)\b/gi;
const SLASH = /(?<=^|[\s`(|"'>])\/(?:mirage:)?([a-z][a-z0-9-]*)(?![\w/<-])/gm;
const AGENT = /subagent_type: "([^"]+)"/g;
const MODEL_ID = /\b(?:claude-[a-z]+|grok|gpt)-\d(?:[\w.-]*\w)?/g;
const MODEL_PROSE = /\b(opus|sonnet|grok) (\d+(?:\.\d+)?)\b/gi;
const URI_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const REPO_ROOT_ANCHOR = /^https:\/\/github\.com\/Acrazie\/mirage\/?#(.+)$/i;
const REPO_PATH_LINK = /^https:\/\/github\.com\/Acrazie\/mirage\/(blob|tree)\/[^/]+\/([^#]+?)(?:#(.+))?$/i;
const PACKAGE_PATH = /^(mirage|mirage-v2|harness\/mirage)(\/|$)/i;
const ROOT_DOCS = ["README.md", "AGENTS.md", "CONTRIBUTING.md", "SECURITY.md", "tests/scenarios.md"];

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

function markdownFacts(body) {
  const links = [];
  const anchors = new Set();
  const slugger = new GithubSlugger();
  Bun.markdown.render(body, {
    heading: text => { anchors.add(slugger.slug(text.trim())); },
    link: (text, { href }) => { links.push(href); return text; },
    image: (text, { src }) => { links.push(src); return text; },
  });
  return { links, anchors };
}

export function checkMirageDocs(rootDir = DEFAULT_ROOT, { allowDaggerProjection = false } = {}) {
  const historyPath = join(rootDir, "scripts", "documentation-link-context.json");
  const history = existsSync(historyPath) ? JSON.parse(readFileSync(historyPath, "utf8")) : { historical: [], projection: [] };
  const reduced = allowDaggerProjection && !existsSync(join(rootDir, ".dagger"));
  const projected = new Set();
  const consumed = new Set();
  const anchorCache = new Map();
  function anchors(path) {
    if (!anchorCache.has(path)) anchorCache.set(path, markdownFacts(readFileSync(path, "utf8")).anchors);
    return anchorCache.get(path);
  }
  function linkRecord(entries, doc, href, target) {
    const source = relative(rootDir, doc).replaceAll("\\", "/");
    const rel = relative(rootDir, target).replaceAll("\\", "/");
    return entries.find(entry => entry.source === source && entry.link === href && entry.target === rel);
  }
  function missingAllowed(doc, href, target) {
    const record = linkRecord(history.historical, doc, href, target);
    if (record && /^docs\/specs\/\d{4}\/\d{2}\/[^/]+\.md$/u.test(record.source) &&
        /^(?!0+$)[a-f0-9]{40}$/u.test(record.revision) && /^(?!0+$)[a-f0-9]{64}$/u.test(record.sha256) &&
        createHash("sha256").update(readFileSync(doc)).digest("hex") === record.sourceSha256) {
      consumed.add(record);
      return true;
    }
    const projectionRecord = linkRecord(history.projection, doc, href, target);
    if (reduced && projectionRecord?.target.startsWith(".dagger/")) {
      consumed.add(projectionRecord);
      projected.add(`${projectionRecord.source} -> ${href}`);
      return true;
    }
    return false;
  }
  function notePresentProjection(doc, href, target) {
    const record = linkRecord(history.projection, doc, href, target);
    if (record?.target.startsWith(".dagger/")) consumed.add(record);
  }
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

  function checkLink(baseRoot, doc, literal, { isPackage }) {
    let href = literal;
    try { href = decodeURI(href); } catch {
      problems.push(`${doc} links to ${href}: invalid encoding`);
      return;
    }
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
          if (missingAllowed(join(baseRoot, doc), literal, file)) return;
          problems.push(`${label}: missing repository target`);
        } else if (repoAnchor && repoPath.endsWith(".md") && !anchors(file).has(repoAnchor)) {
          problems.push(`${label}: missing heading`);
        } else {
          notePresentProjection(join(baseRoot, doc), literal, file);
        }
      }
      return;
    }

    const [target, rawAnchor] = href.split("#");
    const anchor = rawAnchor;
    const path = target ? posix.normalize(posix.join(posix.dirname(doc), target)).replace(/\/$/, "") : doc;
    const file = join(baseRoot, path);
    if (isPackage && (target.startsWith("/") || path === ".." || path.startsWith("../") ||
        (existsSync(file) && /^\.\.(?:\/|$)/u.test(relative(realpathSync(baseRoot), realpathSync(file)))))) {
      problems.push(`${label}: escapes package root`);
    } else if (target.startsWith("/") || path === ".." || path.startsWith("../") || !existsSync(file)) {
      if (missingAllowed(join(baseRoot, doc), literal, file)) return;
      problems.push(`${label}: ${isPackage ? "missing package target" : "missing repository target"}`);
    } else if (anchor && path.endsWith(".md") && !anchors(file).has(anchor)) {
      problems.push(`${label}: missing heading`);
    } else {
      notePresentProjection(join(baseRoot, doc), literal, file);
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
    for (const href of markdownFacts(body).links) {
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

  for (const dir of ["mirage", "mirage-v2", "harness/mirage/claude-code", "harness/mirage/codex", "harness/mirage/antigravity"]) {
    const root = join(rootDir, dir);
    if (!existsSync(root)) continue;
    for (const doc of readdirSync(root, { recursive: true })) {
      if (!doc.endsWith(".md") || doc.split("/").includes("node_modules")) continue;
      const body = readFileSync(join(root, doc), "utf8");
      for (const href of markdownFacts(body).links) {
        if (href === "URL" && /(?:^|\/)references\/pull[-_]request[-_]template\.md$/u.test(doc)) continue;
        links++;
        checkLink(root, doc, href, { isPackage: true });
      }
    }
  }

  const repoDocs = [
    ...ROOT_DOCS.filter((doc) => existsSync(join(rootDir, doc))),
    ...names(join(rootDir, "docs"), isMarkdown).map((name) => `docs/${name}`),
    ...(existsSync(join(rootDir, "docs/specs")) ? readdirSync(join(rootDir, "docs/specs"), { recursive: true })
      .filter(name => isMarkdown(join(rootDir, "docs/specs", name))).map(name => `docs/specs/${name}`) : []),
  ];
  for (const doc of repoDocs) {
    const body = readFileSync(join(rootDir, doc), "utf8");
    for (const href of markdownFacts(body).links) {
      rootLinks++;
      checkLink(rootDir, doc, href, { isPackage: false });
    }
  }

  for (const record of [...history.historical, ...history.projection]) {
    if (!consumed.has(record)) problems.push(`Unused or invalid documentation link exception: ${record.source} -> ${record.link}`);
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
    projected: [...projected],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = checkMirageDocs(DEFAULT_ROOT, { allowDaggerProjection: process.argv.includes("--dagger-projection") });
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
  for (const link of result.projected) console.log(`PROJECTED ${link}`);
  console.log(`${result.problems.length} problems`);
  if (result.problems.length > 0) process.exit(1);
}
