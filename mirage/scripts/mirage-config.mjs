#!/usr/bin/env node

import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_CONFIG_PATH = ".mirage/config.toml";
const STATE_REL_PATH = ".mirage/state.json";
const MAX_SIGNALS = 200;
const ALLOWED_MODES = new Set(["read", "create"]);
const VALID_FORGE_PROVIDERS = new Set(["github", "gitlab", "none"]);
const VALID_MERGE_METHODS = new Set(["merge", "squash", "rebase", "any"]);
const VALID_FORGE_PROFILES = new Set(["solo", "team"]);
const VALID_HOOKS_TOOLS = new Set(["hk", "lefthook", "husky", "pre-commit", "native", "none"]);
const VALID_RETRO_SOURCES = new Set(["git-history", "ci-failures", "session-transcripts"]);
const VALID_RETRO_LAYERS = new Set(["linter", "hooks", "skills", "agents-md"]);
const KEY_RE = /^[A-Za-z0-9_-]+$/;
const INT_RE = /^-?(?:0|[1-9]\d*)$/;

const SECTION_SCHEMAS = {
  specs: {
    dir: "relpath",
    language: "string",
    pattern: "string",
  },
  verification: {
    check: "string",
    test: "string",
    lint: "string",
    typecheck: "string",
    ci: "string",
    skills: "relpath_array",
  },
  git: {
    default_branch: "string",
    draft_by_default: "boolean",
  },
  forge: {
    provider: "enum:provider",
    pr_template: "relpath",
    merge_method: "enum:merge_method",
    profile: "enum:profile",
  },
  dx: {
    hooks_tool: "enum:hooks_tool",
    linters: "string_array",
  },
  retro: {
    auto_detect_sources: "boolean",
    sources: "enum_array:retro_sources",
    layers: "enum_array:retro_layers",
    exclude_paths: "relpath_array",
  },
};

const ENUM_SETS = {
  provider: VALID_FORGE_PROVIDERS,
  merge_method: VALID_MERGE_METHODS,
  profile: VALID_FORGE_PROFILES,
  hooks_tool: VALID_HOOKS_TOOLS,
  retro_sources: VALID_RETRO_SOURCES,
  retro_layers: VALID_RETRO_LAYERS,
};

const DEFAULT_CONFIG = {
  version: 1,
  specs: {
    dir: "docs/specs",
    language: "en",
    pattern: "YYYY/MM/YYYY-MM-DD-subject.md",
  },
  verification: {
    skills: [],
  },
  git: {
    draft_by_default: true,
  },
  forge: {
    pr_template: ".github/pull_request_template.md",
    merge_method: "any",
    profile: "solo",
  },
  dx: {
    linters: [],
  },
  retro: {
    auto_detect_sources: true,
    sources: ["git-history", "ci-failures", "session-transcripts"],
    layers: ["linter", "hooks", "skills", "agents-md"],
    exclude_paths: [],
  },
};

class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

function sha256Buffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isInsideRoot(canonicalRoot, candidateRealPath) {
  return candidateRealPath === canonicalRoot || candidateRealPath.startsWith(canonicalRoot + sep);
}

function validateRelativePathSyntax(relPath) {
  if (typeof relPath !== "string" || relPath.length === 0) {
    return "Path must be a non-empty relative path";
  }
  if (relPath.includes("\0")) {
    return `Path contains NUL byte: ${relPath}`;
  }
  if (relPath.includes("\\")) {
    return `Backslashes forbidden in relative path: ${relPath}`;
  }
  if (relPath.startsWith("/")) {
    return `Absolute path forbidden: ${relPath}`;
  }
  if (relPath.endsWith("/")) {
    return `Trailing slash forbidden: ${relPath}`;
  }
  for (const seg of relPath.split("/")) {
    if (seg.length === 0) return `Empty path segment forbidden: ${relPath}`;
    if (seg === "." || seg === "..") return `Dot traversal segment forbidden: ${relPath}`;
  }
  return null;
}

