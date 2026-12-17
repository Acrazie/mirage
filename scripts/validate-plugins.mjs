#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import Ajv from "ajv";
import addFormats from "ajv-formats";

const root = join(import.meta.dirname, "..");
const read = path => readFileSync(join(root, path), "utf8");
const json = path => JSON.parse(read(path));
const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
for (const [file, schema] of [
  [".cursor-plugin/marketplace.json", "marketplace"],
  ["mirage/.cursor-plugin/plugin.json", "plugin"],
]) {
  const valid = ajv.validate(json(`schemas/${schema}.schema.json`), json(file));
  assert.ok(valid, `${file}: ${ajv.errorsText()}`);
}

const license = read("LICENSE");
const source = json("mirage/plugin.json");
const logo = "./assets/logo.png";
assert.equal(source.icon, undefined);
assert.equal(source.logo, undefined);
const aliases = { "mirage-mode": "mode", "mirage-help": "help", "setup-mirage": "setup" };
const folders = path => readdirSync(join(root, path), { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
const skills = folders("mirage/skills");
for (const name of Object.keys(aliases)) assert.ok(skills.includes(name), name);

for (const [host, dir, file, catalog, components] of [
  ["cursor", "mirage", ".cursor-plugin/plugin.json", ".cursor-plugin", ["skills", "agents"]],
  ["claude-code", "harness/mirage/claude-code", ".claude-plugin/plugin.json", ".claude-plugin", []],
  ["codex", "harness/mirage/codex", ".codex-plugin/plugin.json", ".agents/plugins", ["skills"]],
  ["antigravity", "harness/mirage/antigravity", "plugin.json", null, ["skills"]],
]) {
  if (catalog) {
    const market = json(`${catalog}/marketplace.json`);
    assert.equal(market.name, "mirage", catalog);
    assert.equal(market.plugins.length, 1, catalog);
    const [entry] = market.plugins;
    assert.equal(entry.name, "mirage", catalog);
    const expected = host === "codex" ? { source: "local", path: "./" + dir }
      : host === "cursor" ? dir : "./" + dir;
    assert.deepEqual(entry.source, expected, catalog);
  }

  assert.equal(read(`${dir}/LICENSE`), license, dir);
  const manifest = json(`${dir}/${file}`);
  if (host === "claude-code") {
    assert.deepEqual(json(`${dir}/plugin.json`), source);
    const { $schema, ...metadata } = source;
    assert.deepEqual(manifest, { ...metadata, icon: logo }, dir);
  } else if (host === "codex") {
    assert.equal(manifest.interface?.logo, logo, dir);
    assert.equal(manifest.interface?.composerIcon, logo, dir);
  } else {
    assert.equal(manifest.logo, logo, dir);
  }
  const asset = join(root, dir, logo);
  assert.equal(realpathSync(asset), asset, dir);
  assert.deepEqual(readFileSync(asset), readFileSync(join(root, "mirage", logo)), dir);
  for (const data of host === "cursor" ? [manifest, source] : [manifest]) {
    assert.equal(data.name, "mirage", dir);
    assert.equal(data.version, "1.0.0", dir);
    for (const kind of ["skills", "agents"]) {
      if ((data === manifest && components.includes(kind)) || kind in data) {
        assert.equal(data[kind], `./${kind}/`, `${dir}: ${kind}`);
        assert.ok(readdirSync(join(root, dir, kind)).length, kind);
      }
    }
  }

  const short = host === "codex" || host === "claude-code";
  const names = skills.map(name => short ? aliases[name] ?? name : name);
  assert.deepEqual(folders(`${dir}/skills`), names.toSorted(), dir);
  for (const [index, original] of skills.entries()) {
    const name = names[index];
    const path = `${dir}/skills/${name}`;
    const fields = read(`${path}/SKILL.md`).split("---")[1];
    assert.equal(fields.match(/^name:\s*(\S+)$/m)?.[1], name, path);
    const explicit = /^disable-model-invocation: true$/m;
    const restricted = (host !== "cursor" && original === "setup-mirage") ||
      explicit.test(read(`mirage/skills/${original}/SKILL.md`).split("---")[1]);
    if (host === "codex" && restricted) {
      assert.equal(read(`${path}/agents/openai.yaml`).trim(), "policy:\n  allow_implicit_invocation: false", path);
    } else {
      assert.equal(explicit.test(fields), restricted, path);
    }
  }
  console.log(`${host}: ${names.length} skills, manifest and license verified`);
}
