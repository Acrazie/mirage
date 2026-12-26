import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { images } from "../.dagger/src/images.ts";

const scripts = ["lint-shell", "lint-workflows", "python-tests", "repo-checks", "statechart-tests", "tool-runtime", "watch-pr"];
const architectures = { amd64: "x64", arm64: "arm64" };
const digest = value => createHash("sha256").update(value).digest("hex");
const config = path => JSON.parse(readFileSync(path, "utf8"));

function requireCheck(ok, message) {
  if (!ok) throw new Error(message);
}

function run(cmd, args, options = {}) {
  const { capture = false, ...spawnOptions } = options;
  const result = spawnSync(cmd, args, { encoding: "utf8", stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    maxBuffer: 8_000_000, ...spawnOptions });
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed: ${result.error ?? result.signal ?? result.status}`);
  return result.stdout?.trim();
}

function trackedDigest(root, files) {
  return digest(JSON.stringify(files.map(file => {
    const path = join(root, file);
    const stat = lstatSync(path);
    requireCheck(stat.isFile() || stat.isSymbolicLink(), `Unexpected tracked file type: ${file}`);
    return [file, stat.isSymbolicLink() ? "symlink" : stat.mode & 0o111,
      digest(stat.isSymbolicLink() ? readlinkSync(path) : readFileSync(path))];
  })));
}

function inventory(root, dir = root) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    const rel = relative(root, path);
    if (entry.isDirectory()) {
      if (["node_modules", ".dagger/node_modules", ".dagger/sdk"].includes(rel)) return [];
      return inventory(root, path);
    }
    return [rel];
  }).sort();
}

function verifyLocks(root) {
  for (const dir of [root, join(root, ".dagger")]) {
    const manifest = config(join(dir, "package.json"));
    const lock = Bun.JSONC.parse(readFileSync(join(dir, "bun.lock"), "utf8"));
    for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      const pairs = value => JSON.stringify(Object.entries(value ?? {}).sort());
      requireCheck(pairs(manifest[section]) === pairs(lock.workspaces?.[""]?.[section]), `Manifest and lockfile disagree: ${dir} ${section}`);
    }
  }
}

async function verifyPins() {
  const { parse } = await import("yaml");
  const module = config("dagger.json");
  const sdk = config(".dagger/package.json");
  const root = config("package.json");
  const workflow = parse(readFileSync(".github/workflows/ci.yml", "utf8"));
  const action = parse(readFileSync(".github/actions/native-ci/action.yml", "utf8"));
  requireCheck(module.sdk?.source === "typescript" && module.source === ".dagger" &&
    sdk.dependencies?.typescript === "5.9.3", "Dagger module or isolated TypeScript drift");
  const bunVersion = sdk.dagger.runtime?.match(/^bun@(\d+\.\d+\.\d+)$/u)?.[1];
  requireCheck(bunVersion === Bun.version && root.engines?.bun === ">=1.5.0" &&
    root.devDependencies?.["@types/bun"] === bunVersion, "Bun runtime, types or minimum drift");
  requireCheck(images.bun.startsWith(`oven/bun:${bunVersion}-slim@`) &&
    (images.sdk.startsWith(`oven/bun:${bunVersion}-slim@`) || images.sdk.startsWith(`oven/bun:${bunVersion}-alpine@`)) &&
    sdk.dagger.baseImage === images.sdk, "Bun or SDK image version drift");
  for (const [major, ref] of [[24, images.node24], [26, images.node26]]) {
    requireCheck(ref.startsWith(`node:${major}-slim@`), `Node ${major} branch drift`);
  }
  requireCheck(readFileSync(".node-version", "utf8").trim() === "26", "Local Node branch drift");
  requireCheck(Object.values(images).every(ref => /@sha256:[a-f0-9]{64}$/u.test(ref)), "Unpinned OCI index");
  for (const lane of ["amd64", "arm64"]) {
    const checkout = workflow.jobs?.[lane]?.steps?.[0];
    requireCheck(checkout?.uses === "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" &&
      checkout.with?.["persist-credentials"] === false, `Checkout 7.0.1 release or credential policy drift: ${lane}`);
  }
  const dagger = action.runs?.steps?.[0];
  requireCheck(dagger?.uses === "dagger/dagger-for-github@27b130bf0f79a7f6fbbbe0fbca6760dc9bb40a77" &&
    dagger.with?.version === module.engineVersion, "Dagger action release, CLI or engine drift");
}

async function verifySdk(files, before, order) {
  const root = process.cwd();
  const confirm = phase => {
    requireCheck(trackedDigest(root, files) === before, `Tracked input drift after ${phase}`);
    requireCheck(JSON.stringify(inventory(root)) === JSON.stringify([...files].sort()), `Unexpected workspace files after ${phase}`);
  };
  run("bun", ["run", "check:envs"]);
  verifyLocks(root);
  confirm("preflight");
  const checkSdk = () => {
    run("bun", ["run", "dagger:develop"]);
    confirm("SDK generation");
    requireCheck(run("bun", [".dagger/node_modules/typescript/bin/tsc", "--version"], { capture: true }) === "Version 5.9.3",
      "Wrong SDK TypeScript version");
    run("bun", [".dagger/node_modules/typescript/bin/tsc", "--project", ".dagger/tsconfig.json", "--noEmit"]);
  };
  for (const scope of order) {
    const sdk = scope === "sdk";
    const cwd = sdk ? join(root, ".dagger") : root;
    const flags = ["install", "--frozen-lockfile"];
    if (sdk) flags.push("--ignore-scripts");
    if (order[0] === "root") flags.push("--offline");
    run("bun", flags,
      { cwd, env: { ...process.env, BUN_INSTALL_CACHE_DIR: `/caches/${scope}` } });
    confirm(`${scope} frozen install`);
    if (sdk) checkSdk();
    else run("bun", ["check", "--no-script"]);
  }
  await verifyPins();
  run("bun", ["run", "check:docs"]);
  confirm("typechecking and documentation");
}

function inspectImages(arch) {
  for (const [name, ref] of Object.entries(images)) {
    const raw = run("docker", ["buildx", "imagetools", "inspect", ref, "--raw"], { capture: true });
    const data = JSON.parse(raw);
    const children = Object.fromEntries(Object.keys(architectures).map(expected => {
      const matches = data.manifests?.filter(entry => entry.platform?.os === "linux" && entry.platform.architecture === expected);
      requireCheck(matches?.length === 1 && /^sha256:[a-f0-9]{64}$/u.test(matches[0].digest), `Missing or ambiguous OCI child: ${name} ${expected}`);
      return [expected, matches[0].digest];
    }));
    console.log(JSON.stringify({ image: name, ref, children, native: children[arch] }));
  }
}

function bindCheckout() {
  const head = run("git", ["rev-parse", "HEAD"], { capture: true });
  const tree = run("git", ["rev-parse", "HEAD^{tree}"], { capture: true });
  const env = process.env;
  const event = config(env.GITHUB_EVENT_PATH);
  requireCheck(head === env.GITHUB_SHA && env.GITHUB_RUN_ID && env.GITHUB_RUN_ATTEMPT, "Wrong GitHub checkout or attempt");
  if (env.GITHUB_EVENT_NAME === "pull_request") {
    const parents = run("git", ["show", "-s", "--format=%P", "HEAD"], { capture: true }).split(" ");
    requireCheck(parents.length === 2 && parents[0] === event.pull_request.base.sha &&
      parents[1] === event.pull_request.head.sha, "Unexpected PR merge tree inputs");
  }
  console.log(JSON.stringify({ repository: env.GITHUB_REPOSITORY, event: env.GITHUB_EVENT_NAME,
    run: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT, ref: env.GITHUB_REF, head, tree,
    base: event.pull_request?.base.sha, candidate: event.pull_request?.head.sha }));
}

function main(arch) {
  requireCheck(process.platform === "linux" && process.arch === architectures[arch] && Bun.version === "1.5.0",
    "Wrong native CI runner or Bun identity");
  bindCheckout();
  requireCheck(!run("git", ["status", "--porcelain"], { capture: true }), "CI requires a clean checkout");
  const files = run("git", ["ls-files", "-z"], { capture: true }).split("\0").filter(Boolean);
  const before = trackedDigest(process.cwd(), files);
  const scratch = mkdtempSync(join(tmpdir(), "mirage-ci-sdk-"));
  const cache = join(scratch, "caches");
  mkdirSync(cache);
  const expectedDagger = config("dagger.json").engineVersion;
  requireCheck(run("dagger", ["version"], { capture: true }).startsWith(`dagger ${expectedDagger} `), "Wrong Dagger CLI version");
  requireCheck(config(".dagger/package.json").dagger.baseImage === images.sdk, "SDK base digest drift");
  try {
    inspectImages(arch);
    for (const order of [["sdk", "root"], ["root", "sdk"]]) {
      const staging = join(scratch, order[0]);
      const manifest = join(scratch, "tracked.json");
      writeFileSync(manifest, JSON.stringify(files));
      for (const file of files) {
        const path = join(staging, file);
        mkdirSync(dirname(path), { recursive: true });
        cpSync(file, path, { verbatimSymlinks: true });
      }
      run("docker", ["run", "--rm", "--workdir", "/src", "--env", "DAGGER_NO_NAG=1",
        "-v", `${staging}:/src`, "-v", `${cache}:/caches`, "-v", `${manifest}:/tracked.json:ro`,
        "-v", "/var/run/docker.sock:/var/run/docker.sock",
        "-v", `${Bun.which("docker")}:/usr/local/bin/docker:ro`,
        "-v", `${Bun.which("dagger")}:/usr/local/bin/dagger:ro`,
        "--entrypoint", "bun", images.sdk, "scripts/check-ci-native.mjs", "sdk", before, ...order]);
    }
    const sdk = JSON.parse(run("dagger", ["--progress", "plain", "call", "sdk-runtime"], { capture: true }));
    requireCheck(sdk.bun === Bun.version && sdk.platform === "linux" && sdk.arch === process.arch, "Wrong Dagger SDK runtime");
    console.log(JSON.stringify({ sdk, dagger: expectedDagger, sourceSha256: before }));
    const listed = run("dagger", ["--progress", "plain", "check", "--list"], { capture: true });
    const observed = [...listed.matchAll(/^mirage:([\w-]+)\s*$/gmu)].map(match => match[1]).sort();
    requireCheck(JSON.stringify(observed) === JSON.stringify(scripts), `Wrong Dagger check inventory: ${observed.join(", ")}`);
    run("dagger", ["--progress", "plain", "check"]);
    requireCheck(trackedDigest(process.cwd(), files) === before, "Tracked checkout drift during CI");
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const [mode, before, ...order] = process.argv.slice(2);
if (mode === "sdk") await verifySdk(config("/tracked.json"), before, order);
else main(mode);
