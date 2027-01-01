import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkFiles(dir: string, relBase = ""): string[] {
  const out: string[] = [];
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

test("AC-27.1: single-source mirage/ invariants hold with zero retired generator, harness, or v2 staging paths", () => {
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
    "scripts/check-python-tests.py",
    "scripts/collect-python-evidence.py",
    "scripts/test_python_outcomes.py",
    "scripts/check-python-evidence.mjs",
    "scripts/check.sh",
    "scripts/check-node-tests.sh",
    "scripts/check-bun-tests.sh",
    "scripts/check-suites.test.mjs",
    "scripts/verify-procedures-v2-live.ts",
    "scripts/verify-procedures-v2-pr4b-live.ts",
    "scripts/verify-roles-v2-live.ts",
    "scripts/verify-spec-integrity-v2-live.ts",
    "scripts/check-cutover-v2.test.ts",
    "scripts/check-distribution-v2.test.ts",
    "scripts/check-docs-v2.test.ts",
    "scripts/check-migration-v2.test.ts",
    "scripts/check-plugin-v2.test.ts",
    "scripts/check-procedures-v2.test.ts",
    "scripts/check-roles-v2.test.ts",
    "scripts/check-spec-integrity-v2.test.ts",
    "scripts/check-watch-pr-v2.test.ts",
    "scripts/verify-migration-v2-live.ts",
    "scripts/verify-plugin-v2-readonly.ts",
    "scripts/verify-watch-pr-v2-live.ts",
  ]) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, retired)), false, `Retired path still exists: ${retired}`);
  }

  assert.equal(
    fs.existsSync(path.join(REPO_ROOT, "docs", "diagrams", "v2")),
    false,
    "Retired docs/diagrams/v2 directory must not exist",
  );

  const mirageFiles = walkFiles(path.join(REPO_ROOT, "mirage"));
  assert.equal(mirageFiles.length, 37, `Expected strictly 37 files in mirage/, got ${mirageFiles.length}`);
  assert.equal(
    mirageFiles.some((f) => /(?:^|\/)(package\.json|bun\.lock|bun\.lockb|yarn\.lock|package-lock\.json|pnpm-lock\.yaml|tsconfig[^/]*\.json|fallow\.toml|\.fallow\.toml|\.fallowrc\.jsonc?|node_modules(?:\/|$))$/.test(f)),
    false,
    "Zero JS manifests, lockfiles, tsconfig*.json, or node_modules allowed under mirage/",
  );
  const allRepoFiles = walkFiles(REPO_ROOT);
  assert.deepEqual(
    allRepoFiles.filter((f) => f.endsWith(".py")),
    [],
    "Zero Python files allowed in repository",
  );

  const skills = fs
    .readdirSync(path.join(REPO_ROOT, "mirage", "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(skills, ["help", "mode", "retro", "setup", "shape"]);

  const baseManifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "mirage/plugin.json"), "utf8")) as { version: string };
  assert.match(baseManifest.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, "mirage/plugin.json must be valid SemVer 2.0.0");

  for (const manifestPath of [
    "mirage/plugin.json",
    "mirage/.cursor-plugin/plugin.json",
    "mirage/.claude-plugin/plugin.json",
    "mirage/.codex-plugin/plugin.json",
  ]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, manifestPath), "utf8")) as { name: string; version: string };
    assert.equal(manifest.name, "mirage");
    assert.equal(manifest.version, baseManifest.version, `${manifestPath} must match mirage/plugin.json version`);
  }

  const claudeMkt = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".claude-plugin/marketplace.json"), "utf8")) as { plugins: Array<{ source: string; description: string }> };
  const cursorMkt = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".cursor-plugin/marketplace.json"), "utf8")) as { plugins: Array<{ source: string; description: string }> };
  const codexMkt = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".agents/plugins/marketplace.json"), "utf8")) as { plugins: Array<{ source: { source: string; path: string } }> };
  assert.equal(claudeMkt.plugins[0]?.source, "./mirage");
  assert.equal(cursorMkt.plugins[0]?.source, "mirage");
  assert.deepEqual(codexMkt.plugins[0]?.source, { source: "local", path: "./mirage" });
  assert.doesNotMatch(claudeMkt.plugins[0]?.description ?? "", /delegate|host-specific/i);
  assert.doesNotMatch(cursorMkt.plugins[0]?.description ?? "", /delegate|host-specific/i);

  for (const ciFile of [
    ".github/workflows/ci.yml",
    ".github/actions/native-ci/action.yml",
    ".github/labeler.yml",
    ".github/renovate.json",
    "scripts/check-ci-native.ts",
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

  const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")) as { devDependencies: Record<string, string> };
  assert.deepEqual(Object.keys(rootPkg.devDependencies).sort(), [
    "@types/bun",
    "@types/node",
    "ajv",
    "ajv-formats",
    "fallow",
    "github-slugger",
    "yaml",
  ]);
  for (const [dep, ver] of Object.entries(rootPkg.devDependencies)) {
    assert.match(ver, /^\d+\.\d+\.\d+$/, `${dep} must be exact-pinned, got ${ver}`);
  }
  const rootLock = fs.readFileSync(path.join(REPO_ROOT, "bun.lock"), "utf8");
  assert.doesNotMatch(rootLock, /fast-check/);

  if (hasDagger) {
    const daggerPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".dagger/package.json"), "utf8")) as { dependencies: Record<string, string> };
    assert.deepEqual(daggerPkg.dependencies, { typescript: "5.9.3" });
  }
});
