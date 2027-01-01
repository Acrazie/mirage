import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

type Scope = "root" | "all";

interface CheckOptions {
  rootDir: string;
  scope: Scope;
  guardDaggerDevelop: boolean;
  daggerBin: string;
}

const ROOT_REQUIRED_FILES = ["package.json", "bun.lock", "bunfig.toml"] as const;
const DAGGER_REQUIRED_FILES = ["package.json", "bun.lock"] as const;
const FORBIDDEN_LOCKFILES = [
  "bun.lockb",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
] as const;
const DEP_SECTIONS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;
const DAGGER_TRACKED_FILES = [
  "dagger.json",
  ".dagger/package.json",
  ".dagger/bun.lock",
  ".dagger/tsconfig.json",
] as const;
const EXACT_SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function lstatOrNull(filePath: string) {
  try {
    return lstatSync(filePath);
  } catch {
    return null;
  }
}

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function checkRegularFile(fullPath: string, label: string, problems: string[]): boolean {
  const stat = lstatOrNull(fullPath);
  if (stat === null) {
    problems.push(`${label}: missing required file`);
    return false;
  }
  if (stat.isSymbolicLink()) {
    problems.push(`${label}: symbolic links are forbidden`);
    return false;
  }
  if (!stat.isFile()) {
    problems.push(`${label}: must be a regular file`);
    return false;
  }
  return true;
}

