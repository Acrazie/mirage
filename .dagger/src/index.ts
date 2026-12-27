import {
  argument,
  check,
  Container,
  dag,
  Directory,
  func,
  object,
  ReturnType,
} from "@dagger.io/dagger"
import { images } from "./images.js"

const SHELL_SCRIPTS = [
  ".githooks/pre-push",
  ".githooks/commit-msg",
  "scripts/check.sh",
  "scripts/check-node-tests.sh",
  "scripts/check-bun-tests.sh",
  "mirage/skills/show-me-your-work/scripts/log.sh",
  "mirage/skills/mirage-mode/scripts/worktree-audit.sh",
]

@object()
export class Mirage {
  source: Directory

  constructor(
    @argument({
      defaultPath: "/",
      ignore: ["**/node_modules", ".git", ".dagger"],
    })
    source: Directory,
  ) {
    this.source = source
  }

  private async nodeBunBase(): Promise<Container> {
    const bunBin = dag
      .container()
      .from(images.bun)
      .file("/usr/local/bin/bun")

    return dag
      .container()
      .from(images.node26)
      .withExec([
        "sh",
        "-c",
        "apt-get update && apt-get install -y --no-install-recommends procps && rm -rf /var/lib/apt/lists/*",
      ])
      .withFile("/usr/local/bin/bun", bunBin)
      .withMountedCache(
        "/root/.bun/install/cache",
        dag.cacheVolume(`mirage-root-bun1.5.0-${await dag.defaultPlatform()}`),
      )
  }

  private installDependencies(container: Container): Container {
    return container
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src")
      .withExec(["bun", "scripts/check-bun-envs.ts", "--scope", "root"])
      .withExec(["bun", "install", "--frozen-lockfile"])
  }

  private fresh(container: Container): Container {
    return container.withEnvVariable("MIRAGE_CHECK_EXECUTION", crypto.randomUUID())
  }

  @func()
  async sdkRuntime(): Promise<string> {
    const sdk = globalThis as typeof globalThis & {
      Bun?: { version: string; file(path: string): Blob }
      process: { arch: string; platform: string; execPath: string }
    }
    if (!sdk.Bun) throw new Error("Dagger module must execute under Bun")
    const bun = sdk.Bun
    const fingerprint = await Promise.all([sdk.process.execPath, "/etc/os-release"].map(async path => {
      const bytes = await bun.file(path).arrayBuffer()
      return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map(byte => byte.toString(16).padStart(2, "0")).join("")
    }))
    return JSON.stringify({ bun: sdk.Bun.version, arch: sdk.process.arch, platform: sdk.process.platform, fingerprint })
  }

  @check()
  @func()
  async lintShell(): Promise<void> {
    await dag
      .container()
      .from(images.shellcheck)
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src")
      .withExec(["shellcheck", "--version"])
      .withExec(["shellcheck", ...SHELL_SCRIPTS])
      .sync()
  }

  @check()
  @func()
  async lintWorkflows(): Promise<void> {
    await dag
      .container()
      .from(images.actionlint)
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src")
      .withExec(["actionlint", "--version"])
      .withExec(["sh", "-c", "actionlint .github/workflows/*.yml"])
      .sync()
  }

  @check()
  @func()
  async repoChecks(): Promise<void> {
    await this.fresh(this.installDependencies(await this.nodeBunBase()))
      .withExec(["sh", "-ec", "bun check --no-script && bun run check:repo"])
      .sync()
  }

  @check()
  @func()
  async statechartTests(): Promise<void> {
    await this.fresh(await this.statechartContainer())
      .withExec(["bun", "scripts/check-matrix.mjs", "--profile", "statechart"])
      .sync()
  }

