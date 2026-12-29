import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  isSafeMarketplaceName,
  normalizeRepository,
  parseCliArgs,
  readConfinedPluginManifest,
  verifyConfinedPluginDir,
  type UpdateReport,
} from "./update-mirage.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "update-mirage.ts");

function makeTempDir(t: { after: (fn: () => void) => void }, prefix = "mirage-update-test-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeExecutableShim(dir: string, name: string, handlerSource: string): string {
  const handlerPath = path.join(dir, `${name}-handler.mjs`);
  fs.writeFileSync(handlerPath, handlerSource, "utf8");
  const shimPath = path.join(dir, name);
  const sh = `#!/bin/sh\nexec "${process.execPath}" "${handlerPath}" "$@"\n`;
  fs.writeFileSync(shimPath, sh, { mode: 0o755 });
  return shimPath;
}

interface FakeState {
  antigravity?: {
    list?: Array<Record<string, unknown>>;
    afterList?: Array<Record<string, unknown>>;
    rawResponses?: Record<string, string>;
    failMutate?: boolean;
  };
  codex?: Record<string, unknown>;
  claude?: Record<string, unknown>;
}

interface FakeCall {
  client: string;
  args: string[];
}

function createFakeClientEnv(t: { after: (fn: () => void) => void }, state: FakeState) {
  const dir = makeTempDir(t);
  const statePath = path.join(dir, "state.json");
  const logPath = path.join(dir, "calls.jsonl");
  const pluginsRoot = path.join(dir, "agy-plugins");
  fs.mkdirSync(pluginsRoot, { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(state), "utf8");
  fs.writeFileSync(logPath, "", "utf8");

  const handlerFor = (client: string): string => `
import fs from "node:fs";
const args = process.argv.slice(2);
const statePath = ${JSON.stringify(statePath)};
const logPath = ${JSON.stringify(logPath)};
fs.appendFileSync(logPath, JSON.stringify({ client: ${JSON.stringify(client)}, args }) + "\\n");
const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
const cfg = state[${JSON.stringify(client)}] || {};
const key = args.join(" ");
if (cfg.rawResponses && Object.hasOwn(cfg.rawResponses, key)) {
  process.stdout.write(cfg.rawResponses[key]);
  process.exit(0);
}
if (${JSON.stringify(client)} === "antigravity") {
  if (key === "plugin list --json") {
    const list = cfg.updated ? (cfg.afterList ?? cfg.list) : cfg.list;
    process.stdout.write(JSON.stringify(list));
    process.exit(0);
  }
  if (args[0] === "plugin" && args[1] === "install") {
    if (cfg.failMutate) { process.stderr.write("install failed\\n"); process.exit(1); }
    cfg.updated = true;
    fs.writeFileSync(statePath, JSON.stringify(state));
    process.exit(0);
  }
}
if (${JSON.stringify(client)} === "codex") {
  if (key === "plugin marketplace list --json") {
    process.stdout.write(JSON.stringify(cfg.marketplaces));
    process.exit(0);
  }
  if (key === "plugin list --json") {
    const list = cfg.updated ? (cfg.afterPlugins ?? cfg.plugins) : cfg.plugins;
    process.stdout.write(JSON.stringify(list));
    process.exit(0);
  }
  if (args[0] === "plugin" && args[1] === "marketplace" && args[2] === "upgrade") {
    if (cfg.failMutate) { process.stderr.write("upgrade failed\\n"); process.exit(1); }
    process.exit(0);
  }
  if (args[0] === "plugin" && args[1] === "add") {
    cfg.updated = true;
    fs.writeFileSync(statePath, JSON.stringify(state));
    process.exit(0);
  }
}
if (${JSON.stringify(client)} === "claude") {
  if (key === "plugin marketplace list --json") {
    process.stdout.write(JSON.stringify(cfg.marketplaces));
    process.exit(0);
  }
  if (key === "plugin list --json") {
    const list = cfg.updated ? (cfg.afterPlugins ?? cfg.plugins) : cfg.plugins;
    process.stdout.write(JSON.stringify(list));
    process.exit(0);
  }
  if (args[0] === "plugin" && args[1] === "marketplace" && args[2] === "update") {
    if (cfg.failMutate) { process.stderr.write("mkt update failed\\n"); process.exit(1); }
    process.exit(0);
  }
  if (args[0] === "plugin" && args[1] === "update") {
    cfg.updated = true;
    fs.writeFileSync(statePath, JSON.stringify(state));
    process.exit(0);
  }
}
process.stderr.write("unexpected args: " + key + "\\n");
process.exit(1);
`;

  const agyBin = writeExecutableShim(dir, "agy", handlerFor("antigravity"));
  const codexBin = writeExecutableShim(dir, "codex", handlerFor("codex"));
  const claudeBin = writeExecutableShim(dir, "claude", handlerFor("claude"));

  const readCalls = (): FakeCall[] => {
    const raw = fs.readFileSync(logPath, "utf8").trim();
    return raw ? raw.split("\n").map((line) => JSON.parse(line) as FakeCall) : [];
  };

  return {
    dir,
    pluginsRoot,
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      MIRAGE_AGY_BIN: agyBin,
      MIRAGE_CODEX_BIN: codexBin,
      MIRAGE_CLAUDE_BIN: claudeBin,
      MIRAGE_AGY_PLUGINS_ROOT: pluginsRoot,
    },
    readCalls,
    mutateState: (fn: (current: FakeState) => void) => {
      const current = JSON.parse(fs.readFileSync(statePath, "utf8")) as FakeState;
      fn(current);
      fs.writeFileSync(statePath, JSON.stringify(current), "utf8");
    },
  };
}

