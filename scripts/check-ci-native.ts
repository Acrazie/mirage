import { spawnSync } from "node:child_process";
import type { SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { expectedSuites, reconcileSuites } from "./test-suite-inventory.ts";
import type { SuiteInventory, SuiteReceipt } from "./test-suite-inventory.ts";
import { retainEvidence } from "./ci-evidence-files.ts";

const EXPECTED_DAGGER_CHECKS = ["lint-shell", "lint-workflows", "repo-checks", "tool-runtime"];
const EXPECTED_IMAGE_KEYS = ["actionlint", "bun", "node24", "node26", "sdk", "shellcheck"];
const architectures: Record<string, string> = { amd64: "x64", arm64: "arm64" };
const digest = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex");
const config = (path: string): Record<string, unknown> => JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;

function requireCheck(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function parseImagesFile(source: string): Record<string, string> {
  const blockMatch = /export\s+const\s+images\s*=\s*\{([\s\S]*?)\}\s*as\s+const\s*;?/u.exec(source);
  requireCheck(blockMatch?.[1] !== undefined, "Unable to locate export const images object in .dagger/src/images.ts");
  const result: Record<string, string> = {};
  for (const rawLine of blockMatch[1].split(/\r?\n/u)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("//")) continue;
    const entryMatch = /^(\w+):\s*"([^"]+)",?$/u.exec(trimmed);
    requireCheck(entryMatch?.[1] !== undefined && entryMatch[2] !== undefined, `Unparsed entry in .dagger/src/images.ts: ${trimmed}`);
    const key = entryMatch[1];
    const ref = entryMatch[2];
    requireCheck(!Object.hasOwn(result, key), `Duplicate image key in .dagger/src/images.ts: ${key}`);
    result[key] = ref;
  }
  return result;
}

function loadImages(rootDir = "."): Record<string, string> {
  return parseImagesFile(readFileSync(join(rootDir, ".dagger/src/images.ts"), "utf8"));
}

