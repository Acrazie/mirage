#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv } from "ajv";
import addFormats from "ajv-formats";

interface PluginManifest {
  name?: unknown;
  version?: unknown;
  logo?: unknown;
  icon?: unknown;
  publisher?: unknown;
  category?: unknown;
  keywords?: unknown;
  tags?: unknown;
  interface?: {
    logo?: unknown;
    composerIcon?: unknown;
  };
}

interface MarketplaceManifest {
  name?: unknown;
  metadata?: {
    description?: unknown;
  };
  plugins?: Array<{ name?: unknown; source?: unknown }>;
}

const SLUG_TOKEN_RE = /^[a-z0-9-]+$/;

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOGO_PATH = "./assets/logo.png";
const LOGO_SHA256 = "fe32f44212bc3f09cf5a6856543dd086757af38b50891090d31c6f6a8fc56dee";
const SEMVER_2_0_0 = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const HARDCODED_MIRAGE_VERSION_RE = /\bMirage\s+v?\d+\.\d+(?:\.\d+)?\b/i;

function assertNoHardcodedMirageVersion(value: unknown, location: string): void {
  if (typeof value === "string") {
    assert.doesNotMatch(value, HARDCODED_MIRAGE_VERSION_RE, `${location}: hardcoded Mirage version string forbidden: ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoHardcodedMirageVersion(item, `${location}[${idx}]`));
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      assertNoHardcodedMirageVersion(entry, `${location}.${key}`);
    }
  }
}

export function validatePlugins(rootDir: string = DEFAULT_ROOT): string[] {
  const root = realpathSync(rootDir);
  const read = (p: string): string => readFileSync(join(root, p), "utf8");
  const json = (p: string): unknown => JSON.parse(read(p));
  const ajv = new Ajv({ allErrors: true });
  addFormats(ajv);

  for (const [file, schema] of [
    [".cursor-plugin/marketplace.json", "marketplace"],
    ["mirage/.cursor-plugin/plugin.json", "plugin"],
  ] as const) {
    const valid = ajv.validate(json(`schemas/${schema}.schema.json`) as object, json(file));
    assert.ok(valid, `${file}: ${ajv.errorsText()}`);
  }

  assert.equal(existsSync(join(root, "mirage-v2")), false, "mirage-v2 must be removed after cutover");
  assert.equal(existsSync(join(root, "harness")), false, "harness must be removed after cutover");

  const license = read("LICENSE");
  assert.equal(read("mirage/LICENSE"), license, "mirage/LICENSE must match root LICENSE");
  assert.ok(existsSync(join(root, "mirage/README.md")), "mirage/README.md missing");

  const manifests: Array<[string, string]> = [
    ["antigravity", "mirage/plugin.json"],
    ["cursor", "mirage/.cursor-plugin/plugin.json"],
    ["claude-code", "mirage/.claude-plugin/plugin.json"],
    ["codex", "mirage/.codex-plugin/plugin.json"],
  ];

  const base = json("mirage/plugin.json") as PluginManifest;
  assert.equal(base.name, "mirage");
  assert.ok(
    typeof base.version === "string" && SEMVER_2_0_0.test(base.version),
    `mirage/plugin.json: invalid SemVer 2.0.0 version ${JSON.stringify(base.version)}`,
  );

  for (const [host, file] of manifests) {
    const m = json(file) as PluginManifest;
    assert.equal(m.name, "mirage", `${host}: name must be mirage`);
    assert.equal(m.version, base.version, `${host}: version mismatch (${String(m.version)} !== ${base.version})`);
    const { version: _ignoredVersion, ...withoutVersion } = m as Record<string, unknown>;
    void _ignoredVersion;
    assertNoHardcodedMirageVersion(withoutVersion, file);
    if (host === "antigravity" || host === "cursor" || host === "claude-code") {
      assert.ok(
        Array.isArray(m.keywords) &&
          m.keywords.length > 0 &&
          m.keywords.every((kw) => typeof kw === "string" && SLUG_TOKEN_RE.test(kw)),
        `${file}: keywords must be a non-empty array of lowercase alphanumeric/hyphen tokens`,
      );
    }
    if (host === "cursor") {
      assert.ok(typeof m.publisher === "string" && m.publisher.trim().length > 0, `${file}: publisher must be a non-empty string`);
      assert.ok(typeof m.category === "string" && m.category.trim().length > 0, `${file}: category must be a non-empty string`);
      assert.ok(
        Array.isArray(m.tags) &&
          m.tags.length > 0 &&
          m.tags.every((tag) => typeof tag === "string" && SLUG_TOKEN_RE.test(tag)),
        `${file}: tags must be a non-empty array of lowercase alphanumeric/hyphen tokens`,
      );
    }
  }

  const logoFields: Array<[string, string, (m: PluginManifest) => unknown[]]> = [
    ["antigravity", "mirage/plugin.json", (m) => [m.logo]],
    ["cursor", "mirage/.cursor-plugin/plugin.json", (m) => [m.logo]],
    ["claude-code", "mirage/.claude-plugin/plugin.json", (m) => [m.icon]],
    ["codex", "mirage/.codex-plugin/plugin.json", (m) => [m.interface?.logo, m.interface?.composerIcon]],
  ];
  for (const [host, file, fields] of logoFields) {
    for (const value of fields(json(file) as PluginManifest)) {
      assert.equal(value, LOGO_PATH, `${host}: logo must be ${LOGO_PATH}`);
      const target = resolve(root, "mirage", value as string);
      const rel = relative(join(root, "mirage"), target);
      assert.ok(!rel.startsWith("..") && !isAbsolute(rel), `${host}: logo escapes the package`);
      assert.ok(existsSync(target), `${host}: ${String(value)} missing`);
    }
  }
  const logoSha = createHash("sha256").update(readFileSync(join(root, "mirage/assets/logo.png"))).digest("hex");
  assert.equal(logoSha, LOGO_SHA256, "mirage/assets/logo.png differs from the recorded export");

  const catalogs: Array<[string, unknown]> = [
    [".cursor-plugin/marketplace.json", "mirage"],
    [".claude-plugin/marketplace.json", "./mirage"],
    [".agents/plugins/marketplace.json", { source: "local", path: "./mirage" }],
  ];
  for (const [catalog, expectedSource] of catalogs) {
    const market = json(catalog) as MarketplaceManifest;
    assert.equal(market.name, "mirage", catalog);
    assert.ok(Array.isArray(market.plugins) && market.plugins.length === 1, catalog);
    assert.equal(market.plugins[0]?.name, "mirage", catalog);
    assert.deepEqual(market.plugins[0]?.source, expectedSource, catalog);
    assertNoHardcodedMirageVersion(market, catalog);
    if (catalog === ".claude-plugin/marketplace.json" || catalog === ".cursor-plugin/marketplace.json") {
      assert.ok(
        typeof market.metadata?.description === "string" && market.metadata.description.trim().length > 0,
        `${catalog}: metadata.description must be a non-empty string`,
      );
    }
  }

  const skills = readdirSync(join(root, "mirage/skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(skills, ["help", "mode", "retro", "setup", "shape"], "mirage/skills must contain strictly help, mode, retro, setup, shape");

  return [
    `Mirage ${base.version}: 4 native manifests with logo, 3 root marketplaces, 5 public entries, and LICENSE verified`,
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const line of validatePlugins()) console.log(line);
}
