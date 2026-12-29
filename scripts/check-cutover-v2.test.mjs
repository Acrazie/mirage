import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkFiles(dir, relBase = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (entry.name === ".git" || entry.name === "node_modules" || rel === ".dagger/sdk") continue;
      out.push(...walkFiles(path.join(dir, entry.name), rel));
    } else {
      out.push(rel);
    }
  }
  return out.sort();
}

test("AC-27.1: single-source mirage/ cutover complete with zero v1 generator, harness, or staging trees", () => {
  for (const retired of [
    "mirage-v2",
    "harness",
    "scripts/generate-mirage-harness-trees.mjs",
    "scripts/verify-queue-completion.ts",
    "scripts/validate-distribution.mjs",
    "scripts/fixtures/mirage-v2-marketplace",
    ".agents/skills/verify-queue-completion",
    "mirage/skills/mirage-mode",
    "scripts/mirage-workflow.test.mjs",
  ]) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, retired)), false, `Retired path still exists: ${retired}`);
  }

  const rootDiagrams = fs
    .readdirSync(path.join(REPO_ROOT, "docs", "diagrams"), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".svg"));
  assert.equal(rootDiagrams.length, 0, "Legacy v1 SVGs under docs/diagrams/*.svg must be removed");

  const mirageFiles = walkFiles(path.join(REPO_ROOT, "mirage"));
  assert.equal(mirageFiles.length, 36, `Expected strictly 36 files in mirage/, got ${mirageFiles.length}`);
  assert.equal(
    mirageFiles.some((f) => /(?:^|\/)(package\.json|bun\.lock|yarn\.lock|package-lock\.json|pnpm-lock\.yaml|tsconfig\.json)$/.test(f)),
    false,
    "Zero JS manifests, lockfiles, or tsconfig.json allowed under mirage/",
  );

  const skills = fs
    .readdirSync(path.join(REPO_ROOT, "mirage", "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(skills, ["help", "mode", "retro", "setup", "shape"]);

  const baseManifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "mirage/plugin.json"), "utf8"));
  assert.match(baseManifest.version, /^2\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, "mirage/plugin.json must be a 2.x SemVer version");

  for (const manifestPath of [
    "mirage/plugin.json",
    "mirage/.cursor-plugin/plugin.json",
    "mirage/.claude-plugin/plugin.json",
    "mirage/.codex-plugin/plugin.json",
  ]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, manifestPath), "utf8"));
    assert.equal(manifest.name, "mirage");
    assert.equal(manifest.version, baseManifest.version, `${manifestPath} must match mirage/plugin.json version`);
  }

  const claudeMkt = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".claude-plugin/marketplace.json"), "utf8"));
  const cursorMkt = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".cursor-plugin/marketplace.json"), "utf8"));
  const codexMkt = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".agents/plugins/marketplace.json"), "utf8"));
  assert.equal(claudeMkt.plugins[0].source, "./mirage");
  assert.equal(cursorMkt.plugins[0].source, "mirage");
  assert.deepEqual(codexMkt.plugins[0].source, { source: "local", path: "./mirage" });
  assert.doesNotMatch(claudeMkt.plugins[0].description, /delegate|host-specific/i);
  assert.doesNotMatch(cursorMkt.plugins[0].description, /delegate|host-specific/i);

  for (const ciFile of [
    ".github/workflows/ci.yml",
    ".github/actions/native-ci/action.yml",
    ".github/labeler.yml",
    ".github/renovate.json",
    "scripts/check-ci-native.mjs",
    "scripts/test-suite-inventory.json",
  ]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, ciFile), "utf8");
    for (const forbidden of [/statechart/i, /tla2tools/i, /mirage-v2/i, /harness\/mirage/i]) {
      assert.doesNotMatch(text, forbidden, `${ciFile} matched forbidden pattern ${forbidden}`);
    }
  }
  const daggerIndex = path.join(REPO_ROOT, ".dagger/src/index.ts");
  if (fs.existsSync(daggerIndex)) {
    const text = fs.readFileSync(daggerIndex, "utf8");
    for (const forbidden of [/statechart/i, /tla2tools/i, /mirage-v2/i, /harness\/mirage/i]) {
      assert.doesNotMatch(text, forbidden, `.dagger/src/index.ts matched forbidden pattern ${forbidden}`);
    }
  }
});

test("AC-30.8.1: final 2-lockfile steady state without fast-check or competing lockfiles", () => {
  const allFiles = walkFiles(REPO_ROOT);
  const hasDagger = fs.existsSync(path.join(REPO_ROOT, ".dagger/package.json"));

  const pkgFiles = allFiles.filter((f) => path.basename(f) === "package.json");
  const lockFiles = allFiles.filter((f) => path.basename(f) === "bun.lock");
  const bunfigFiles = allFiles.filter((f) => path.basename(f) === "bunfig.toml");
  const competingLocks = allFiles.filter((f) =>
    ["yarn.lock", "bun.lockb", "package-lock.json", "pnpm-lock.yaml"].includes(path.basename(f)),
  );

  assert.deepEqual(pkgFiles, hasDagger ? [".dagger/package.json", "package.json"] : ["package.json"]);
  assert.deepEqual(lockFiles, hasDagger ? [".dagger/bun.lock", "bun.lock"] : ["bun.lock"]);
  assert.deepEqual(bunfigFiles, ["bunfig.toml"]);
  assert.deepEqual(competingLocks, []);

  const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  assert.deepEqual(Object.keys(rootPkg.devDependencies).sort(), [
    "@types/bun",
    "@types/node",
    "ajv",
    "ajv-formats",
    "github-slugger",
    "yaml",
  ]);
  for (const [dep, ver] of Object.entries(rootPkg.devDependencies)) {
    assert.match(ver, /^\d+\.\d+\.\d+$/, `${dep} must be exact-pinned, got ${ver}`);
  }
  const rootLock = fs.readFileSync(path.join(REPO_ROOT, "bun.lock"), "utf8");
  assert.doesNotMatch(rootLock, /fast-check/);

  if (hasDagger) {
    const daggerPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".dagger/package.json"), "utf8"));
    assert.deepEqual(daggerPkg.dependencies, { typescript: "5.9.3" });
  }
});
