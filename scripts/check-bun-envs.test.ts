import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const CHECKER = join(import.meta.dirname, "check-bun-envs.ts");

function makeTempDir(t: { after: (fn: () => void) => void }, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFiles(root: string, entries: Record<string, string>): void {
  for (const [relPath, content] of Object.entries(entries)) {
    const full = join(root, relPath);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
}

function validRootFiles(): Record<string, string> {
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

function validAllFiles(): Record<string, string> {
  return {
    ...validRootFiles(),
    "dagger.json": JSON.stringify({ name: "mirage", engineVersion: "v0.21.11", source: ".dagger" }, null, 2) + "\n",
    ".dagger/package.json": JSON.stringify(
      {
        type: "module",
        dagger: { runtime: "bun@1.5.0" },
        dependencies: { typescript: "5.9.3" },
      },
      null,
      2,
    ) + "\n",
    ".dagger/bun.lock": '{"lockfileVersion": 2, "packages": {}}\n',
    ".dagger/tsconfig.json": JSON.stringify({ compilerOptions: { strict: true } }, null, 2) + "\n",
  };
}

function runChecker(dir: string, extraArgs: readonly string[] = ["--scope", "root"]) {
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
    const targetContent = files[linkName] ?? "";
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
  const wsPkg = JSON.parse(validRootFiles()["package.json"] ?? "{}") as {
    workspaces?: string[];
    trustedDependencies?: string[];
    devDependencies: Record<string, string>;
    engines: Record<string, string>;
  };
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

test("check-bun-envs --scope all validates .dagger/ invariants and rejects stray bunfig.toml or extra deps", (t) => {
  const okDir = makeTempDir(t, "mirage-bun-env-all-ok-");
  writeFiles(okDir, validAllFiles());
  const okRes = runChecker(okDir, ["--scope", "all"]);
  assert.equal(okRes.status, 0, okRes.stderr);
  assert.match(okRes.stdout, /bun envs \(all\): 0 problems/);

  for (const missing of [".dagger/package.json", ".dagger/bun.lock"]) {
    const dir = makeTempDir(t, "mirage-bun-env-dag-missing-");
    const files = validAllFiles();
    delete files[missing];
    writeFiles(dir, files);
    const res = runChecker(dir, ["--scope", "all"]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, new RegExp(`${missing.replace(/\./g, "\\.")}: missing required file`));
  }

  for (const linkRel of [".dagger/package.json", ".dagger/bun.lock"]) {
    const dir = makeTempDir(t, "mirage-bun-env-dag-sym-");
    const files = validAllFiles();
    const content = files[linkRel] ?? "";
    delete files[linkRel];
    writeFiles(dir, { ...files, "target-file": content });
    symlinkSync(join(dir, "target-file"), join(dir, linkRel));
    const res = runChecker(dir, ["--scope", "all"]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, new RegExp(`${linkRel.replace(/\./g, "\\.")}: symbolic links are forbidden`));
  }

  const strayBunfigDir = makeTempDir(t, "mirage-bun-env-dag-bunfig-");
  writeFiles(strayBunfigDir, { ...validAllFiles(), ".dagger/bunfig.toml": "[install]\nignoreScripts = true\n" });
  const strayRes = runChecker(strayBunfigDir, ["--scope", "all"]);
  assert.equal(strayRes.status, 1);
  assert.match(strayRes.stderr, /\.dagger\/bunfig\.toml: forbidden under Dagger v0\.21\.11/);

  const symBunfigDir = makeTempDir(t, "mirage-bun-env-dag-bunfig-sym-");
  writeFiles(symBunfigDir, validAllFiles());
  symlinkSync(join(symBunfigDir, "bunfig.toml"), join(symBunfigDir, ".dagger/bunfig.toml"));
  const symBunfigRes = runChecker(symBunfigDir, ["--scope", "all"]);
  assert.equal(symBunfigRes.status, 1);
  assert.match(symBunfigRes.stderr, /\.dagger\/bunfig\.toml: forbidden under Dagger v0\.21\.11/);

  const yarnDir = makeTempDir(t, "mirage-bun-env-dag-yarn-");
  writeFiles(yarnDir, { ...validAllFiles(), ".dagger/yarn.lock": "# yarn\n" });
  const yarnRes = runChecker(yarnDir, ["--scope", "all"]);
  assert.equal(yarnRes.status, 1);
  assert.match(yarnRes.stderr, /\.dagger\/yarn\.lock: competing lockfile is forbidden/);

  const badDagDir = makeTempDir(t, "mirage-bun-env-dag-pkg-");
  writeFiles(badDagDir, {
    ...validAllFiles(),
    ".dagger/package.json": JSON.stringify(
      {
        type: "commonjs",
        dagger: { runtime: "bun@1.3.0" },
        dependencies: { typescript: "^5.9.3", yaml: "2.9.1" },
        devDependencies: { "@types/bun": "1.5.0" },
        trustedDependencies: ["typescript"],
      },
      null,
      2,
    ) + "\n",
  });
  const badDagRes = runChecker(badDagDir, ["--scope", "all"]);
  assert.equal(badDagRes.status, 1);
  assert.match(badDagRes.stderr, /type must be "module"/);
  assert.match(badDagRes.stderr, /dagger\.runtime must be "bun@1\.5\.0"/);
  assert.match(badDagRes.stderr, /dependencies\.typescript must be "5\.9\.3"/);
  assert.match(badDagRes.stderr, /unexpected dependency yaml/);
  assert.match(badDagRes.stderr, /devDependencies must be absent or empty/);
  assert.match(badDagRes.stderr, /trustedDependencies are forbidden/);
});

test("check-bun-envs --guard-dagger-develop blocks before invocation on invalid pre-checks and detects drift", (t) => {
  const dir = makeTempDir(t, "mirage-bun-env-guard-");
  writeFiles(dir, validAllFiles());
  const marker = join(dir, ".stub-ran");
  const stub = join(dir, "fake-dagger.sh");
  writeFileSync(stub, `#!/bin/sh\ntouch "${marker}"\nmkdir -p .dagger/sdk\ntouch .dagger/sdk/index.ts\n`, "utf8");
  chmodSync(stub, 0o755);

  const okRes = runChecker(dir, ["--guard-dagger-develop", "--dagger-bin", stub]);
  assert.equal(okRes.status, 0, okRes.stderr);
  assert.equal(existsSync(marker), true);
  assert.match(okRes.stdout, /zero tracked-file drift/);

  rmSync(marker);
  rmSync(join(dir, ".dagger/bun.lock"));
  const blockedRes = runChecker(dir, ["--guard-dagger-develop", "--dagger-bin", stub]);
  assert.equal(blockedRes.status, 1);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(join(dir, ".dagger/bun.lock")), false);
  assert.match(blockedRes.stderr, /Aborted before dagger develop/);

  writeFiles(dir, { ".dagger/bun.lock": validAllFiles()[".dagger/bun.lock"] ?? "" });
  const driftStub = join(dir, "drift-dagger.sh");
  writeFileSync(driftStub, '#!/bin/sh\nprintf "\\n" >> .dagger/package.json\n', "utf8");
  chmodSync(driftStub, 0o755);
  const driftRes = runChecker(dir, ["--guard-dagger-develop", "--dagger-bin", driftStub]);
  assert.equal(driftRes.status, 1);
  assert.match(driftRes.stderr, /\.dagger\/package\.json: tracked file drifted during dagger develop/);
});

test("check-bun-envs forbids fallow configs inside mirage/", (t) => {
  for (const name of ["fallow.toml", ".fallow.toml", ".fallowrc.json", ".fallowrc.jsonc"]) {
    const dir = makeTempDir(t, "mirage-bun-env-fallow-");
    writeFiles(dir, { ...validAllFiles(), [`mirage/${name}`]: "" });
    const res = runChecker(dir, ["--scope", "root"]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, new RegExp(`mirage/${name.replaceAll(".", "\\.")}: manifests, configs, and dependencies are forbidden inside mirage/`));
  }
});