export function checkConfinedPath(root, relPath, mode = "read") {
  if (!ALLOWED_MODES.has(mode)) {
    throw new UsageError(`Invalid mode: ${String(mode)}`);
  }
  const syntaxError = validateRelativePathSyntax(relPath);
  if (syntaxError) {
    return { ok: false, path: relPath, reason: syntaxError };
  }

  let canonicalRoot;
  try {
    const rootStat = lstatSync(root);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      return { ok: false, path: relPath, reason: "Repository root must be a non-symlink directory" };
    }
    canonicalRoot = realpathSync(root);
  } catch (err) {
    return { ok: false, path: relPath, reason: `Unreadable repository root: ${err.code || err.message}` };
  }

  const segments = relPath.split("/");
  const candidateResolved = resolve(canonicalRoot, ...segments);
  if (!isInsideRoot(canonicalRoot, candidateResolved)) {
    return { ok: false, path: relPath, reason: `Path escapes repository root: ${relPath}` };
  }

  let current = canonicalRoot;
  let allParentsExist = true;
  for (let i = 0; i < segments.length - 1; i++) {
    current = join(current, segments[i]);
    let st;
    try {
      st = lstatSync(current);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        if (mode === "read") {
          return { ok: false, path: relPath, reason: `Missing parent directory: ${segments.slice(0, i + 1).join("/")}` };
        }
        allParentsExist = false;
        break;
      }
      return { ok: false, path: relPath, reason: `Unreadable parent directory: ${segments.slice(0, i + 1).join("/")}` };
    }
    if (st.isSymbolicLink()) {
      return { ok: false, path: relPath, reason: `Symlink parent directory forbidden: ${segments.slice(0, i + 1).join("/")}` };
    }
    if (!st.isDirectory()) {
      return { ok: false, path: relPath, reason: `Non-directory parent component: ${segments.slice(0, i + 1).join("/")}` };
    }
    let realParent;
    try {
      realParent = realpathSync(current);
    } catch {
      return { ok: false, path: relPath, reason: `Unable to resolve parent directory: ${segments.slice(0, i + 1).join("/")}` };
    }
    if (!isInsideRoot(canonicalRoot, realParent)) {
      return { ok: false, path: relPath, reason: `Parent directory resolves outside repository root: ${segments.slice(0, i + 1).join("/")}` };
    }
  }

  if (!allParentsExist) {
    return { ok: true, path: relPath, exists: false, resolvedPath: candidateResolved, canonicalRoot };
  }

  let st;
  try {
    st = lstatSync(candidateResolved);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      if (mode === "read") {
        return { ok: false, path: relPath, exists: false, reason: `Target file does not exist: ${relPath}` };
      }
      return { ok: true, path: relPath, exists: false, resolvedPath: candidateResolved, canonicalRoot };
    }
    return { ok: false, path: relPath, reason: `Unreadable target path: ${relPath}` };
  }

  if (st.isSymbolicLink()) {
    return { ok: false, path: relPath, reason: `Symlink destination forbidden: ${relPath}` };
  }
  if (!st.isFile()) {
    return { ok: false, path: relPath, reason: `Non-regular destination file forbidden: ${relPath}` };
  }
  if (st.nlink > 1) {
    return { ok: false, path: relPath, reason: `Multi-hard-link file forbidden (nlink=${st.nlink}): ${relPath}` };
  }
  let realTarget;
  try {
    realTarget = realpathSync(candidateResolved);
  } catch {
    return { ok: false, path: relPath, reason: `Unable to resolve target file: ${relPath}` };
  }
  if (!isInsideRoot(canonicalRoot, realTarget)) {
    return { ok: false, path: relPath, reason: `Target file resolves outside repository root: ${relPath}` };
  }

  return { ok: true, path: relPath, exists: true, resolvedPath: candidateResolved, canonicalRoot, stat: st };
}