function run(cmd: string, args: string[], options: { capture?: boolean } & Partial<SpawnSyncOptionsWithStringEncoding> = {}): string {
  const { capture = false, ...spawnOptions } = options;
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    maxBuffer: 8_000_000,
    ...spawnOptions,
  });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed: ${result.error?.message ?? result.signal ?? result.status}`);
  }
  return (result.stdout ?? "").trim();
}

function trackedDigest(root: string, files: string[]): string {
  return digest(
    JSON.stringify(
      files.map((file) => {
        const filePath = join(root, file);
        const stat = lstatSync(filePath);
        requireCheck(stat.isFile() || stat.isSymbolicLink(), `Unexpected tracked file type: ${file}`);
        return [
          file,
          stat.isSymbolicLink() ? "symlink" : stat.mode & 0o111,
          digest(stat.isSymbolicLink() ? readlinkSync(filePath) : readFileSync(filePath)),
        ];
      }),
    ),
  );
}

function inventory(root: string, dir: string = root): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const filePath = join(dir, entry.name);
      const rel = relative(root, filePath);
      if (entry.isDirectory()) {
        if (["node_modules", ".dagger/node_modules", ".dagger/sdk"].includes(rel)) return [];
        return inventory(root, filePath);
      }
      return [rel];
    })
    .sort();
}

function verifyLocks(root: string): void {
  for (const dir of [root, join(root, ".dagger")]) {
    const manifest = config(join(dir, "package.json"));
    const lock = Bun.JSONC.parse(readFileSync(join(dir, "bun.lock"), "utf8")) as Record<string, unknown>;
    const workspaces = isRecord(lock.workspaces) && isRecord(lock.workspaces[""]) ? lock.workspaces[""] : {};
    for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      const pairs = (value: unknown): string =>
        JSON.stringify(Object.entries(isRecord(value) ? value : {}).sort());
      requireCheck(
        pairs(manifest[section]) === pairs(workspaces[section]),
        `Manifest and lockfile disagree: ${dir} ${section}`,
      );
    }
  }
}

async function verifyPins(): Promise<void> {
  const { parse } = await import("yaml");
  const images = loadImages();
  const observedKeys = Object.keys(images).sort();
  requireCheck(
    JSON.stringify(observedKeys) === JSON.stringify(EXPECTED_IMAGE_KEYS),
    `Unexpected image key set: got [${observedKeys.join(", ")}], expected [${EXPECTED_IMAGE_KEYS.join(", ")}]`,
  );
  const moduleCfg = config("dagger.json");
  const sdk = config(".dagger/package.json");
  const root = config("package.json");
  const workflow = parse(readFileSync(".github/workflows/ci.yml", "utf8")) as Record<string, unknown>;
  const action = parse(readFileSync(".github/actions/native-ci/action.yml", "utf8")) as Record<string, unknown>;
  const moduleSdk = isRecord(moduleCfg.sdk) ? moduleCfg.sdk : {};
  const sdkDeps = isRecord(sdk.dependencies) ? sdk.dependencies : {};
  requireCheck(
    moduleSdk.source === "typescript" && moduleCfg.source === ".dagger" && sdkDeps.typescript === "5.9.3",
    "Dagger module or isolated TypeScript drift",
  );
  const sdkDagger = isRecord(sdk.dagger) ? sdk.dagger : {};
  const rootEngines = isRecord(root.engines) ? root.engines : {};
  const rootDevDeps = isRecord(root.devDependencies) ? root.devDependencies : {};
  const runtimeStr = typeof sdkDagger.runtime === "string" ? sdkDagger.runtime : "";
  const bunVersion = runtimeStr.match(/^bun@(\d+\.\d+\.\d+)$/u)?.[1];
  requireCheck(
    bunVersion === Bun.version && rootEngines.bun === ">=1.5.0" && rootDevDeps["@types/bun"] === bunVersion,
    "Bun runtime, types or minimum drift",
  );
  const bunImg = images.bun ?? "";
  const sdkImg = images.sdk ?? "";
  requireCheck(
    bunImg.startsWith(`oven/bun:${bunVersion}-slim@`) &&
      (sdkImg.startsWith(`oven/bun:${bunVersion}-slim@`) || sdkImg.startsWith(`oven/bun:${bunVersion}-alpine@`)) &&
      sdkDagger.baseImage === sdkImg,
    "Bun or SDK image version drift",
  );
  for (const [major, ref] of [
    [24, images.node24 ?? ""],
    [26, images.node26 ?? ""],
  ] as const) {
    requireCheck(ref.startsWith(`node:${major}-slim@`), `Node ${major} branch drift`);
  }
  requireCheck(readFileSync(".node-version", "utf8").trim() === "26", "Local Node branch drift");
  requireCheck(Object.values(images).every((ref) => /@sha256:[a-f0-9]{64}$/u.test(ref)), "Unpinned OCI index");
  const jobs = isRecord(workflow.jobs) ? workflow.jobs : {};
  for (const lane of ["amd64", "arm64"]) {
    const job = isRecord(jobs[lane]) ? jobs[lane] : {};
    const steps = Array.isArray(job.steps) ? job.steps : [];
    const checkout = isRecord(steps[0]) ? steps[0] : {};
    const checkoutWith = isRecord(checkout.with) ? checkout.with : {};
    requireCheck(
      checkout.uses === "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" &&
        checkoutWith["persist-credentials"] === false,
      `Checkout 7.0.1 release or credential policy drift: ${lane}`,
    );
  }
  const runs = isRecord(action.runs) ? action.runs : {};
  const actionSteps = Array.isArray(runs.steps) ? runs.steps : [];
  const daggerStep = isRecord(actionSteps[0]) ? actionSteps[0] : {};
  const daggerWith = isRecord(daggerStep.with) ? daggerStep.with : {};
  requireCheck(
    daggerStep.uses === "dagger/dagger-for-github@27b130bf0f79a7f6fbbbe0fbca6760dc9bb40a77" &&
      daggerWith.version === moduleCfg.engineVersion,
    "Dagger action release, CLI or engine drift",
  );
  const uploadStep = isRecord(actionSteps[2]) ? actionSteps[2] : {};
  requireCheck(
    uploadStep.uses === "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9",
    "Evidence upload action release drift",
  );
  const releaseRaw = readFileSync(".github/workflows/release.yml", "utf8");
  const releaseWorkflow = parse(releaseRaw) as Record<string, unknown>;
  const releaseJobs = isRecord(releaseWorkflow.jobs) ? releaseWorkflow.jobs : {};
  for (const jobName of ["plan", "publish"]) {
    const job = isRecord(releaseJobs[jobName]) ? releaseJobs[jobName] : {};
    const steps = Array.isArray(job.steps) ? job.steps : [];
    const checkout = steps
      .map((s) => (isRecord(s) ? s : {}))
      .find((s) => typeof s.uses === "string" && s.uses.startsWith("actions/checkout@"));
    const checkoutWith = isRecord(checkout?.with) ? checkout.with : {};
    requireCheck(
      checkout?.uses === "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" &&
        checkoutWith["persist-credentials"] === false,
      `Release workflow checkout pin or credential policy drift: ${jobName}`,
    );
  }
  const publishJob = isRecord(releaseJobs.publish) ? releaseJobs.publish : {};
  const publishSteps = Array.isArray(publishJob.steps) ? publishJob.steps : [];
  const appTokenStep = publishSteps
    .map((s) => (isRecord(s) ? s : {}))
    .find((s) => typeof s.uses === "string" && s.uses.startsWith("actions/create-github-app-token@"));
  requireCheck(
    appTokenStep?.uses === "actions/create-github-app-token@acaece7d8da19e4b5d04e168913c70a76932682e",
    "Release workflow create-github-app-token pin drift",
  );
  requireCheck(
    releaseRaw.includes('GIT_CLIFF_VERSION="2.14.2"') &&
      releaseRaw.includes('GIT_CLIFF_SHA256="fa21e2fc70046fcfd0e43e5e4613873ab799aff3d9dc8559c00d31b270e417d0"'),
    "Release workflow git-cliff version or SHA-256 pin drift",
  );
}

async function verifySdk(files: string[], before: string, order: string[]): Promise<void> {
  const root = process.cwd();
  const confirm = (phase: string): void => {
    requireCheck(trackedDigest(root, files) === before, `Tracked input drift after ${phase}`);
    requireCheck(JSON.stringify(inventory(root)) === JSON.stringify([...files].sort()), `Unexpected workspace files after ${phase}`);
  };
  run("bun", ["run", "check:envs"]);
  verifyLocks(root);
  confirm("preflight");
  const checkSdk = (): void => {
    run("bun", ["run", "dagger:develop"]);
    confirm("SDK generation");
    requireCheck(
      run("bun", [".dagger/node_modules/typescript/bin/tsc", "--version"], { capture: true }) === "Version 5.9.3",
      "Wrong SDK TypeScript version",
    );
    run("bun", [".dagger/node_modules/typescript/bin/tsc", "--project", ".dagger/tsconfig.json", "--noEmit"]);
  };
  for (const scope of order) {
    const isSdk = scope === "sdk";
    const cwd = isSdk ? join(root, ".dagger") : root;
    const flags = ["install", "--frozen-lockfile"];
    if (isSdk) flags.push("--ignore-scripts");
    if (order[0] === "root") flags.push("--offline");
    run("bun", flags, { cwd, env: { ...process.env, BUN_INSTALL_CACHE_DIR: `/caches/${scope}` } });
    confirm(`${scope} frozen install`);
    if (isSdk) checkSdk();
    else run("bun", ["run", "check:types"]);
  }
  await verifyPins();
  run("bun", ["run", "check:docs"]);
  confirm("typechecking and documentation");
}

function inspectImages(arch: string, images: Record<string, string>): string {
  let sdkChild = "";
  for (const [name, ref] of Object.entries(images)) {
    const raw = run("docker", ["buildx", "imagetools", "inspect", ref, "--raw"], { capture: true });
    const data = JSON.parse(raw) as { manifests?: Array<{ platform?: { os?: string; architecture?: string }; digest?: string }> };
    const children: Record<string, string> = {};
    for (const expected of Object.keys(architectures)) {
      const matches = data.manifests?.filter(
        (entry) => entry.platform?.os === "linux" && entry.platform.architecture === expected,
      );
      const firstDigest = matches?.[0]?.digest;
      requireCheck(
        matches?.length === 1 && firstDigest !== undefined && /^sha256:[a-f0-9]{64}$/u.test(firstDigest),
        `Missing or ambiguous OCI child: ${name} ${expected}`,
      );
      children[expected] = firstDigest;
    }
    const nativeDigest = children[arch];
    console.log(JSON.stringify({ image: name, ref, children, native: nativeDigest }));
    if (name === "sdk" && nativeDigest) sdkChild = ref.replace(/@sha256:.+$/u, `@${nativeDigest}`);
  }
  requireCheck(sdkChild.length > 0, "Missing resolved SDK image child");
  return sdkChild;
}

function bindCheckout(): void {
  const head = run("git", ["rev-parse", "HEAD"], { capture: true });
  const tree = run("git", ["rev-parse", "HEAD^{tree}"], { capture: true });
  const env = process.env;
  const eventPath = env.GITHUB_EVENT_PATH ?? "";
  const event = config(eventPath);
  const pr = isRecord(event.pull_request) ? event.pull_request : {};
  const prBase = isRecord(pr.base) ? pr.base : {};
  const prHead = isRecord(pr.head) ? pr.head : {};
  requireCheck(head === env.GITHUB_SHA && env.GITHUB_RUN_ID && env.GITHUB_RUN_ATTEMPT, "Wrong GitHub checkout or attempt");
  if (env.GITHUB_EVENT_NAME === "pull_request") {
    const parents = run("git", ["show", "-s", "--format=%P", "HEAD"], { capture: true }).split(" ");
    requireCheck(parents.length === 2 && parents[0] === prBase.sha && parents[1] === prHead.sha, "Unexpected PR merge tree inputs");
  }
  console.log(
    JSON.stringify({
      repository: env.GITHUB_REPOSITORY,
      event: env.GITHUB_EVENT_NAME,
      run: env.GITHUB_RUN_ID,
      attempt: env.GITHUB_RUN_ATTEMPT,
      ref: env.GITHUB_REF,
      head,
      tree,
      base: prBase.sha,
      candidate: prHead.sha,
    }),
  );
}

function reconcileProof(proofPath: string, binding: { revision: string; attempt: string }, files: string[]): void {
  const projected = config(join(proofPath, "projection.json")) as Record<string, string>;
  const expectedFiles = files.filter((file) => !file.startsWith(".dagger/")).sort();
  requireCheck(
    JSON.stringify(Object.keys(projected).sort()) === JSON.stringify(expectedFiles),
    "Dagger projection has missing or untracked inputs",
  );
  for (const file of expectedFiles) {
    requireCheck(projected[file] === digest(readFileSync(file)), `Dagger projected input drift: ${file}`);
  }
  const outcomes = config(join(proofPath, "outcomes.json"));
  const outcomesProfiles = isRecord(outcomes.profiles) ? outcomes.profiles : {};
  const { revision, attempt } = binding;
  const platform = `linux-${process.arch}`;
  requireCheck(outcomes.revision === revision && outcomes.attempt === attempt, "Wrong exported Dagger attempt");
  const inventoryData = config("scripts/test-suite-inventory.json") as unknown as SuiteInventory;
  const profiles: Record<string, string[]> = { repo: ["node26"], tools: ["bun", "node24", "node26"] };
  const failures: string[] = [];
  for (const [profile, engines] of Object.entries(profiles)) {
    try {
      const directory = join(proofPath, profile);
      const runs = readdirSync(directory);
      const runName = runs[0];
      requireCheck(runs.length === 1 && runName !== undefined && runName.startsWith("mirage-matrix-"), `Expected one execution for ${profile}`);
      const runPath = join(directory, runName);
      const summary = config(join(runPath, "summary.json"));
      const summaryLanes = Array.isArray(summary.lanes) ? summary.lanes : null;
      requireCheck(
        summary.revision === revision && summary.attempt === attempt && summary.profile === profile && summary.platform === platform && summaryLanes !== null,
        "Incorrect suite summary binding",
      );
      requireCheck(
        JSON.stringify(summaryLanes.map((lane) => (isRecord(lane) ? lane.engine : undefined))) === JSON.stringify(engines),
        "Wrong engine list",
      );
      const suites = expectedSuites(inventoryData, platform, profile);
      for (const rawLane of summaryLanes) {
        const lane = rawLane as { engine: string; receipts: Array<SuiteReceipt & Record<string, unknown>> };
        const issues = reconcileSuites(suites, lane.receipts);
        requireCheck(issues.length === 0, issues.join("\n"));
        for (const [index, suite] of suites.entries()) {
          const receipt = lane.receipts[index];
          requireCheck(receipt !== undefined, `Missing receipt at index ${index}`);
          const actual = join(runPath, `${lane.engine}-${index + 1}`);
          const sourceRec = isRecord(receipt.source) ? receipt.source : {};
          requireCheck(
            receipt.suite === suite &&
              receipt.revision === revision &&
              receipt.attempt === attempt &&
              receipt.platform === platform &&
              receipt.runId === runName &&
              receipt.exitCode === 0 &&
              sourceRec.sha256 === projected[suite] &&
              receipt.reportSha256 === digest(readFileSync(join(actual, "report.xml"))) &&
              JSON.stringify(receipt) === JSON.stringify(config(join(actual, "receipt.json"))),
            `Wrong raw receipt binding: ${lane.engine} ${suite}`,
          );
        }
      }
      requireCheck(summary.ok === true && outcomesProfiles[profile] === 0, `Failed ${profile} execution`);
      console.log(`PASS ${profile}: ${suites.length} suite(s) per engine across ${engines.join(", ")}`);
    } catch (error) {
      failures.push(`${profile}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  requireCheck(failures.length === 0, failures.join("\n"));
}

