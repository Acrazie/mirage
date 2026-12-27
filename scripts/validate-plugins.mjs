#!/usr/bin/env node
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import addFormats from "ajv-formats";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SEMVER_2_0_0 = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function validatePlugins(rootDir = DEFAULT_ROOT) {
  const root = realpathSync(rootDir);
  const read = (p) => readFileSync(join(root, p), "utf8");
  const json = (p) => JSON.parse(read(p));
  const ajv = new Ajv({ allErrors: true });
  addFormats(ajv);

  for (const [file, schema] of [
    [".cursor-plugin/marketplace.json", "marketplace"],
    ["mirage/.cursor-plugin/plugin.json", "plugin"],
  ]) {
    const valid = ajv.validate(json(`schemas/${schema}.schema.json`), json(file));
    assert.ok(valid, `${file}: ${ajv.errorsText()}`);
  }

  assert.equal(existsSync(join(root, "mirage-v2")), false, "mirage-v2 must be removed after cutover");
  assert.equal(existsSync(join(root, "harness")), false, "harness must be removed after cutover");

  const license = read("LICENSE");
  assert.equal(read("mirage/LICENSE"), license, "mirage/LICENSE must match root LICENSE");
  assert.ok(existsSync(join(root, "mirage/README.md")), "mirage/README.md missing");

  const manifests = [
    ["antigravity", "mirage/plugin.json"],
    ["cursor", "mirage/.cursor-plugin/plugin.json"],
    ["claude-code", "mirage/.claude-plugin/plugin.json"],
    ["codex", "mirage/.codex-plugin/plugin.json"],
  ];

  const base = json("mirage/plugin.json");
  assert.equal(base.name, "mirage");
  assert.ok(
    typeof base.version === "string" && SEMVER_2_0_0.test(base.version),
    `mirage/plugin.json: invalid SemVer 2.0.0 version ${JSON.stringify(base.version)}`,
  );

  for (const [host, file] of manifests) {
    const m = json(file);
    assert.equal(m.name, "mirage", `${host}: name must be mirage`);
    assert.equal(m.version, base.version, `${host}: version mismatch (${m.version} !== ${base.version})`);
  }

  const catalogs = [
    [".cursor-plugin/marketplace.json", "mirage"],
    [".claude-plugin/marketplace.json", "./mirage"],
    [".agents/plugins/marketplace.json", { source: "local", path: "./mirage" }],
  ];
  for (const [catalog, expectedSource] of catalogs) {
    const market = json(catalog);
    assert.equal(market.name, "mirage", catalog);
    assert.equal(market.plugins.length, 1, catalog);
    assert.equal(market.plugins[0].name, "mirage", catalog);
    assert.deepEqual(market.plugins[0].source, expectedSource, catalog);
  }

  const skills = readdirSync(join(root, "mirage/skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(skills, ["help", "mode", "setup"], "mirage/skills must contain strictly help, mode, setup");

  return [
    `Mirage ${base.version}: 4 native manifests, 3 root marketplaces, 3 public entries, and LICENSE verified`,
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const line of validatePlugins()) console.log(line);
}