function checkStandaloneFile(filePath) {
  let st;
  try {
    st = lstatSync(filePath);
  } catch (err) {
    return { ok: false, reason: `Unreadable input file: ${err.code || err.message}` };
  }
  if (st.isSymbolicLink()) {
    return { ok: false, reason: "Symlink input file forbidden" };
  }
  if (!st.isFile()) {
    return { ok: false, reason: "Non-regular input file forbidden" };
  }
  if (st.nlink > 1) {
    return { ok: false, reason: `Multi-hard-link input file forbidden (nlink=${st.nlink})` };
  }
  return { ok: true, resolvedPath: realpathSync(filePath) };
}

function stripInlineComment(raw) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote === '"') {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        quote = null;
      }
      continue;
    }
    if (quote === "'") {
      if (ch === "'") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "#") {
      return raw.slice(0, i);
    }
  }
  return raw;
}

function parseQuotedString(input, start, lineNo) {
  const delim = input[start];
  if (delim === '"' && input.startsWith('"""', start)) {
    throw new Error(`Line ${lineNo}: multiline basic strings are not supported`);
  }
  if (delim === "'" && input.startsWith("'''", start)) {
    throw new Error(`Line ${lineNo}: multiline literal strings are not supported`);
  }
  if (delim === "'") {
    const end = input.indexOf("'", start + 1);
    if (end === -1) throw new Error(`Line ${lineNo}: unterminated literal string`);
    return { value: input.slice(start + 1, end), nextIndex: end + 1 };
  }
  let out = "";
  for (let i = start + 1; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      return { value: out, nextIndex: i + 1 };
    }
    if (ch === "\\") {
      const next = input[i + 1];
      if (next === undefined) throw new Error(`Line ${lineNo}: trailing escape sequence`);
      if (next === "\\") out += "\\";
      else if (next === '"') out += '"';
      else if (next === "n") out += "\n";
      else if (next === "t") out += "\t";
      else if (next === "r") out += "\r";
      else throw new Error(`Line ${lineNo}: unsupported escape sequence \\${next}`);
      i++;
      continue;
    }
    out += ch;
  }
  throw new Error(`Line ${lineNo}: unterminated basic string`);
}

function parseStringArray(text, lineNo) {
  const items = [];
  let i = 1;
  const skipWsAndComments = () => {
    while (i < text.length) {
      const ch = text[i];
      if (ch === " " || ch === "\t" || ch === "\n") {
        i++;
      } else if (ch === "#") {
        while (i < text.length && text[i] !== "\n") i++;
      } else {
        break;
      }
    }
  };
  skipWsAndComments();
  if (text[i] === "]") {
    return { value: items, nextIndex: i + 1 };
  }
  while (i < text.length) {
    skipWsAndComments();
    const ch = text[i];
    if (ch === "]") {
      return { value: items, nextIndex: i + 1 };
    }
    if (ch !== '"' && ch !== "'") {
      throw new Error(`Line ${lineNo}: arrays must contain only quoted strings`);
    }
    const parsed = parseQuotedString(text, i, lineNo);
    items.push(parsed.value);
    i = parsed.nextIndex;
    skipWsAndComments();
    if (text[i] === ",") {
      i++;
      skipWsAndComments();
      continue;
    }
    if (text[i] === "]") {
      return { value: items, nextIndex: i + 1 };
    }
    throw new Error(`Line ${lineNo}: expected ',' or ']' in array`);
  }
  throw new Error(`Line ${lineNo}: unterminated array`);
}