function checkBunfig(fullPath: string, label: string, problems: string[]): void {
  let parsed: unknown;
  try {
    parsed = Bun.TOML.parse(readFileSync(fullPath, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    problems.push(`${label}: invalid TOML (${message})`);
    return;
  }
  if (!isPlainObject(parsed) || !isPlainObject(parsed.install)) {
    problems.push(`${label}: missing [install] table`);
    return;
  }
  if (parsed.install.ignoreScripts !== true) {
    problems.push(`${label}: [install].ignoreScripts must be true`);
  }
}

function checkPackageJson(
  fullPath: string,
  label: string,
  envKind: "root" | "dagger",
  problems: string[],
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(fullPath, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    problems.push(`${label}: invalid JSON (${message})`);
    return;
  }
  if (!isPlainObject(parsed)) {
    problems.push(`${label}: must be a JSON object`);
    return;
  }
  if ("workspaces" in parsed) {
    problems.push(`${label}: workspaces are forbidden`);
  }
  if ("trustedDependencies" in parsed) {
    problems.push(`${label}: trustedDependencies are forbidden`);
  }

  for (const section of DEP_SECTIONS) {
    const entries = parsed[section];
    if (entries === undefined) continue;
    if (!isPlainObject(entries)) {
      problems.push(`${label}: ${section} must be an object`);
      continue;
    }
    if (envKind === "dagger" && section !== "dependencies" && Object.keys(entries).length > 0) {
      problems.push(`${label}: ${section} must be absent or empty in .dagger/`);
    }
    for (const [name, version] of Object.entries(entries)) {
      if (typeof version !== "string" || !EXACT_SEMVER.test(version)) {
        problems.push(
          `${label}: ${section}.${name} must pin an exact SemVer version (got ${JSON.stringify(version)})`,
        );
      }
      if (envKind === "root" && name === "git-cliff") {
        problems.push(`${label}: git-cliff must be external, not in ${section}`);
      }
      if (envKind === "root" && name === "typescript") {
        problems.push(`${label}: typescript must stay isolated in .dagger/, not in root ${section}`);
      }
      if (envKind === "dagger" && section === "dependencies" && name !== "typescript") {
        problems.push(`${label}: unexpected dependency ${name} (only typescript@5.9.3 is allowed)`);
      }
    }
  }

  if (envKind === "root") {
    const engines = parsed.engines;
    if (!isPlainObject(engines) || engines.bun !== ">=1.5.0") {
      problems.push(`${label}: engines.bun must be ">=1.5.0"`);
    }
  } else {
    if (parsed.type !== "module") {
      problems.push(`${label}: type must be "module"`);
    }
    const dagger = parsed.dagger;
    if (!isPlainObject(dagger) || dagger.runtime !== "bun@1.5.0") {
      problems.push(`${label}: dagger.runtime must be "bun@1.5.0"`);
    }
    const deps = parsed.dependencies;
    if (!isPlainObject(deps) || deps.typescript !== "5.9.3") {
      problems.push(`${label}: dependencies.typescript must be "5.9.3"`);
    }
  }
}

function checkRootLockfile(fullPath: string, label: string, problems: string[]): void {
  const raw = readFileSync(fullPath, "utf8");
  if (raw.includes('"git-cliff"')) {
    problems.push(`${label}: must not contain git-cliff entries`);
  }
}

function checkEnvironment(
  rootDir: string,
  relDir: string,
  envKind: "root" | "dagger",
  problems: string[],
): void {
  const prefix = relDir === "." ? "" : `${relDir}/`;
  const dirPath = relDir === "." ? rootDir : join(rootDir, relDir);

  for (const forbidden of FORBIDDEN_LOCKFILES) {
    if (lstatOrNull(join(dirPath, forbidden)) !== null) {
      problems.push(`${prefix}${forbidden}: competing lockfile is forbidden`);
    }
  }

  if (envKind === "dagger" && lstatOrNull(join(dirPath, "bunfig.toml")) !== null) {
    problems.push(`${prefix}bunfig.toml: forbidden under Dagger v0.21.11 (deleted by dagger develop)`);
  }

  const requiredFiles = envKind === "root" ? ROOT_REQUIRED_FILES : DAGGER_REQUIRED_FILES;
  const present = new Map<string, boolean>();
  for (const name of requiredFiles) {
    const ok = checkRegularFile(join(dirPath, name), `${prefix}${name}`, problems);
    present.set(name, ok);
  }

  if (envKind === "root" && present.get("bunfig.toml")) {
    checkBunfig(join(dirPath, "bunfig.toml"), `${prefix}bunfig.toml`, problems);
  }
  if (present.get("package.json")) {
    checkPackageJson(join(dirPath, "package.json"), `${prefix}package.json`, envKind, problems);
  }
  if (envKind === "root" && present.get("bun.lock")) {
    checkRootLockfile(join(dirPath, "bun.lock"), `${prefix}bun.lock`, problems);
  }
  if (envKind === "root") {
    const mirageDir = join(rootDir, "mirage");
    if (lstatOrNull(mirageDir)?.isDirectory()) {
      for (const name of [
        "package.json",
        "bun.lock",
        "bun.lockb",
        "tsconfig.json",
        "tsconfig.mirage.json",
        "fallow.toml",
        ".fallow.toml",
        ".fallowrc.json",
        ".fallowrc.jsonc",
        "node_modules",
      ]) {
        if (lstatOrNull(join(mirageDir, name)) !== null) {
          problems.push(`mirage/${name}: manifests, configs, and dependencies are forbidden inside mirage/`);
        }
      }
    }
  }
}

function checkBunEnvs(rootDir: string, scope: Scope): string[] {
  const problems: string[] = [];
  checkEnvironment(rootDir, ".", "root", problems);
  if (scope === "all") {
    checkEnvironment(rootDir, ".dagger", "dagger", problems);
  }
  return problems;
}

function runGuardedDaggerDevelop(options: CheckOptions): number {
  const preProblems = checkBunEnvs(options.rootDir, "all");
  for (const rel of DAGGER_TRACKED_FILES) {
    if (rel === ".dagger/package.json" || rel === ".dagger/bun.lock") continue;
    checkRegularFile(join(options.rootDir, rel), rel, preProblems);
  }
  if (preProblems.length > 0) {
    for (const problem of preProblems) {
      console.error(`FAIL ${problem}`);
    }
    console.error("Aborted before dagger develop because pre-checks failed.");
    return 1;
  }

  const before = new Map<string, string>();
  for (const rel of DAGGER_TRACKED_FILES) {
    before.set(rel, sha256File(join(options.rootDir, rel)));
  }

  const proc = Bun.spawnSync([options.daggerBin, "develop"], {
    cwd: options.rootDir,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  if (proc.exitCode !== 0) {
    console.error(`FAIL dagger develop exited with status ${proc.exitCode}`);
    return proc.exitCode || 1;
  }

  const drift: string[] = [];
  for (const rel of DAGGER_TRACKED_FILES) {
    const fullPath = join(options.rootDir, rel);
    const stat = lstatOrNull(fullPath);
    if (stat === null || stat.isSymbolicLink() || !stat.isFile()) {
      drift.push(`${rel}: missing or non-regular file after dagger develop`);
      continue;
    }
    const afterHash = sha256File(fullPath);
    if (afterHash !== before.get(rel)) {
      drift.push(`${rel}: tracked file drifted during dagger develop (${before.get(rel)} -> ${afterHash})`);
    }
  }

  if (drift.length > 0) {
    for (const item of drift) {
      console.error(`FAIL ${item}`);
    }
    return 1;
  }

  console.log("dagger develop completed with zero tracked-file drift.");
  return 0;
}

function parseArgs(argv: readonly string[]): CheckOptions {
  let rootDir = resolve(import.meta.dir, "..");
  let scope: Scope = "all";
  let guardDaggerDevelop = false;
  let daggerBin = "dagger";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--scope") {
      const value = argv[++i];
      if (value !== "root" && value !== "all") {
        throw new Error(`Invalid --scope value: ${JSON.stringify(value)}`);
      }
      scope = value;
    } else if (arg === "--root") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --root");
      rootDir = resolve(value);
    } else if (arg === "--guard-dagger-develop") {
      guardDaggerDevelop = true;
      scope = "all";
    } else if (arg === "--dagger-bin") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --dagger-bin");
      daggerBin = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { rootDir, scope, guardDaggerDevelop, daggerBin };
}

function main(): number {
  let options: CheckOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }

  if (options.guardDaggerDevelop) {
    return runGuardedDaggerDevelop(options);
  }

  const problems = checkBunEnvs(options.rootDir, options.scope);
  for (const problem of problems) {
    console.error(`FAIL ${problem}`);
  }
  console.log(`bun envs (${options.scope}): ${problems.length} problems`);
  return problems.length === 0 ? 0 : 1;
}

process.exitCode = main();
