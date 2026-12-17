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
  const run = body => {
    writeFileSync(file, body);
    return spawnSync("bash", [runner, file], { encoding: "utf8", env: { PATH: process.env.PATH } });
  };
  for (const body of ["", 'import { test } from "node:test"; test.skip("later", () => {});']) {
    const result = run(body);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No passing tests/);
  }
  const pass = 'import { test } from "node:test"; test("works", () => {});';
  assert.equal(run(pass).status, 0);
  assert.equal(run(pass + 'test("broken", () => { throw Error("failed"); });').status, 1);
});