  private async statechartContainer(): Promise<Container> {
    const tools = (await this.nodeBunBase())
      .withExec(["apt-get", "update"])
      .withExec([
        "apt-get", "install", "-y", "--no-install-recommends",
        "default-jdk-headless", "curl", "ca-certificates", "unzip",
      ])
      .withEnvVariable("TLA2TOOLS", "/opt/tla2tools.jar")
      .withExec(["sh", "-ec", `
        curl -fsSL https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar -o "$TLA2TOOLS"
        echo "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88  $TLA2TOOLS" | sha256sum -c -
      `])
      .withExec(["sh", "-ec", `
        case "$(dpkg --print-architecture)" in
          amd64) arch=linux; sha=3013aba02bb8bf31b1cf8c9d956d60fb95bb1c10920dfe91abcaa59cb461ddac ;;
          arm64) arch=linux_aarch64; sha=b4bcf1d79f1b5859c04625058d3707701d87a65815f7f0686a1f14df821954c5 ;;
          *) exit 1 ;;
        esac
        name=lean-4.34.1-$arch
        curl -fsSL "https://github.com/leanprover/lean4/releases/download/v4.34.1/$name.zip" -o /tmp/lean.zip
        echo "$sha  /tmp/lean.zip" | sha256sum -c -
        unzip -q /tmp/lean.zip -d /opt
        mv "/opt/$name" /opt/lean
        rm /tmp/lean.zip
      `])
      .withEnvVariable("LEAN_SYSROOT", "/opt/lean")
      .withExec(["java", "-version"])

    return this.installDependencies(tools)
  }

  @check()
  @func()
  async watchPr(): Promise<void> {
    await this.fresh(await this.watchContainer())
      .withExec(["sh", "-ec", "bun /src/scripts/check-matrix.mjs --profile watch-pr && bun run typecheck"])
      .sync()
  }

  private async watchContainer(): Promise<Container> {
    return dag
      .container()
      .from(images.bun)
      .withMountedCache(
        "/root/.bun/install/cache",
        dag.cacheVolume(`mirage-watch-pr-bun1.5.0-${await dag.defaultPlatform()}`),
      )
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src/mirage/skills/mirage-mode/scripts")
      .withExec(["test", "-f", "bun.lock"])
      .withExec(["bun", "install", "--frozen-lockfile"])
  }

  @check()
  @func()
  async pythonTests(): Promise<void> {
    const run = crypto.randomUUID()
    await this.pythonCoordinator()
      .withMountedDirectory("/evidence", this.pythonEvidence(run), { readOnly: true })
      .withExec(["bun", "scripts/check-python-evidence.mjs", "check", run, "/evidence"])
      .sync()
  }

  @func()
  pythonEvidence(run: string): Directory {
    const plan = this.pythonCoordinator()
      .withExec(["bun", "scripts/check-python-evidence.mjs", "plan", run, "/plan.json"])
      .file("/plan.json")
    return dag
      .container()
      .from(images.python)
      .withMountedDirectory("/src", this.source, { readOnly: true })
      .withWorkdir("/src")
      .withFile("/plan.json", plan)
      .withDirectory("/evidence", dag.directory())
      .withExec(["python3", "-B", "scripts/collect-python-evidence.py", "/plan.json", "/evidence"])
      .directory("/evidence")
  }

  private pythonCoordinator(): Container {
    return dag.container().from(images.bun)
      .withMountedDirectory("/src", this.source, { readOnly: true })
      .withWorkdir("/src")
  }

  @check()
  @func()
  async toolRuntime(): Promise<void> {
    await this.fresh(await this.toolContainer())
      .withExec(["bun", "scripts/check-matrix.mjs", "--profile", "tools", "--runtimes", "/runtime-trust.json"])
      .sync()
  }

