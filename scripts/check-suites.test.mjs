import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("the CI runner requires a real passing test, not just a loaded file", t => {
  const dir = mkdtempSync(join(tmpdir(), "mirage-tests-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "example.test.mjs");
  const runner = join(import.meta.dirname, "check-node-tests.sh");
  const run = (body, strict = false) => {
    writeFileSync(file, body);
    const env = { PATH: process.env.PATH };
    if (strict) env.REQUIRE_NO_SKIPS = "1";
    return spawnSync("bash", [runner, file], { encoding: "utf8", env });
  };
  for (const body of ["", 'import { test } from "node:test"; test.skip("later", () => {});']) {
    const result = run(body);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No passing tests/);
  }
  const pass = 'import { test } from "node:test"; test("works", () => {});';
  const mixed = pass + 'test.skip("later", () => {});';
  assert.equal(run(pass).status, 0);
  assert.equal(run(mixed).status, 0);
  assert.equal(run(mixed, true).status, 1);
  assert.equal(run(pass, true).status, 0);
  const broken = pass + 'test("broken", () => { throw Error("failed"); });';
  assert.equal(run(broken).status, 1);
  assert.equal(run(broken, true).status, 1);
});

test("strict mode rejects a TAP report missing its skipped count", t => {
  const dir = mkdtempSync(join(tmpdir(), "mirage-tap-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "node"), "#!/bin/sh\necho '# pass 1'\n", { mode: 0o755 });
  const result = spawnSync("bash", [join(import.meta.dirname, "check-node-tests.sh")], {
    encoding: "utf8",
    env: { PATH: `${dir}:${process.env.PATH}`, REQUIRE_NO_SKIPS: "1" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /zero skipped tests/);
});