export function parseStrictToml(text) {
  if (typeof text !== "string") {
    throw new Error("TOML input must be a string");
  }
  if (text.includes("\r")) {
    throw new Error("CR line endings forbidden in TOML config");
  }

  const lines = text.split("\n");
  const root = Object.create(null);
  const seenTables = new Set();
  let currentTable = null;
  let currentTableName = "";

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNo = idx + 1;
    const uncommented = stripInlineComment(lines[idx]).trim();
    if (uncommented.length === 0) continue;

    if (uncommented.startsWith("[")) {
      if (uncommented.startsWith("[[")) {
        throw new Error(`Line ${lineNo}: array-of-tables syntax is not supported`);
      }
      if (!uncommented.endsWith("]")) {
        throw new Error(`Line ${lineNo}: malformed table header`);
      }
      const header = uncommented.slice(1, -1).trim();
      const parts = header.split(".").map((p) => p.trim());
      if (parts.length < 1 || parts.length > 2 || parts.some((p) => !KEY_RE.test(p))) {
        throw new Error(`Line ${lineNo}: invalid table header [${header}]`);
      }
      const canonical = parts.join(".");
      if (seenTables.has(canonical)) {
        throw new Error(`Line ${lineNo}: duplicate table [${canonical}]`);
      }
      seenTables.add(canonical);
      let cursor = root;
      for (const part of parts) {
        if (!Object.prototype.hasOwnProperty.call(cursor, part)) {
          cursor[part] = Object.create(null);
        } else if (!isPlainObject(cursor[part])) {
          throw new Error(`Line ${lineNo}: table [${canonical}] conflicts with existing key`);
        }
        cursor = cursor[part];
      }
      currentTable = cursor;
      currentTableName = canonical;
      continue;
    }

    const eqIndex = uncommented.indexOf("=");
    if (eqIndex <= 0) {
      throw new Error(`Line ${lineNo}: expected key = value assignment`);
    }
    const key = uncommented.slice(0, eqIndex).trim();
    if (!KEY_RE.test(key)) {
      throw new Error(`Line ${lineNo}: invalid key '${key}'`);
    }
    const target = currentTable ?? root;
    const qualifiedKey = currentTableName ? `${currentTableName}.${key}` : key;
    if (Object.prototype.hasOwnProperty.call(target, key)) {
      throw new Error(`Line ${lineNo}: duplicate key '${qualifiedKey}'`);
    }

    let rawVal = uncommented.slice(eqIndex + 1).trim();
    if (rawVal.length === 0) {
      throw new Error(`Line ${lineNo}: missing value for key '${qualifiedKey}'`);
    }

    let value;
    if (rawVal.startsWith("{")) {
      throw new Error(`Line ${lineNo}: inline tables are not supported`);
    } else if (rawVal.startsWith('"') || rawVal.startsWith("'")) {
      const parsed = parseQuotedString(rawVal, 0, lineNo);
      if (rawVal.slice(parsed.nextIndex).trim().length > 0) {
        throw new Error(`Line ${lineNo}: unexpected trailing characters after string`);
      }
      value = parsed.value;
    } else if (rawVal.startsWith("[")) {
      let acc = rawVal;
      let parsed = null;
      while (parsed === null) {
        try {
          parsed = parseStringArray(acc, lineNo);
        } catch (err) {
          if (String(err.message).includes("unterminated array") && idx + 1 < lines.length) {
            idx++;
            acc += "\n" + lines[idx];
          } else {
            throw err;
          }
        }
      }
      if (acc.slice(parsed.nextIndex).trim().length > 0) {
        throw new Error(`Line ${lineNo}: unexpected trailing characters after array`);
      }
      value = parsed.value;
    } else if (rawVal === "true") {
      value = true;
    } else if (rawVal === "false") {
      value = false;
    } else if (INT_RE.test(rawVal)) {
      const num = Number(rawVal);
      if (!Number.isSafeInteger(num)) {
        throw new Error(`Line ${lineNo}: integer out of safe range for '${qualifiedKey}'`);
      }
      value = num;
    } else {
      throw new Error(`Line ${lineNo}: unsupported value syntax for '${qualifiedKey}': ${rawVal}`);
    }

    target[key] = value;
  }

  return toPlain(root);
}

