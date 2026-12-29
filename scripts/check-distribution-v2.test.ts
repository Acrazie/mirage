import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { installFakeGh, pullRequest, repo } from "./verify-watch-pr-v2-live.ts";

const source = fileURLToPath(new URL("../mirage/", import.meta.url));

test("AC-26: both distributed tools run out of tree without JS dependencies", () => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "mirage-v2-distribution-"));
  try {
    const installed = join(root, "installed");
    const project = join(root, "project");
    const home = join(root, "profile");
    const fakeBin = join(root, "fake-bin");
    cpSync(source, installed, { recursive: true });
    mkdirSync(project);
    mkdirSync(home);
    installFakeGh(fakeBin, { 101: pullRequest(101) });

    const bun = spawnSync("bun", ["-e", "process.stdout.write(process.execPath)"], { encoding: "utf8" });
    assert.equal(bun.status, 0, bun.stderr || bun.error?.message);
    const runtimes = [process.execPath, bun.stdout.trim()];
    const spec = "spec.md";
    const contract = join(project, "contract.txt");
    const body = "# Test specification\n\n";
    const heading = "## Review status\n";
    const specArgs = ["--root", project, "--spec", spec];
    const ghShim = join(fakeBin, "gh");

    function run(runtime: string, tool: string, args: readonly string[], gh = ghShim) {
      const result = spawnSync(runtime, [join(installed, "scripts", tool), ...args], {
        cwd: project,
        env: { HOME: home, PATH: fakeBin, MIRAGE_GH_BIN: gh },
        encoding: "utf8",
      });
      assert.equal(result.error, undefined);
      assert.equal(result.signal, null);
      return { status: result.status, report: JSON.parse(result.stdout) as Record<string, unknown> };
    }

    for (const runtime of runtimes) {
      writeFileSync(contract, "approved input\n");
      writeFileSync(join(project, spec), body + heading);
      const hashed = run(runtime, "spec-integrity.mts", [
        "hash", ...specArgs, "--rev", "abc1234", "--source", "contract.txt",
      ]);
      assert.equal(hashed.status, 0, JSON.stringify(hashed.report));
      const { bodySha256, manifestSha256, manifest } = hashed.report as { bodySha256: string; manifestSha256: string; manifest: string };
      writeFileSync(join(project, spec), [
        body + heading,
        `- Body SHA-256: \`${bodySha256}\``,
        `- Manifest SHA-256: \`${manifestSha256}\``,
        "",
        "\`\`\`text",
        manifest.trimEnd(),
        "\`\`\`",
        "",
      ].join("\n"));
      const verifyArgs = ["verify-spec", ...specArgs, "--expected-body", bodySha256, "--expected-manifest", manifestSha256];
      const verified = run(runtime, "spec-integrity.mts", verifyArgs);
      assert.equal(verified.status, 0, JSON.stringify(verified.report));
      assert.equal(verified.report.entriesChecked, 2);
      writeFileSync(contract, "tampered input\n");
      const rejected = run(runtime, "spec-integrity.mts", verifyArgs);
      assert.equal(rejected.status, 1);
      assert.match((rejected.report.errors as string[]).join("\n"), /contract\.txt/);

      const watchArgs = ["inspect", "--repo", repo, "--pr", "101"];
      const inspected = run(runtime, "watch-pr.mts", watchArgs);
      assert.equal(inspected.status, 0, JSON.stringify(inspected.report));
      assert.equal(inspected.report.stopReason, "one_shot");
      assert.equal((inspected.report.members as Array<{ queryIntegrity: string }>)[0]?.queryIntegrity, "ok");
      const missing = run(runtime, "watch-pr.mts", watchArgs, join(fakeBin, "missing"));
      assert.equal(missing.status, 1);
      assert.equal(missing.report.stopReason, "query_error");
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