function writeAgyMiragePlugin(
  pluginsRoot: string,
  version = "2.1.0",
  repository: unknown = "https://github.com/Acrazie/mirage",
): string {
  const dir = path.join(pluginsRoot, "mirage");
  fs.mkdirSync(dir, { recursive: true });
  const manifest: Record<string, unknown> = { name: "mirage", version };
  if (repository !== null && repository !== undefined) manifest.repository = repository;
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify(manifest), "utf8");
  return dir;
}

function happyState(
  pluginPath: string,
  { codexMkt = "mirage", claudeMkt = "mirage", claudeScope = "user" } = {},
): FakeState {
  return {
    antigravity: {
      list: [
        { name: "context7", source: "antigravity-plugins-partners", version: "1.0.0", path: "/other/context7" },
        { name: "mirage", source: "antigravity", version: "2.1.0", path: pluginPath },
      ],
      afterList: [
        { name: "context7", source: "antigravity-plugins-partners", version: "1.0.0", path: "/other/context7" },
        { name: "mirage", source: "antigravity", version: "2.3.0", path: pluginPath },
      ],
    },
    codex: {
      marketplaces: {
        marketplaces: [
          { name: "openai-curated", marketplaceSource: { sourceType: "local", source: "/tmp/curated" } },
          { name: codexMkt, marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" } },
        ],
      },
      plugins: {
        installed: [
          { pluginId: "docs@openai-curated", name: "docs", marketplaceName: "openai-curated", installed: true, version: "1.0.0" },
          { pluginId: `mirage@${codexMkt}`, name: "mirage", marketplaceName: codexMkt, installed: false, version: "0.0.1" },
          {
            pluginId: `mirage@${codexMkt}`,
            name: "mirage",
            marketplaceName: codexMkt,
            installed: true,
            version: "2.1.0",
            marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" },
          },
        ],
      },
      afterPlugins: {
        installed: [
          {
            pluginId: `mirage@${codexMkt}`,
            name: "mirage",
            marketplaceName: codexMkt,
            installed: true,
            version: "2.3.0",
            marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" },
          },
        ],
      },
    },
    claude: {
      marketplaces: [
        { name: "claude-plugins-official", source: "github", repo: "anthropics/claude-plugins-official" },
        { name: claudeMkt, source: "github", repo: "Acrazie/mirage" },
      ],
      plugins: [
        { id: "other@claude-plugins-official", version: "1.0.0", scope: "user" },
        { id: `mirage@${claudeMkt}`, version: "2.1.0", scope: claudeScope },
      ],
      afterPlugins: [
        { id: `mirage@${claudeMkt}`, version: "2.3.0", scope: claudeScope },
      ],
    },
  };
}

function runScript(args: readonly string[], env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, [SCRIPT_PATH, ...args], { env, encoding: "utf8" });
}

