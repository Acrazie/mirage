import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const CHECKER = join(import.meta.dirname, "check-bun-envs.ts");

function makeTempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFiles(root, entries) {
  for (const [relPath, content] of Object.entries(entries)) {
    const full = join(root, relPath);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
}

function validRootFiles() {
  return {
    "package.json": JSON.stringify(
      {
        name: "mirage-repo",
        private: true,
        type: "module",
        engines: { bun: ">=1.5.0" },
        devDependencies: {
          "@types/bun": "1.5.0",
          "@types/node": "26.6.12",
          ajv: "8.20.0",
          "ajv-formats": "3.0.1",
          "fast-check": "4.5.3",
          "github-slugger": "2.0.0",
          yaml: "2.9.1",
        },
      },
      null,
      2,
    ) + "\n",
    "bun.lock": '{"lockfileVersion": 2, "packages": {}}\n',
    "bunfig.toml": "[install]\nignoreScripts = true\n",
  };
}

function runChecker(dir, extraArgs = ["--scope", "root"]) {
  return spawnSync("bun", [CHECKER, "--root", dir, ...extraArgs], {
    encoding: "utf8",
  });
}

test("check-bun-envs accepts a valid root Bun 1.5.0 environment", (t) => {
  const dir = makeTempDir(t, "mirage-bun-env-ok-");
  writeFiles(dir, validRootFiles());
  const res = runChecker(dir);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /bun envs \(root\): 0 problems/);
});

test("check-bun-envs rejects missing required files and symlinks for root", (t) => {
  for (const missing of ["package.json", "bun.lock", "bunfig.toml"]) {
    const dir = makeTempDir(t, "mirage-bun-env-missing-");
    const files = validRootFiles();
    delete files[missing];
    writeFiles(dir, files);
    const res = runChecker(dir);
    assert.equal(res.status, 1);
    assert.match(res.stderr, new RegExp(`${missing.replace(".", "\\.")}: missing required file`));
  }

  for (const linkName of ["package.json", "bun.lock", "bunfig.toml"]) {
    const dir = makeTempDir(t, "mirage-bun-env-symlink-");
    const files = validRootFiles();
    const targetContent = files[linkName];
    delete files[linkName];
    writeFiles(dir, { ...files, [`real-${linkName}`]: targetContent });
    symlinkSync(join(dir, `real-${linkName}`), join(dir, linkName));
    const res = runChecker(dir);
    assert.equal(res.status, 1);
    assert.match(res.stderr, new RegExp(`${linkName.replace(".", "\\.")}: symbolic links are forbidden`));
  }
});

test("check-bun-envs rejects competing lockfiles, workspaces, trustedDependencies, and ranges", (t) => {
  for (const lock of ["yarn.lock", "bun.lockb", "package-lock.json", "pnpm-lock.yaml"]) {
    const dir = makeTempDir(t, "mirage-bun-env-competing-");
    writeFiles(dir, { ...validRootFiles(), [lock]: "legacy\n" });
    const res = runChecker(dir);
    assert.equal(res.status, 1);
    assert.match(res.stderr, new RegExp(`${lock.replace(".", "\\.")}: competing lockfile is forbidden`));
  }

  const badBunfigDir = makeTempDir(t, "mirage-bun-env-bunfig-");
  writeFiles(badBunfigDir, { ...validRootFiles(), "bunfig.toml": "[install]\nignoreScripts = false\n" });
  const badBunfig = runChecker(badBunfigDir);
  assert.equal(badBunfig.status, 1);
  assert.match(badBunfig.stderr, /ignoreScripts must be true/);

  const noSectionDir = makeTempDir(t, "mirage-bun-env-bunfig-nosection-");
  writeFiles(noSectionDir, { ...validRootFiles(), "bunfig.toml": "telemetry = false\n" });
  const noSection = runChecker(noSectionDir);
  assert.equal(noSection.status, 1);
  assert.match(noSection.stderr, /missing \[install\] table/);

  const wsDir = makeTempDir(t, "mirage-bun-env-ws-");
  const wsPkg = JSON.parse(validRootFiles()["package.json"]);
  wsPkg.workspaces = [".dagger"];
  wsPkg.trustedDependencies = ["yaml"];
  wsPkg.devDependencies.yaml = "^2.9.1";
  wsPkg.devDependencies.ajv = "~8.20.0";
  wsPkg.devDependencies["git-cliff"] = "2.14.2";
  wsPkg.devDependencies.typescript = "5.9.3";
  wsPkg.engines = { node: ">=26.0.0" };
  writeFiles(wsDir, {
    ...validRootFiles(),
    "package.json": JSON.stringify(wsPkg, null, 2) + "\n",
    "bun.lock": '{"lockfileVersion": 2, "packages": {"git-cliff": []}}\n',
  });
  const wsRes = runChecker(wsDir);
  assert.equal(wsRes.status, 1);
  assert.match(wsRes.stderr, /workspaces are forbidden/);
  assert.match(wsRes.stderr, /trustedDependencies are forbidden/);
  assert.match(wsRes.stderr, /devDependencies\.yaml must pin an exact SemVer version/);
  assert.match(wsRes.stderr, /devDependencies\.ajv must pin an exact SemVer version/);
  assert.match(wsRes.stderr, /git-cliff must be external/);
  assert.match(wsRes.stderr, /typescript must stay isolated in \.dagger\//);
  assert.match(wsRes.stderr, /engines\.bun must be ">=1\.5\.0"/);
  assert.match(wsRes.stderr, /must not contain git-cliff entries/);
});