function toPlain(obj) {
  const out = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    out[key] = val && typeof val === "object" && !Array.isArray(val) ? toPlain(val) : val;
  }
  return out;
}

export function validateConfigObject(parsed) {
  const errors = [];
  if (!isPlainObject(parsed)) {
    return { ok: false, errors: ["Config root must be a table"] };
  }

  for (const key of Object.keys(parsed)) {
    if (key === "version") {
      if (parsed.version !== 1) {
        errors.push(`Unsupported config version: ${JSON.stringify(parsed.version)} (expected 1)`);
      }
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(SECTION_SCHEMAS, key)) {
      errors.push(`Unknown top-level key or table: ${key}`);
      continue;
    }
    const section = parsed[key];
    if (!isPlainObject(section)) {
      errors.push(`Section [${key}] must be a table`);
      continue;
    }
    const schema = SECTION_SCHEMAS[key];
    for (const subKey of Object.keys(section)) {
      if (!Object.prototype.hasOwnProperty.call(schema, subKey)) {
        errors.push(`Unknown key [${key}].${subKey}`);
        continue;
      }
      const rule = schema[subKey];
      const val = section[subKey];
      if (rule === "string") {
        if (typeof val !== "string" || val.trim().length === 0) {
          errors.push(`[${key}].${subKey} must be a non-empty string`);
        }
      } else if (rule === "relpath") {
        const err = validateRelativePathSyntax(val);
        if (err) errors.push(`[${key}].${subKey}: ${err}`);
      } else if (rule === "boolean") {
        if (typeof val !== "boolean") {
          errors.push(`[${key}].${subKey} must be a boolean`);
        }
      } else if (rule === "string_array") {
        if (!Array.isArray(val) || val.some((item) => typeof item !== "string" || item.trim().length === 0)) {
          errors.push(`[${key}].${subKey} must be an array of non-empty strings`);
        }
      } else if (rule === "relpath_array") {
        if (!Array.isArray(val)) {
          errors.push(`[${key}].${subKey} must be an array of relative paths`);
        } else {
          for (const item of val) {
            const err = validateRelativePathSyntax(item);
            if (err) errors.push(`[${key}].${subKey}: ${err}`);
          }
        }
      } else if (rule.startsWith("enum:")) {
        const enumSet = ENUM_SETS[rule.slice(5)];
        if (typeof val !== "string" || !enumSet.has(val)) {
          errors.push(`[${key}].${subKey} must be one of: ${[...enumSet].join(", ")}`);
        }
      } else if (rule.startsWith("enum_array:")) {
        const enumSet = ENUM_SETS[rule.slice(11)];
        if (!Array.isArray(val) || val.some((item) => typeof item !== "string" || !enumSet.has(item))) {
          errors.push(`[${key}].${subKey} entries must be in: ${[...enumSet].join(", ")}`);
        }
      }
    }
  }

  if (!Object.prototype.hasOwnProperty.call(parsed, "version")) {
    errors.push("Missing required top-level key: version");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const normalized = {
    version: parsed.version,
    specs: { ...DEFAULT_CONFIG.specs, ...(parsed.specs ?? {}) },
    verification: { ...DEFAULT_CONFIG.verification, ...(parsed.verification ?? {}) },
    git: { ...DEFAULT_CONFIG.git, ...(parsed.git ?? {}) },
    forge: { ...DEFAULT_CONFIG.forge, ...(parsed.forge ?? {}) },
    dx: { ...DEFAULT_CONFIG.dx, ...(parsed.dx ?? {}) },
    retro: { ...DEFAULT_CONFIG.retro, ...(parsed.retro ?? {}) },
  };
  return { ok: true, config: normalized, errors: [] };
}

function matchesGitignorePattern(rawPattern, relPath) {
  let line = rawPattern.trim();
  if (!line || line.startsWith("#")) return null;
  const negated = line.startsWith("!");
  if (negated) line = line.slice(1);
  if (!line) return null;
  const normalized = line.replace(/^\//, "");
  const isMatch =
    normalized === relPath ||
    (normalized.endsWith("/") && relPath.startsWith(normalized)) ||
    normalized === ".mirage" ||
    normalized === ".mirage/" ||
    (normalized.includes("*") &&
      new RegExp(
        "^" + normalized.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*") + "$",
      ).test(relPath));
  return isMatch ? !negated : null;
}

export function isStateGitignored(root) {
  let ignored = false;
  let matchedFile = null;
  const checks = [
    { file: ".gitignore", rel: ".mirage/state.json" },
    { file: ".mirage/.gitignore", rel: "state.json" },
  ];
  for (const { file, rel } of checks) {
    const check = checkConfinedPath(root, file, "read");
    if (!check.ok || !check.exists) continue;
    const content = readFileSync(check.resolvedPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const result = matchesGitignorePattern(rawLine, rel);
      if (result !== null) {
        ignored = result;
        matchedFile = file;
      }
    }
  }
  return {
    gitignored: ignored,
    matchedFile,
    note: "Checked root .gitignore and .mirage/.gitignore without invoking git; complex negations or .git/info/exclude are outside this check.",
  };
}

export function validateConfig({ root, configPath = DEFAULT_CONFIG_PATH }) {
  const pathCheck = checkConfinedPath(root, configPath, "read");
  if (!pathCheck.ok) {
    return { ok: false, command: "validate", configPath, errors: [pathCheck.reason] };
  }
  const raw = readFileSync(pathCheck.resolvedPath);
  const sha256 = sha256Buffer(raw);
  let parsed;
  try {
    parsed = parseStrictToml(raw.toString("utf8"));
  } catch (err) {
    return { ok: false, command: "validate", configPath, sha256, errors: [err.message] };
  }
  const schemaResult = validateConfigObject(parsed);
  const stateIgnore = isStateGitignored(root);
  if (!schemaResult.ok) {
    return {
      ok: false,
      command: "validate",
      configPath,
      sha256,
      stateGitignored: stateIgnore.gitignored,
      errors: schemaResult.errors,
    };
  }
  return {
    ok: true,
    command: "validate",
    configPath,
    sha256,
    stateGitignored: stateIgnore.gitignored,
    config: schemaResult.config,
    errors: [],
  };
}

function findVerifySkills(root) {
  const skillsDir = ".agents/skills";
  const skillsRoot = join(root, skillsDir);
  if (!existsSync(skillsRoot)) return [];
  try {
    if (lstatSync(skillsRoot).isSymbolicLink() || !lstatSync(skillsRoot).isDirectory()) return [];
    const results = [];
    for (const entry of readdirSync(skillsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory() || !entry.name.startsWith("verify-")) continue;
      const skillRel = `${skillsDir}/${entry.name}/SKILL.md`;
      const check = checkConfinedPath(root, skillRel, "read");
      if (check.ok && check.exists) results.push(skillRel);
    }
    return results;
  } catch {
    return [];
  }
}

function detectDxTools(root) {
  const candidates = [
    ["hk", ["hk.pkl"]],
    ["lefthook", ["lefthook.yml", "lefthook.yaml", ".lefthook.yml"]],
    ["husky", [".husky/pre-commit", ".husky/commit-msg"]],
    ["pre-commit", [".pre-commit-config.yaml"]],
    ["native", [".githooks/commit-msg", ".githooks/pre-push", ".githooks/pre-commit"]],
  ];
  const detected = [];
  for (const [tool, files] of candidates) {
    for (const file of files) {
      const check = checkConfinedPath(root, file, "read");
      if (check.ok && check.exists) {
        detected.push({ tool, marker: file });
        break;
      }
    }
  }
  return detected;
}

export function inspectRepo({ root, configPath = DEFAULT_CONFIG_PATH }) {
  const rootCheck = lstatSync(root);
  if (rootCheck.isSymbolicLink() || !rootCheck.isDirectory()) {
    return { ok: false, command: "inspect", errors: ["Repository root must be a non-symlink directory"] };
  }
  const canonicalRoot = realpathSync(root);

  const keyFiles = {};
  for (const rel of ["AGENTS.md", "CLAUDE.md", ".github/pull_request_template.md", configPath, STATE_REL_PATH]) {
    const check = checkConfinedPath(canonicalRoot, rel, "read");
    keyFiles[rel] = check.ok && check.exists;
  }

  let specsDirPresent = false;
  const specsCandidate = join(canonicalRoot, "docs", "specs");
  if (existsSync(specsCandidate)) {
    try {
      const st = lstatSync(specsCandidate);
      specsDirPresent = !st.isSymbolicLink() && st.isDirectory();
    } catch {
      specsDirPresent = false;
    }
  }

  const configResult = keyFiles[configPath]
    ? validateConfig({ root: canonicalRoot, configPath })
    : { ok: false, command: "validate", configPath, errors: ["Config file not present"] };

  return {
    ok: true,
    command: "inspect",
    configPath,
    configPresent: keyFiles[configPath],
    configValid: configResult.ok,
    configErrors: configResult.ok ? [] : configResult.errors,
    files: {
      ...keyFiles,
      "docs/specs": specsDirPresent,
    },
    verificationSkills: findVerifySkills(canonicalRoot),
    dxTools: detectDxTools(canonicalRoot),
    stateGitignored: isStateGitignored(canonicalRoot),
  };
}

function validateStateObject(state) {
  if (!isPlainObject(state)) return "State must be a JSON object";
  if (state.schemaVersion !== 1) return "State schemaVersion must be 1";
  if (!isPlainObject(state.detectedSources)) return "State detectedSources must be an object";
  if (!isPlainObject(state.retroCursor)) return "State retroCursor must be an object";
  if (!Array.isArray(state.signals)) return "State signals must be an array";
  if (state.signals.length > MAX_SIGNALS) return `State signals exceeds maximum of ${MAX_SIGNALS}`;
  return null;
}

export function readState({ root }) {
  const check = checkConfinedPath(root, STATE_REL_PATH, "create");
  if (!check.ok) {
    return { ok: false, command: "state-read", statePath: STATE_REL_PATH, error: check.reason };
  }
  if (!check.exists) {
    return { ok: true, command: "state-read", statePath: STATE_REL_PATH, exists: false, state: null };
  }
  try {
    const raw = readFileSync(check.resolvedPath);
    const parsed = JSON.parse(raw.toString("utf8"));
    return {
      ok: true,
      command: "state-read",
      statePath: STATE_REL_PATH,
      exists: true,
      sha256: sha256Buffer(raw),
      state: parsed,
    };
  } catch (err) {
    return { ok: false, command: "state-read", statePath: STATE_REL_PATH, error: err.message };
  }
}

export function updateState({ root, state }) {
  const schemaError = validateStateObject(state);
  if (schemaError) {
    return { ok: false, command: "state-update", statePath: STATE_REL_PATH, error: schemaError };
  }
  const check = checkConfinedPath(root, STATE_REL_PATH, "create");
  if (!check.ok) {
    return { ok: false, command: "state-update", statePath: STATE_REL_PATH, error: check.reason };
  }
  const mirageDir = join(check.canonicalRoot, ".mirage");
  if (existsSync(mirageDir)) {
    const dirStat = lstatSync(mirageDir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      return { ok: false, command: "state-update", statePath: STATE_REL_PATH, error: ".mirage must be a non-symlink directory" };
    }
  } else {
    mkdirSync(mirageDir, { recursive: true });
  }

  const payload = JSON.stringify(state, null, 2) + "\n";
  const tmpName = `.state-${process.pid}-${randomBytes(6).toString("hex")}.tmp`;
  const tmpPath = join(mirageDir, tmpName);
  try {
    writeFileSync(tmpPath, payload, { encoding: "utf8", flag: "wx" });
    renameSync(tmpPath, check.resolvedPath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      void 0;
    }
    return { ok: false, command: "state-update", statePath: STATE_REL_PATH, error: err.message };
  }

  const ignoreInfo = isStateGitignored(check.canonicalRoot);
  return {
    ok: true,
    command: "state-update",
    statePath: STATE_REL_PATH,
    gitignored: ignoreInfo.gitignored,
    signalCount: state.signals.length,
    sha256: sha256Buffer(Buffer.from(payload, "utf8")),
  };
}

function parseFlags(args, spec) {
  const values = {};
  for (const key of Object.keys(spec)) values[key] = null;
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (!Object.prototype.hasOwnProperty.call(spec, token)) {
      throw new UsageError(`Unknown flag: ${token}`);
    }
    const val = args[i + 1];
    if (val === undefined || (val.startsWith("--") && val !== "-")) {
      throw new UsageError(`Missing value for flag: ${token}`);
    }
    if (values[token] !== null) {
      throw new UsageError(`Duplicate flag: ${token}`);
    }
    values[token] = val;
    i++;
  }
  for (const [key, def] of Object.entries(spec)) {
    if (def.required && values[key] === null) {
      throw new UsageError(`Missing required flag: ${key}`);
    }
  }
  return values;
}

export function runCli(argv) {
  const [subcommand, ...rest] = argv;
  if (!subcommand) {
    return {
      exitCode: 2,
      result: { ok: false, command: null, error: "Missing subcommand (expected validate, inspect, state-read, or state-update)" },
    };
  }
  try {
    if (subcommand === "validate") {
      const flags = parseFlags(rest, { "--root": { required: true }, "--config": {} });
      const result = validateConfig({ root: flags["--root"], configPath: flags["--config"] ?? DEFAULT_CONFIG_PATH });
      return { exitCode: result.ok ? 0 : 1, result };
    }
    if (subcommand === "inspect") {
      const flags = parseFlags(rest, { "--root": { required: true }, "--config": {} });
      const result = inspectRepo({ root: flags["--root"], configPath: flags["--config"] ?? DEFAULT_CONFIG_PATH });
      return { exitCode: result.ok ? 0 : 1, result };
    }
    if (subcommand === "state-read") {
      const flags = parseFlags(rest, { "--root": { required: true } });
      const result = readState({ root: flags["--root"] });
      return { exitCode: result.ok ? 0 : 1, result };
    }
    if (subcommand === "state-update") {
      const flags = parseFlags(rest, { "--root": { required: true }, "--input": { required: true } });
      let raw;
      if (flags["--input"] === "-") {
        raw = readFileSync(0, "utf8");
      } else {
        const inputCheck = checkStandaloneFile(flags["--input"]);
        if (!inputCheck.ok) {
          return { exitCode: 1, result: { ok: false, command: "state-update", error: inputCheck.reason } };
        }
        raw = readFileSync(inputCheck.resolvedPath, "utf8");
      }
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        return { exitCode: 1, result: { ok: false, command: "state-update", error: `Invalid JSON input: ${err.message}` } };
      }
      const result = updateState({ root: flags["--root"], state: parsed });
      return { exitCode: result.ok ? 0 : 1, result };
    }
    return { exitCode: 2, result: { ok: false, command: subcommand, error: `Unknown subcommand: ${subcommand}` } };
  } catch (err) {
    if (err instanceof UsageError) {
      return { exitCode: 2, result: { ok: false, command: subcommand, error: err.message } };
    }
    return { exitCode: 1, result: { ok: false, command: subcommand, error: err instanceof Error ? err.message : String(err) } };
  }
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  }
}

if (isDirectExecution()) {
  const { exitCode, result } = runCli(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exit(exitCode);
}
