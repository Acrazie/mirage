import {
  argument,
  check,
  Container,
  dag,
  Directory,
  func,
  object,
} from "@dagger.io/dagger"

const BUN_IMAGE = "oven/bun:1.5.0-slim"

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

  private nodeBunBase(): Container {
    const bunBin = dag
      .container()
      .from(BUN_IMAGE)
      .file("/usr/local/bin/bun")

    return dag
      .container()
      .from("node:26-slim")
      .withExec([
        "sh",
        "-c",
        "apt-get update && apt-get install -y --no-install-recommends procps && rm -rf /var/lib/apt/lists/*",
      ])
      .withFile("/usr/local/bin/bun", bunBin)
      .withMountedCache(
        "/root/.bun/install/cache",
        dag.cacheVolume("mirage-bun-cache-root"),
      )
  }

  private installDependencies(container: Container): Container {
    return container
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src")
      .withExec(["bun", "install", "--frozen-lockfile"])
  }

  @check()
  @func()
  async lintShell(): Promise<void> {
    await dag
      .container()
      .from("koalaman/shellcheck-alpine:v0.12.0")
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src")
      .withExec(["shellcheck", ...SHELL_SCRIPTS])
      .sync()
  }

  @check()
  @func()
  async lintWorkflows(): Promise<void> {
    await dag
      .container()
      .from("rhysd/actionlint:1.7.12")
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src")
      .withExec(["sh", "-c", "actionlint .github/workflows/*.yml"])
      .sync()
  }

  @check()
  @func()
  async repoChecks(): Promise<void> {
    await this.installDependencies(this.nodeBunBase())
      .withExec(["bun", "run", "check:repo"])
      .sync()
  }

  @check()
  @func()
  async statechartTests(): Promise<void> {
    const tools = this.nodeBunBase()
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

    await this.installDependencies(tools)
      .withEnvVariable("REQUIRE_NO_SKIPS", "1")
      .withExec(["bun", "run", "test:statechart"])
      .sync()
  }

  @check()
  @func()
  async watchPr(): Promise<void> {
    await dag
      .container()
      .from(BUN_IMAGE)
      .withMountedCache(
        "/root/.bun/install/cache",
        dag.cacheVolume("mirage-bun-cache-watch-pr"),
      )
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src/mirage/skills/mirage-mode/scripts")
      .withExec(["bun", "install", "--frozen-lockfile"])
      .withExec(["bash", "/src/scripts/check-bun-tests.sh", "watch-pr"])
      .withExec(["bun", "run", "typecheck"])
      .sync()
  }

  @check()
  @func()
  async pythonTests(): Promise<void> {
    await dag
      .container()
      .from("python:3.14-slim")
      .withMountedDirectory("/src", this.source)
      .withWorkdir("/src")
      .withExec(["python3", "-B", "scripts/check-python-tests.py"])
      .sync()
  }
}
