#!/usr/bin/env node

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import GithubSlugger from "github-slugger";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const URI_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const REPO_ROOT_ANCHOR = /^https:\/\/github\.com\/Acrazie\/mirage\/?#(.+)$/i;
const REPO_PATH_LINK = /^https:\/\/github\.com\/Acrazie\/mirage\/(blob|tree)\/[^/]+\/([^#]+?)(?:#(.+))?$/i;
const PACKAGE_PATH = /^mirage(\/|$)/i;
const ROOT_DOCS = ["README.md", "AGENTS.md", "CONTRIBUTING.md", "SECURITY.md", "tests/scenarios.md"];

function names(dir, keep) {
  return existsSync(dir) ? readdirSync(dir).filter((name) => keep(join(dir, name))).sort() : [];
}
const isSkill = (p) => existsSync(join(p, "SKILL.md"));
const isMarkdown = (p) => p.endsWith(".md") && statSync(p).isFile();

function markdownFacts(body) {
  const links = [];
  const anchors = new Set();
  const slugger = new GithubSlugger();
  Bun.markdown.render(body, {
    heading: (text) => { anchors.add(slugger.slug(text.trim())); },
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
  function anchors(p) {
    if (!anchorCache.has(p)) anchorCache.set(p, markdownFacts(readFileSync(p, "utf8")).anchors);
    return anchorCache.get(p);
  }
  function linkRecord(entries, doc, href, target) {
    const source = relative(rootDir, doc).replaceAll("\\", "/");
    const rel = relative(rootDir, target).replaceAll("\\", "/");
    return entries.find((entry) => entry.source === source && entry.link === href && entry.target === rel);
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
  const skills = names(join(mirageDir, "skills"), isSkill);
  const procedures = names(join(mirageDir, "procedures"), isMarkdown);
  const references = names(join(mirageDir, "references"), isMarkdown);
  const roles = names(join(mirageDir, "roles"), isMarkdown);

  const problems = [];
  let packageFiles = 0;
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

    const [target, anchor] = href.split("#");
    const relPath = target ? posix.normalize(posix.join(posix.dirname(doc), target)).replace(/\/$/, "") : doc;
    const file = join(baseRoot, relPath);
    if (isPackage && (target.startsWith("/") || relPath === ".." || relPath.startsWith("../") ||
        (existsSync(file) && /^\.\.(?:\/|$)/u.test(relative(realpathSync(baseRoot), realpathSync(file)))))) {
      problems.push(`${label}: escapes package root`);
    } else if (target.startsWith("/") || relPath === ".." || relPath.startsWith("../") || !existsSync(file)) {
      if (missingAllowed(join(baseRoot, doc), literal, file)) return;
      problems.push(`${label}: ${isPackage ? "missing package target" : "missing repository target"}`);
    } else if (anchor && relPath.endsWith(".md") && !anchors(file).has(anchor)) {
      problems.push(`${label}: missing heading`);
    } else {
      notePresentProjection(join(baseRoot, doc), literal, file);
    }
  }

  if (existsSync(mirageDir)) {
    for (const doc of readdirSync(mirageDir, { recursive: true })) {
      if (!doc.endsWith(".md") || doc.split("/").includes("node_modules")) continue;
      packageFiles++;
      const body = readFileSync(join(mirageDir, doc), "utf8");
      for (const href of markdownFacts(body).links) {
        if (href === "URL" && /(?:^|\/)references\/pull[-_]request[-_]template\.md$/u.test(doc)) continue;
        links++;
        checkLink(mirageDir, doc, href, { isPackage: true });
      }
    }
  }

  const repoDocs = [
    ...ROOT_DOCS.filter((doc) => existsSync(join(rootDir, doc))),
    ...names(join(rootDir, "docs"), isMarkdown).map((name) => `docs/${name}`),
    ...(existsSync(join(rootDir, "docs", "specs"))
      ? readdirSync(join(rootDir, "docs", "specs"), { recursive: true })
          .filter((entry) => entry.endsWith(".md"))
          .map((entry) => `docs/specs/${entry.replaceAll("\\", "/")}`)
          .sort()
      : []),
  ];

  for (const doc of repoDocs) {
    const body = readFileSync(join(rootDir, doc), "utf8");
    for (const href of markdownFacts(body).links) {
      rootLinks++;
      checkLink(rootDir, doc, href, { isPackage: false });
    }
  }

  for (const record of [...history.historical, ...history.projection]) {
    if (!consumed.has(record)) {
      problems.push(`Unused or invalid documentation link exception: ${record.source} -> ${record.link}`);
    }
  }

  return {
    problems,
    projected: [...projected].sort(),
    summary: [
      `tree: ${skills.length} skills, ${procedures.length} procedures, ${references.length} references, ${roles.length} roles`,
      `docs: ${packageFiles} package files, ${repoDocs.length} repo files, ${links} package links, ${rootLinks} repo links`,
    ],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const allowDaggerProjection = process.argv.includes("--dagger-projection");
  const { problems, projected, summary } = checkMirageDocs(DEFAULT_ROOT, { allowDaggerProjection });
  for (const line of summary) console.log(line);
  for (const line of projected) console.log(`PROJECTED ${line}`);
  for (const problem of problems) console.log(`FAIL ${problem}`);
  console.log(`${problems.length} problems`);
  if (problems.length > 0) process.exit(1);
}
