import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import addFormats from "ajv-formats";

const REPO_ROOT = fileURLToPath(new URL("../", import.meta.url));

export const MANIFESTS = {
  antigravity: "plugin.json",
  codex: ".codex-plugin/plugin.json",
  claude: ".claude-plugin/plugin.json",
  cursor: ".cursor-plugin/plugin.json",
};
export const CATALOGS = [
  [".agents/plugins/marketplace.json", { source: "local", path: "./mirage-v2" }],
  [".claude-plugin/marketplace.json", "./mirage-v2"],
  [".cursor-plugin/marketplace.json", "mirage-v2"],
];
const readJson = path => JSON.parse(readFileSync(path, "utf8"));
const ajv = new Ajv();
addFormats(ajv);
const validateCursorManifest = ajv.compile(readJson(join(REPO_ROOT, "schemas", "plugin.schema.json")));
const validateCursorCatalog = ajv.compile(readJson(join(REPO_ROOT, "schemas", "marketplace.schema.json")));

export function assertDistributionMetadata(root) {
  const identity = ["description", "name", "version"];
  const attribution = ["author", "homepage", "license", "repository"];
  const supportedFields = {
    antigravity: [...identity, ...attribution, "$schema"],
    codex: [...identity, "interface"],
    claude: [...identity, ...attribution],
    cursor: [...identity, ...attribution, "displayName"],
  };
  const manifest = Object.fromEntries(Object.entries(MANIFESTS).map(([host, path]) => [host, readJson(join(root, path))]));
  for (const [host, data] of Object.entries(manifest)) {
    assert.equal(data.name, "mirage", `${host}: plugin name`);
    assert.equal(data.version, "2.0.0", `${host}: plugin SemVer`);
    assert.equal(typeof data.description, "string", `${host}: description`);
    assert.ok(data.description.trim(), `${host}: description`);
    assert.deepEqual(Object.keys(data).sort(), supportedFields[host].sort(), `${host}: manifest fields`);
    if (host !== "codex") {
      assert.deepEqual(data.author, { name: "Acrazie" }, `${host}: author`);
      assert.equal(data.license, "MIT", `${host}: license`);
      assert.equal(data.repository, "https://github.com/Acrazie/mirage", `${host}: repository`);
    }
  }
  assert.equal(manifest.antigravity.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.deepEqual(manifest.codex.interface, { displayName: "Mirage" });
  assert.equal(manifest.cursor.displayName, "Mirage");
  assert.ok(validateCursorManifest(manifest.cursor), ajv.errorsText(validateCursorManifest.errors));
}

export function assertPreviewCatalog(path, catalog, expectedSource) {
  assert.equal(catalog.name, "mirage-v2-preview", "preview catalog ID");
  assert.equal(catalog.plugins.length, 1, "preview catalog entry count");
  const [entry] = catalog.plugins;
  assert.equal(entry.name, "mirage", "preview plugin ID");
  assert.deepEqual(entry.source, expectedSource, "preview source format or path");
  assert.equal(entry.version, undefined, "preview catalog must not override manifest version");
  if (typeof expectedSource === "object") {
    assert.deepEqual(entry.policy, { installation: "AVAILABLE", authentication: "ON_INSTALL" });
  } else {
    assert.deepEqual(catalog.owner, { name: "Acrazie" }, "preview catalog owner");
  }
  if (path === ".cursor-plugin/marketplace.json") {
    assert.ok(validateCursorCatalog(catalog), ajv.errorsText(validateCursorCatalog.errors));
  }
}

export function validateDistribution(root) {
  const pkg = join(root, "mirage-v2");
  assertDistributionMetadata(pkg);
  assert.deepEqual(readFileSync(join(pkg, "LICENSE")), readFileSync(join(root, "LICENSE")), "v2 license");
  for (const [path, source] of CATALOGS) {
    assertPreviewCatalog(path, readJson(join(root, "scripts", "fixtures", "mirage-v2-marketplace", path)), source);
  }
  return "Mirage v2: four manifests, three preview catalogs and license verified";
}