test("CPU-01: happy path updates all three clients, supports --client, --ref, custom marketplace, and checks post-update errors", (t) => {
  const fx = createFakeClientEnv(t, {});
  const pluginDir = writeAgyMiragePlugin(fx.pluginsRoot, "2.1.0");
  fx.mutateState((s) => Object.assign(s, happyState(pluginDir)));

  const jsonRun = runScript(["--json"], fx.env);
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  const report = JSON.parse(jsonRun.stdout) as UpdateReport;
  assert.equal(report.ok, true);
  assert.equal(report.dryRun, false);
  assert.equal(report.antigravityRef, "main");
  assert.deepEqual(
    report.results.map((r) => [r.client, r.status, r.beforeVersion, r.afterVersion]),
    [
      ["antigravity", "updated", "2.1.0", "2.3.0"],
      ["codex", "updated", "2.1.0", "2.3.0"],
      ["claude", "updated", "2.1.0", "2.3.0"],
    ],
  );
  assert.deepEqual(fx.readCalls(), [
    { client: "antigravity", args: ["plugin", "list", "--json"] },
    { client: "antigravity", args: ["plugin", "install", "https://github.com/Acrazie/mirage/tree/main/mirage"] },
    { client: "antigravity", args: ["plugin", "list", "--json"] },
    { client: "codex", args: ["plugin", "marketplace", "list", "--json"] },
    { client: "codex", args: ["plugin", "list", "--json"] },
    { client: "codex", args: ["plugin", "marketplace", "upgrade", "mirage"] },
    { client: "codex", args: ["plugin", "add", "mirage@mirage"] },
    { client: "codex", args: ["plugin", "list", "--json"] },
    { client: "claude", args: ["plugin", "marketplace", "list", "--json"] },
    { client: "claude", args: ["plugin", "list", "--json"] },
    { client: "claude", args: ["plugin", "marketplace", "update", "mirage"] },
    { client: "claude", args: ["plugin", "update", "--scope", "user", "mirage@mirage"] },
    { client: "claude", args: ["plugin", "list", "--json"] },
  ]);

  const fxHuman = createFakeClientEnv(t, happyState(writeAgyMiragePlugin(makeTempDir(t), "2.1.0")));
  const agyDir = writeAgyMiragePlugin(fxHuman.pluginsRoot, "2.0.0", { url: "https://github.com/Acrazie/mirage.git" });
  fxHuman.mutateState((s) => {
    Object.assign(s, happyState(agyDir, { codexMkt: "custom-mirage", claudeMkt: "team-mirage" }));
    if (s.antigravity?.list?.[1]) s.antigravity.list[1].version = "2.1.0";
  });
  const humanRun = runScript(["--ref", "v2.3.0"], fxHuman.env);
  assert.equal(humanRun.status, 0, humanRun.stderr);
  assert.match(humanRun.stdout, /antigravity: updated \(2\.1\.0 -> 2\.3\.0\)/);
  assert.match(humanRun.stdout, /codex: updated \(2\.1\.0 -> 2\.3\.0\)/);
  assert.match(humanRun.stdout, /claude: updated \(2\.1\.0 -> 2\.3\.0\)/);
  assert.match(humanRun.stdout, /fresh session/i);
  assert.ok(
    fxHuman.readCalls().some((c) => c.client === "antigravity" && c.args[2] === "https://github.com/Acrazie/mirage/tree/v2.3.0/mirage"),
  );
  assert.ok(
    fxHuman.readCalls().some((c) => c.client === "codex" && c.args.join(" ") === "plugin marketplace upgrade custom-mirage"),
  );
  assert.ok(
    fxHuman.readCalls().some((c) => c.client === "claude" && c.args.join(" ") === "plugin update --scope user mirage@team-mirage"),
  );

  const fxSubset = createFakeClientEnv(t, happyState("/unused"));
  const subsetRun = runScript(["--client", "codex", "--json"], fxSubset.env);
  assert.equal(subsetRun.status, 0);
  const subsetReport = JSON.parse(subsetRun.stdout) as UpdateReport;
  assert.equal(subsetReport.antigravityRef, null);
  assert.deepEqual(subsetReport.results.map((r) => r.client), ["codex"]);

  const fxMismatch = createFakeClientEnv(t, {});
  const mismatchDir = writeAgyMiragePlugin(fxMismatch.pluginsRoot, "2.0.5");
  fxMismatch.mutateState((s) => Object.assign(s, happyState(mismatchDir)));
  const mismatchRun = runScript(["--client", "antigravity", "--json"], fxMismatch.env);
  assert.equal(mismatchRun.status, 0);
  assert.match((JSON.parse(mismatchRun.stdout) as UpdateReport).results[0]?.message ?? "", /version mismatch/);

  const postCases: Array<readonly [string, (s: FakeState) => void]> = [
    ["agy-empty-after", (s) => { if (s.antigravity) s.antigravity.afterList = []; }],
    ["agy-dup-after", (s) => { if (s.antigravity?.list?.[1]) s.antigravity.afterList = [s.antigravity.list[1], s.antigravity.list[1]]; }],
    ["codex-empty-after", (s) => { if (s.codex) s.codex.afterPlugins = { installed: [] }; }],
    ["codex-bad-installed-after", (s) => { if (s.codex) s.codex.afterPlugins = { installed: [{ pluginId: "mirage@mirage", name: "mirage", marketplaceName: "mirage" }] }; }],
    ["claude-wrong-scope-after", (s) => { if (s.claude) s.claude.afterPlugins = [{ id: "mirage@mirage", version: "2.3.0", scope: "project" }]; }],
    ["claude-extra-after", (s) => { if (s.claude) s.claude.afterPlugins = [{ id: "mirage@mirage", version: "2.3.0", scope: "user" }, { id: "mirage@other", version: "1.0.0", scope: "user" }]; }],
  ];
  for (const [label, patch] of postCases) {
    const fxPost = createFakeClientEnv(t, {});
    const pDir = writeAgyMiragePlugin(fxPost.pluginsRoot, "2.1.0");
    fxPost.mutateState((s) => {
      Object.assign(s, happyState(pDir));
      patch(s);
    });
    const client = label.split("-")[0] === "agy" ? "antigravity" : (label.split("-")[0] ?? "");
    const res = runScript(["--client", client, "--json"], fxPost.env);
    assert.equal(res.status, 1, label);
    assert.equal((JSON.parse(res.stdout) as UpdateReport).results[0]?.status, "error", label);
  }
});