  private async toolContainer(): Promise<Container> {
    const platform = await dag.defaultPlatform()
    const architecture = platform.split("/")[1]
    if (!platform.startsWith("linux/") || !["amd64", "arm64"].includes(architecture)) {
      throw new Error(`Unexpected tool platform: ${platform}`)
    }
    const runtimePlatform = architecture === "amd64" ? "linux-x64" : "linux-arm64"
    const bun = dag.container().from(images.bun)
    const node24 = dag.container().from(images.node24)
    const node26 = dag.container().from(images.node26)
    const trust = await Promise.all([
      this.runtimeRecord(bun, "bun", images.bun, "/usr/local/bin/bun", "/usr/local/bin/bun", runtimePlatform),
      this.runtimeRecord(node24, "node24", images.node24, "/usr/local/bin/node", "/opt/node24/node", runtimePlatform),
      this.runtimeRecord(node26, "node26", images.node26, "/usr/local/bin/node", "/usr/local/bin/node", runtimePlatform),
    ])
    console.log(JSON.stringify({ toolRuntime: Object.fromEntries(trust) }))
    return node26
      .withFile("/usr/local/bin/bun", bun.file("/usr/local/bin/bun"))
      .withFile("/opt/node24/node", node24.file("/usr/local/bin/node"))
      .withNewFile("/runtime-trust.json", JSON.stringify(Object.fromEntries(trust)))
      .withMountedDirectory("/src", this.source, { readOnly: true })
      .withWorkdir("/src")
  }

  @func()
  async ciEvidence(revision: string, attempt: string): Promise<Directory> {
    if (!/^[a-f0-9]{40}$/.test(revision) || !attempt) throw new Error("Missing required run bindings")
    const profiles = [
      ["repo", this.nodeBunBase().then(container => this.installDependencies(container)),
        ["sh", "-ec", "bun check --no-script && bun run check:repo"]],
      ["statechart", this.statechartContainer(), ["bun", "scripts/check-matrix.mjs", "--profile", "statechart"]],
      ["watch-pr", this.watchContainer(),
        ["sh", "-ec", "bun /src/scripts/check-matrix.mjs --profile watch-pr && bun run typecheck"]],
      ["tools", this.toolContainer(), ["bun", "scripts/check-matrix.mjs", "--profile", "tools", "--runtimes", "/runtime-trust.json"]],
    ] as const
    const rawPython = this.pythonEvidence(attempt)
    const python = this.pythonCoordinator()
      .withMountedDirectory("/evidence", rawPython, { readOnly: true })
      .withExec(["bun", "scripts/check-python-evidence.mjs", "check", attempt, "/evidence"], { expect: ReturnType.Any })
    const projection = this.pythonCoordinator()
      .withExec(["bun", "scripts/ci-projection.mjs", "/projection.json"])
      .file("/projection.json")
    const [results, pythonResult] = await Promise.all([
      Promise.all(profiles.map(async ([name, base, argv]) => {
        try {
          const executed = (await base).withDirectory("/evidence", dag.directory())
            .withEnvVariable("MIRAGE_MATRIX_EVIDENCE_ROOT", "/evidence")
            .withEnvVariable("MIRAGE_MATRIX_REVISION", revision)
            .withEnvVariable("MIRAGE_MATRIX_ATTEMPT", attempt)
            .withExec([...argv], { expect: ReturnType.Any })
          return { name, status: await executed.exitCode(), raw: executed.directory("/evidence") }
        } catch (error) {
          console.error(`${name} unavailable: ${error}`)
          return { name, status: null, raw: dag.directory() }
        }
      })),
      Promise.all([python.exitCode(), python.stdout()]).then(([status, summary]) => ({ status, summary, raw: rawPython }))
        .catch(error => {
          console.error(`Python evidence unavailable: ${error}`)
          return { status: null, summary: "", raw: dag.directory() }
        }),
    ])
    let proof = dag.directory()
      .withFile("projection.json", projection)
      .withDirectory("python", pythonResult.raw)
      .withNewFile("python-summary.json", pythonResult.summary)
      .withNewFile("outcomes.json", JSON.stringify({ revision, attempt, python: pythonResult.status,
        profiles: Object.fromEntries(results.map(({ name, status }) => [name, status])) }))
    for (const { name, raw } of results) proof = proof.withDirectory(name, raw)
    return proof
  }

  private async runtimeRecord(container: Container, engine: string, provenance: string,
    source: string, executable: string, platform: string) {
    const [sha, version] = await Promise.all([
      container.withExec(["sha256sum", source]).stdout(),
      container.withExec([source, "--version"]).stdout(),
    ])
    return [engine, { executable, platform, provenance, sha256: sha.split(" ")[0],
      version: version.trim().replace(/^v/, "") }] as const
  }
}
