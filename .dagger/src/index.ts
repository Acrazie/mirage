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
    await this.nodeBunBase()
      .withExec(["bun", "run", "check:repo"])
      .sync()
  }

  @check()
  @func()
  async statechartTests(): Promise<void> {
    await this.nodeBunBase()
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