test("CPU-02: --dry-run runs read-only list calls only", (t) => {
  const fx = createFakeClientEnv(t, {});
  const pluginDir = writeAgyMiragePlugin(fx.pluginsRoot, "2.1.0");
  fx.mutateState((s) => Object.assign(s, happyState(pluginDir)));

  const res = runScript(["--dry-run", "--json"], fx.env);
  assert.equal(res.status, 0, res.stderr);
  const report = JSON.parse(res.stdout) as UpdateReport;
  assert.equal(report.dryRun, true);
  assert.deepEqual(report.results.map((r) => r.status), ["dry_run", "dry_run", "dry_run"]);
  for (const call of fx.readCalls()) {
    assert.ok(call.args.includes("list"), `Unexpected mutating call during --dry-run: ${JSON.stringify(call)}`);
  }
});

test("CPU-03: rejects foreign ownership, unsafe paths, FIFOs, sibling escapes, flag-like names, and bad URLs", (t) => {
  for (const bad of [
    "http://github.com/Acrazie/mirage",
    "https://github.com:8443/Acrazie/mirage",
    "https://github.com/Acrazie/mirage.git/",
    "git@github.com:Acrazie/mirage.git",
    "https://user:pass@github.com/Acrazie/mirage",
    "https://github.com/Acrazie/mirage?ref=main",
    "https://github.com/Acrazie/mirage#top",
    "https://github.com./Acrazie/mirage",
    "https://github.com/Acrazie/mirage/extra",
    "https://github.com/Other/mirage",
    "",
    null,
  ]) {
    assert.equal(normalizeRepository(bad), null, `Expected null for ${JSON.stringify(bad)}`);
  }
  for (const good of [
    "Acrazie/mirage",
    "acrazie/mirage",
    "https://github.com/Acrazie/mirage",
    "https://github.com/Acrazie/mirage/",
    "https://github.com/Acrazie/mirage.git",
    { url: "https://github.com/Acrazie/mirage.git" },
  ]) {
    assert.equal(normalizeRepository(good), "acrazie/mirage", `Expected match for ${JSON.stringify(good)}`);
  }

  for (const badName of ["--all", "-x", ".", "..", "bad name", ""]) {
    assert.equal(isSafeMarketplaceName(badName), false, badName);
  }
  assert.equal(isSafeMarketplaceName("mirage"), true);
  assert.equal(isSafeMarketplaceName("team-mirage_1.0"), true);

  const realParent = fs.realpathSync(makeTempDir(t, "mirage-ancestor-real-"));
  const realPluginsRoot = path.join(realParent, "plugins");
  const realMirageDir = writeAgyMiragePlugin(realPluginsRoot, "2.1.0");
  const parentLink = path.join(makeTempDir(t, "mirage-ancestor-link-"), "parent-link");
  fs.symlinkSync(realParent, parentLink);
  const linkedAuthorizedRoot = path.join(parentLink, "plugins");
  assert.equal(
    verifyConfinedPluginDir(linkedAuthorizedRoot, path.join(linkedAuthorizedRoot, "mirage")),
    realMirageDir,
  );
  assert.equal(
    verifyConfinedPluginDir(linkedAuthorizedRoot, realMirageDir),
    realMirageDir,
  );
  assert.equal(readConfinedPluginManifest(linkedAuthorizedRoot, realMirageDir).name, "mirage");

  const agyCases: Array<readonly [string, (root: string) => { path: string; source: string; envRoot?: string }]> = [
    ["foreign-repo", (root) => ({ path: writeAgyMiragePlugin(root, "2.1.0", "https://github.com/evil/mirage"), source: "antigravity" })],
    ["missing-repo", (root) => ({ path: writeAgyMiragePlugin(root, "2.1.0", null), source: "antigravity" })],
    ["foreign-source", (root) => ({ path: writeAgyMiragePlugin(root, "2.1.0"), source: "third-party" })],
    ["symlink-entry", (root) => {
      const target = writeAgyMiragePlugin(makeTempDir(t), "2.1.0");
      const link = path.join(root, "mirage");
      fs.symlinkSync(target, link);
      return { path: link, source: "antigravity" };
    }],
    ["symlink-parent", (root) => {
      const outside = makeTempDir(t);
      const target = writeAgyMiragePlugin(outside, "2.1.0");
      const linkSub = path.join(root, "sub");
      fs.symlinkSync(outside, linkSub);
      return { path: path.join(linkSub, "mirage"), source: "antigravity" };
    }],
    ["symlink-manifest", (root) => {
      const dir = path.join(root, "mirage");
      fs.mkdirSync(dir, { recursive: true });
      const outsideFile = path.join(makeTempDir(t), "plugin.json");
      fs.writeFileSync(outsideFile, JSON.stringify({ name: "mirage", repository: "Acrazie/mirage" }));
      fs.symlinkSync(outsideFile, path.join(dir, "plugin.json"));
      return { path: dir, source: "antigravity" };
    }],
    ["hardlink-manifest", (root) => {
      const dir = writeAgyMiragePlugin(root, "2.1.0");
      fs.linkSync(path.join(dir, "plugin.json"), path.join(dir, "plugin.json.bak"));
      return { path: dir, source: "antigravity" };
    }],
    ["fifo-manifest", (root) => {
      const dir = path.join(root, "mirage");
      fs.mkdirSync(dir, { recursive: true });
      execFileSync("mkfifo", [path.join(dir, "plugin.json")]);
      return { path: dir, source: "antigravity" };
    }],
    ["dir-manifest", (root) => {
      const dir = path.join(root, "mirage");
      fs.mkdirSync(path.join(dir, "plugin.json"), { recursive: true });
      return { path: dir, source: "antigravity" };
    }],
    ["dotdot-inside-root", (root) => {
      const dir = writeAgyMiragePlugin(root, "2.1.0");
      return { path: `${dir}/..`, source: "antigravity" };
    }],
    ["interior-double-slash", (root) => {
      writeAgyMiragePlugin(root, "2.1.0");
      return { path: `${root}//mirage`, source: "antigravity" };
    }],
    ["sibling-prefix-escape", (root) => {
      const sibling = `${root}-evil`;
      fs.mkdirSync(sibling, { recursive: true });
      t.after(() => fs.rmSync(sibling, { recursive: true, force: true }));
      const dir = writeAgyMiragePlugin(sibling, "2.1.0");
      return { path: dir, source: "antigravity" };
    }],
    ["outside-root", () => ({ path: writeAgyMiragePlugin(makeTempDir(t), "2.1.0"), source: "antigravity" })],
    ["empty-root-override", (root) => ({ path: writeAgyMiragePlugin(root, "2.1.0"), source: "antigravity", envRoot: "" })],
  ];

  for (const [label, setup] of agyCases) {
    const fx = createFakeClientEnv(t, {});
    const { path: p, source, envRoot } = setup(fx.pluginsRoot);
    fx.mutateState((s) => {
      s.antigravity = { list: [{ name: "mirage", source, version: "2.1.0", path: p }] };
    });
    const env = envRoot !== undefined ? { ...fx.env, MIRAGE_AGY_PLUGINS_ROOT: envRoot } : fx.env;
    const res = runScript(["--client", "antigravity", "--json"], env);
    assert.equal(res.status, 1, label);
    assert.equal((JSON.parse(res.stdout) as UpdateReport).results[0]?.status, "blocked_ownership", label);
    assert.ok(fx.readCalls().every((c) => c.args.includes("list")), `${label} mutated`);
  }

  const codexBadCases: Array<readonly [string, Record<string, unknown>]> = [
    ["hijacked-0-plugins", {
      marketplaces: { marketplaces: [{ name: "mirage", marketplaceSource: { sourceType: "git", source: "https://github.com/evil/mirage.git" } }] },
      plugins: { installed: [] },
    }],
    ["hijacked-1-plugin", {
      marketplaces: { marketplaces: [{ name: "mirage", marketplaceSource: { sourceType: "git", source: "https://github.com/evil/mirage.git" } }] },
      plugins: { installed: [{ pluginId: "mirage@mirage", name: "mirage", marketplaceName: "mirage", installed: true, version: "2.1.0" }] },
    }],
    ["marketplace-mismatch", {
      marketplaces: { marketplaces: [{ name: "mirage", marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" } }] },
      plugins: { installed: [{ pluginId: "mirage@other", name: "mirage", marketplaceName: "other", installed: true, version: "2.1.0" }] },
    }],
    ["pluginId-mismatch", {
      marketplaces: { marketplaces: [{ name: "mirage", marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" } }] },
      plugins: { installed: [{ pluginId: "mirage@evil", name: "mirage", marketplaceName: "mirage", installed: true, version: "2.1.0" }] },
    }],
    ["flag-like-name", {
      marketplaces: { marketplaces: [{ name: "--all", marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" } }] },
      plugins: { installed: [{ pluginId: "mirage@--all", name: "mirage", marketplaceName: "--all", installed: true, version: "2.1.0" }] },
    }],
    ["dotdot-name", {
      marketplaces: { marketplaces: [{ name: "..", marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" } }] },
      plugins: { installed: [{ pluginId: "mirage@..", name: "mirage", marketplaceName: "..", installed: true, version: "2.1.0" }] },
    }],
  ];
  for (const [label, codexState] of codexBadCases) {
    const fx = createFakeClientEnv(t, { codex: codexState });
    const res = runScript(["--client", "codex", "--json"], fx.env);
    assert.equal(res.status, 1, label);
    assert.equal((JSON.parse(res.stdout) as UpdateReport).results[0]?.status, "blocked_ownership", label);
    assert.ok(fx.readCalls().every((c) => c.args.includes("list")), `${label} mutated`);
  }

  const claudeBadCases: Array<readonly [string, Record<string, unknown>]> = [
    ["hijacked-0-plugins", {
      marketplaces: [{ name: "mirage", source: "github", repo: "evil/mirage" }],
      plugins: [],
    }],
    ["hijacked-1-plugin", {
      marketplaces: [{ name: "mirage", source: "github", repo: "evil/mirage" }],
      plugins: [{ id: "mirage@mirage", version: "2.1.0", scope: "user" }],
    }],
    ["non-github-source", {
      marketplaces: [{ name: "mirage", source: "local", repo: "Acrazie/mirage" }],
      plugins: [{ id: "mirage@mirage", version: "2.1.0", scope: "user" }],
    }],
    ["managed-scope", {
      marketplaces: [{ name: "mirage", source: "github", repo: "Acrazie/mirage" }],
      plugins: [{ id: "mirage@mirage", version: "2.1.0", scope: "managed" }],
    }],
    ["unknown-scope", {
      marketplaces: [{ name: "mirage", source: "github", repo: "Acrazie/mirage" }],
      plugins: [{ id: "mirage@mirage", version: "2.1.0", scope: "global" }],
    }],
    ["flag-like-name", {
      marketplaces: [{ name: "--remove", source: "github", repo: "Acrazie/mirage" }],
      plugins: [{ id: "mirage@--remove", version: "2.1.0", scope: "user" }],
    }],
    ["dot-name", {
      marketplaces: [{ name: ".", source: "github", repo: "Acrazie/mirage" }],
      plugins: [{ id: "mirage@.", version: "2.1.0", scope: "user" }],
    }],
  ];
  for (const [label, claudeState] of claudeBadCases) {
    const fx = createFakeClientEnv(t, { claude: claudeState });
    const res = runScript(["--client", "claude", "--json"], fx.env);
    assert.equal(res.status, 1, label);
    assert.equal((JSON.parse(res.stdout) as UpdateReport).results[0]?.status, "blocked_ownership", label);
    assert.ok(fx.readCalls().every((c) => c.args.includes("list")), `${label} mutated`);
  }
});

test("CPU-04: refuses duplicate providers and duplicate marketplaces across all three clients", (t) => {
  const fx = createFakeClientEnv(t, {});
  const dir1 = writeAgyMiragePlugin(fx.pluginsRoot, "2.1.0");
  fx.mutateState((s) => {
    s.antigravity = {
      list: [
        { name: "mirage", source: "antigravity", version: "2.1.0", path: dir1 },
        { name: "mirage", source: "antigravity", version: "2.2.0", path: dir1 },
      ],
    };
    s.codex = {
      marketplaces: {
        marketplaces: [
          { name: "mirage", marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage.git" } },
          { name: "mirage-2", marketplaceSource: { sourceType: "git", source: "https://github.com/Acrazie/mirage" } },
        ],
      },
      plugins: {
        installed: [
          { pluginId: "mirage@mirage", name: "mirage", marketplaceName: "mirage", installed: true, version: "2.1.0" },
        ],
      },
    };
    s.claude = {
      marketplaces: [
        { name: "mirage", source: "github", repo: "Acrazie/mirage" },
      ],
      plugins: [
        { id: "mirage@mirage", version: "2.0.0", scope: "user" },
        { id: "mirage@mirage", version: "2.1.0", scope: "project" },
      ],
    };
  });

  const res = runScript(["--json"], fx.env);
  assert.equal(res.status, 1);
  const report = JSON.parse(res.stdout) as UpdateReport;
  assert.deepEqual(
    report.results.map((r) => [r.client, r.status]),
    [
      ["antigravity", "blocked_duplicate"],
      ["codex", "blocked_duplicate"],
      ["claude", "blocked_duplicate"],
    ],
  );
  assert.ok(fx.readCalls().every((c) => c.args.includes("list")));
});

test("CPU-05: handles missing CLIs, uninstalled providers, bad JSON shapes, continuation, and invalid flags", (t) => {
  const emptyDir = makeTempDir(t);
  const missingEnv = {
    PATH: emptyDir,
    HOME: emptyDir,
    MIRAGE_AGY_BIN: "",
    MIRAGE_CODEX_BIN: emptyDir,
    MIRAGE_CLAUDE_BIN: path.join(emptyDir, "missing-claude"),
  };
  const autoMissing = runScript(["--json"], missingEnv);
  assert.equal(autoMissing.status, 0);
  assert.deepEqual(
    (JSON.parse(autoMissing.stdout) as UpdateReport).results.map((r) => r.status),
    ["skipped_missing_cli", "skipped_missing_cli", "skipped_missing_cli"],
  );
  const explicitMissing = runScript(["--client", "codex", "--json"], missingEnv);
  assert.equal(explicitMissing.status, 1);
  assert.equal((JSON.parse(explicitMissing.stdout) as UpdateReport).results[0]?.status, "skipped_missing_cli");

  const fxUninstalled = createFakeClientEnv(t, {
    antigravity: { list: [] },
    codex: { marketplaces: { marketplaces: [] }, plugins: { installed: [] } },
    claude: { marketplaces: [], plugins: [] },
  });
  const uninstalledRes = runScript(["--json"], fxUninstalled.env);
  assert.equal(uninstalledRes.status, 0);
  assert.deepEqual(
    (JSON.parse(uninstalledRes.stdout) as UpdateReport).results.map((r) => r.status),
    ["skipped_not_installed", "skipped_not_installed", "skipped_not_installed"],
  );

  const fxBadJson = createFakeClientEnv(t, {
    antigravity: { rawResponses: { "plugin list --json": "{not-json" } },
    codex: {
      marketplaces: { marketplaces: "bad" },
      plugins: { installed: [] },
    },
    claude: {
      marketplaces: [],
      plugins: [],
    },
  });
  const badJsonRes = runScript(["--json"], fxBadJson.env);
  assert.equal(badJsonRes.status, 1);
  assert.deepEqual(
    (JSON.parse(badJsonRes.stdout) as UpdateReport).results.map((r) => [r.client, r.status]),
    [
      ["antigravity", "error"],
      ["codex", "error"],
      ["claude", "skipped_not_installed"],
    ],
  );

  const codexBadShapes: Array<readonly [string, Record<string, unknown>]> = [
    ["omitted-installed", { marketplaces: { marketplaces: [] }, plugins: { installed: [{ pluginId: "mirage@mirage", name: "mirage", marketplaceName: "mirage" }] } }],
    ["non-boolean-installed", { marketplaces: { marketplaces: [] }, plugins: { installed: [{ pluginId: "mirage@mirage", name: "mirage", marketplaceName: "mirage", installed: "yes" }] } }],
    ["non-string-pluginId", { marketplaces: { marketplaces: [] }, plugins: { installed: [{ pluginId: 42, name: "mirage", installed: true }] } }],
  ];
  for (const [label, codexCfg] of codexBadShapes) {
    const fx = createFakeClientEnv(t, { codex: codexCfg });
    const res = runScript(["--client", "codex", "--json"], fx.env);
    assert.equal(res.status, 1, label);
    assert.equal((JSON.parse(res.stdout) as UpdateReport).results[0]?.status, "error", label);
  }

  const fxClaudeBadId = createFakeClientEnv(t, {
    claude: { marketplaces: [], plugins: [{ id: 123, scope: "user" }] },
  });
  assert.equal(runScript(["--client", "claude", "--json"], fxClaudeBadId.env).status, 1);

  for (const badArgs of [
    ["--ref", ""],
    ["--ref", "../evil"],
    ["--ref", "/main"],
    ["--ref", "main/"],
    ["--ref", "main//x"],
    ["--ref", "main."],
    ["--ref", "main.lock"],
    ["--ref", "a/b.lock/c"],
    ["--ref", "a/.hidden"],
    ["--ref", "main", "--ref", "v2.3.0"],
    ["--client", "codex", "--ref", "../evil"],
    ["--client", ""],
    ["--client", "codex,"],
    ["--client", "codex,unknown"],
    ["--unknown-flag"],
    ["--ref"],
    ["positional"],
  ]) {
    assert.throws(() => parseCliArgs(badArgs), `Expected usage error for ${JSON.stringify(badArgs)}`);
    const res = runScript(badArgs, fxUninstalled.env);
    assert.equal(res.status, 2, `Expected exit 2 for ${JSON.stringify(badArgs)}`);
  }
});