function main(arch: string): void {
  const expectedArch = architectures[arch];
  requireCheck(
    expectedArch !== undefined && process.platform === "linux" && process.arch === expectedArch && Bun.version === "1.5.0",
    "Wrong native CI runner or Bun identity",
  );
  bindCheckout();
  requireCheck(!run("git", ["status", "--porcelain"], { capture: true }), "CI requires a clean checkout");
  const files = run("git", ["ls-files", "-z"], { capture: true }).split("\0").filter(Boolean);
  const before = trackedDigest(process.cwd(), files);
  const scratch = mkdtempSync(join(tmpdir(), "mirage-ci-sdk-"));
  const cache = join(scratch, "caches");
  const home = join(scratch, "home");
  mkdirSync(cache);
  mkdirSync(home);
  const uid = process.getuid?.();
  const gid = process.getgid?.();
  requireCheck(uid !== undefined && gid !== undefined, "Unable to read process uid/gid");
  const user = `${uid}:${gid}`;
  const dockerGroup = String(statSync("/var/run/docker.sock").gid);
  const expectedDagger = String(config("dagger.json").engineVersion ?? "");
  const images = loadImages();
  const sdkImage = images.sdk ?? "";
  try {
    requireCheck(run("dagger", ["version"], { capture: true }).startsWith(`dagger ${expectedDagger} `), "Wrong Dagger CLI version");
    const sdkPkg = config(".dagger/package.json");
    const sdkDagger = isRecord(sdkPkg.dagger) ? sdkPkg.dagger : {};
    requireCheck(sdkDagger.baseImage === sdkImage, "SDK base digest drift");
    const sdkChild = inspectImages(arch, images);
    for (const order of [
      ["sdk", "root"],
      ["root", "sdk"],
    ] as const) {
      const staging = join(scratch, order[0]);
      const manifest = join(scratch, "tracked.json");
      writeFileSync(manifest, JSON.stringify(files));
      for (const file of files) {
        const dest = join(staging, file);
        mkdirSync(dirname(dest), { recursive: true });
        cpSync(file, dest, { verbatimSymlinks: true });
      }
      run("docker", [
        "run",
        "--rm",
        "--workdir",
        "/src",
        "--env",
        "DAGGER_NO_NAG=1",
        "--user",
        user,
        "--group-add",
        dockerGroup,
        "--env",
        "HOME=/home/ci",
        "-v",
        `${home}:/home/ci`,
        "-v",
        `${staging}:/src`,
        "-v",
        `${cache}:/caches`,
        "-v",
        `${manifest}:/tracked.json:ro`,
        "-v",
        "/var/run/docker.sock:/var/run/docker.sock",
        "-v",
        `${Bun.which("docker") ?? "docker"}:/usr/local/bin/docker:ro`,
        "-v",
        `${Bun.which("dagger") ?? "dagger"}:/usr/local/bin/dagger:ro`,
        "--entrypoint",
        "bun",
        sdkImage,
        "scripts/check-ci-native.ts",
        "sdk",
        before,
        ...order,
      ]);
    }
    const sdk = JSON.parse(run("dagger", ["--progress", "plain", "call", "sdk-runtime"], { capture: true })) as {
      bun?: string;
      platform?: string;
      arch?: string;
      fingerprint?: string[];
    };
    requireCheck(sdk.bun === Bun.version && sdk.platform === "linux" && sdk.arch === process.arch, "Wrong Dagger SDK runtime");
    const fingerprint = run("docker", ["run", "--rm", "--entrypoint", "sha256sum", sdkChild, "/usr/local/bin/bun", "/etc/os-release"], {
      capture: true,
    })
      .split("\n")
      .map((line) => line.split(/\s/u)[0]);
    requireCheck(JSON.stringify(sdk.fingerprint) === JSON.stringify(fingerprint), "Dagger SDK base child fingerprint mismatch");
    console.log(JSON.stringify({ sdk, sdkChild, dagger: expectedDagger, sourceSha256: before }));
    const listed = run("dagger", ["--progress", "plain", "check", "--list"], { capture: true });
    const observed = [...listed.matchAll(/^mirage:([\w-]+)\s*$/gmu)].map((match) => match[1]).sort();
    requireCheck(
      JSON.stringify(observed) === JSON.stringify(EXPECTED_DAGGER_CHECKS),
      `Wrong Dagger check inventory: ${observed.join(", ")}`,
    );
    const revision = process.env.GITHUB_SHA ?? "";
    const attempt = `${process.env.GITHUB_REPOSITORY ?? ""}:${process.env.GITHUB_RUN_ID ?? ""}:${process.env.GITHUB_RUN_ATTEMPT ?? ""}:${arch}`;
    const evidence = join(process.env.RUNNER_TEMP ?? tmpdir(), `mirage-evidence-${arch}`);
    const raw = join(scratch, "raw-evidence");
    try {
      run("dagger", ["--progress", "plain", "call", "ci-evidence", "--revision", revision, "--attempt", attempt, "export", "--path", raw]);
    } finally {
      retainEvidence(raw, evidence);
    }
    reconcileProof(evidence, { revision, attempt }, files);
    run("dagger", ["--progress", "plain", "check", "mirage:lint-shell", "mirage:lint-workflows"]);
    requireCheck(trackedDigest(process.cwd(), files) === before, "Tracked checkout drift during CI");
  } catch (error) {
    try {
      rmSync(scratch, { recursive: true, force: true });
    } catch (cleanupError) {
      console.error("Could not remove the native CI workspace:", cleanupError instanceof Error ? cleanupError.message : String(cleanupError));
    }
    throw error;
  }
  rmSync(scratch, { recursive: true, force: true });
}

if (import.meta.main) {
  const [mode = "", before = "", ...order] = process.argv.slice(2);
  if (mode === "sdk") await verifySdk(config("/tracked.json") as unknown as string[], before, order);
  else main(mode);
}
