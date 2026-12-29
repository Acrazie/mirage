#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export interface FluidiseConfig {
  allowedTypes: string[];
  maxTitleLength: number;
  ignoreMerges: boolean;
  ignoreReverts: boolean;
}

export interface CommitTitleValidation {
  ok: boolean;
  error?: string;
}

export function parseFluidiseConfig(rawText: string): FluidiseConfig {
  const typesMatch = rawText.match(/^\s*allowed-types\s*=\s*\[([^\]]*)\]/mu);
  if (!typesMatch || typesMatch[1] === undefined) {
    throw new Error("fluidise.toml: missing allowed-types array");
  }
  const allowedTypes = [...typesMatch[1].matchAll(/"([^"]+)"/gu)]
    .map((match) => match[1])
    .filter((value): value is string => value !== undefined);
  if (allowedTypes.length === 0) {
    throw new Error("fluidise.toml: allowed-types must not be empty");
  }
  const maxLenMatch = rawText.match(/^\s*max-title-length\s*=\s*(\d+)/mu);
  if (!maxLenMatch || maxLenMatch[1] === undefined) {
    throw new Error("fluidise.toml: missing max-title-length integer");
  }
  const maxTitleLength = Number.parseInt(maxLenMatch[1], 10);
  const ignoreMergesMatch = rawText.match(/^\s*ignore-merges\s*=\s*(true|false)/mu);
  const ignoreRevertsMatch = rawText.match(/^\s*ignore-reverts\s*=\s*(true|false)/mu);
  return {
    allowedTypes,
    maxTitleLength,
    ignoreMerges: ignoreMergesMatch ? ignoreMergesMatch[1] === "true" : true,
    ignoreReverts: ignoreRevertsMatch ? ignoreRevertsMatch[1] === "true" : true,
  };
}

export function validateCommitTitle(title: unknown, config: FluidiseConfig): CommitTitleValidation {
  const normalized = typeof title === "string" ? title.trim() : "";
  if (config.ignoreMerges && /^Merge\b/u.test(normalized)) {
    return { ok: true };
  }
  if (config.ignoreReverts && /^Revert\s+".+"/u.test(normalized)) {
    return { ok: true };
  }
  if (normalized.length === 0 || normalized.length > config.maxTitleLength) {
    return {
      ok: false,
      error: `title must be 1..${config.maxTitleLength} chars (got ${normalized.length}): ${normalized}`,
    };
  }
  const pattern = new RegExp(
    `^(?:${config.allowedTypes.join("|")})(?:\\([a-z0-9][a-z0-9._/-]*\\))?!?: .+`,
    "u",
  );
  if (!pattern.test(normalized)) {
    return {
      ok: false,
      error: `title must follow Conventional Commits (${config.allowedTypes.join(", ")}): ${normalized}`,
    };
  }
  return { ok: true };
}

function parseCliArgs(argv: readonly string[]): { base: string; specPath: string | null } {
  let base = "origin/main";
  let specPath: string | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--base" && next !== undefined) {
      base = next;
      i += 1;
    } else if (arg === "--spec" && next !== undefined) {
      specPath = next;
      i += 1;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg ?? ""}`);
    }
  }
  return { base, specPath };
}

function runCli(argv: readonly string[], rootDir = DEFAULT_ROOT): number {
  const { base, specPath } = parseCliArgs(argv);
  const config = parseFluidiseConfig(readFileSync(join(rootDir, "fluidise.toml"), "utf8"));
  const failures: string[] = [];

  const gitLog = spawnSync("git", ["log", "--format=%H%x09%s", `${base}..HEAD`], {
    cwd: rootDir,
    encoding: "utf8",
  });
  if (gitLog.status !== 0) {
    console.error(`FAIL git log ${base}..HEAD: ${(gitLog.stderr || "").trim()}`);
    return 1;
  }
  const lines = gitLog.stdout.split("\n").filter((line) => line.length > 0);
  if (lines.length === 0) {
    console.log(`commits (${base}..HEAD): 0 commits`);
  } else {
    for (const line of lines) {
      const [sha = "", ...rest] = line.split("\t");
      const subject = rest.join("\t");
      const res = validateCommitTitle(subject, config);
      if (!res.ok) {
        failures.push(`commit ${sha.slice(0, 7)}: ${res.error ?? "invalid title"}`);
      }
    }
    console.log(`commits (${base}..HEAD): ${lines.length} checked, ${failures.length} invalid`);
  }

  const pluginCheck = spawnSync(process.execPath, [join(rootDir, "scripts/validate-plugins.ts")], {
    cwd: rootDir,
    encoding: "utf8",
  });
  if (pluginCheck.status !== 0) {
    failures.push(`validate-plugins failed: ${(pluginCheck.stdout + pluginCheck.stderr).trim()}`);
  } else {
    console.log(pluginCheck.stdout.trim());
  }

  if (specPath) {
    const specCheck = spawnSync(
      process.execPath,
      [
        join(rootDir, "mirage/scripts/spec-integrity.mts"),
        "verify-spec",
        "--root",
        rootDir,
        "--spec",
        specPath,
        "--spec-only",
      ],
      { cwd: rootDir, encoding: "utf8" },
    );
    if (specCheck.status !== 0) {
      failures.push(`spec-integrity failed: ${(specCheck.stdout + specCheck.stderr).trim()}`);
    } else {
      const parsed = JSON.parse(specCheck.stdout) as {
        specPath: string;
        bodySha256: string;
        manifestSha256: string;
      };
      console.log(`spec: ${parsed.specPath}`);
      console.log(`Body SHA-256: ${parsed.bodySha256}`);
      console.log(`Manifest SHA-256: ${parsed.manifestSha256}`);
    }
  }

  for (const failure of failures) {
    console.error(`FAIL ${failure}`);
  }
  return failures.length === 0 ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(runCli(process.argv.slice(2)));
}
