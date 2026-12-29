import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { sourcePath, type TestOutcome } from "./check-junit.ts";

export interface NodeTestEvent {
  type: string;
  name?: string;
  nesting?: number;
  file?: string;
  line?: number;
  column?: number;
  kind?: string;
  todo?: boolean | string;
  skip?: boolean | string;
  count?: number;
  success?: boolean;
  counts?: {
    cancelled: number;
    passed: number;
    failed: number;
    skipped: number;
    todo: number;
  };
}

export interface BunInspectorRecord {
  method?: string;
  id?: number;
  error?: unknown;
  params?: {
    id?: string | number;
    type?: string;
    name?: string;
    url?: string;
    parentId?: string | number;
    status?: string;
    message?: {
      text?: string;
    };
  };
}

export interface InspectBunOptions {
  cwd: string;
  env: Record<string, string | undefined>;
  timeout?: number;
}

export interface InspectBunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  records: BunInspectorRecord[];
  completed: boolean;
  protocolError: string | undefined;
}

function requireEvent(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

export function nodeOutcomes(records: readonly NodeTestEvent[], root: string, source: string): TestOutcome[] {
  const started: Array<NodeTestEvent & { children: number }> = [];
  const enqueued = new Map<string, number>();
  const leaves: TestOutcome[] = [];
  const count = { pass: 0, fail: 0, skip: 0, todo: 0 };
  const id = (e: NodeTestEvent): string => JSON.stringify([e.name, e.nesting, e.file, e.line, e.column]);
  let summary: NodeTestEvent | undefined;
  let topLevelPlan: number | undefined;
  let topLevel = 0;
  for (const event of records) {
    if (event.file) requireEvent(sourcePath(root, event.file) === source, `Wrong Node event source: ${event.file}`);
    const wrapper =
      event.nesting === 0 &&
      event.line === 1 &&
      event.column === 1 &&
      [source, basename(source), event.file].includes(event.name);
    if (event.type === "test:enqueue" && !wrapper) {
      const key = id(event);
      enqueued.set(key, (enqueued.get(key) ?? 0) + 1);
    }
    if (event.type === "test:start") {
      requireEvent(started.length === event.nesting, "Incomplete Node start events");
      const parent = started.at(-1);
      if (parent) parent.children++;
      else if (!wrapper) topLevel++;
      started.push({ ...event, children: 0 });
    }
    if (event.type === "test:pass" || event.type === "test:fail") {
      const current = started.pop();
      requireEvent(current && id(current) === id(event), "Unmatched Node terminal event");
      if (wrapper) continue;
      const key = id(event);
      const pending = enqueued.get(key) ?? 0;
      requireEvent(pending > 0, "Node terminal event not discovered");
      enqueued.set(key, pending - 1);
      const status: "pass" | "fail" | "skip" | "todo" = event.todo
        ? "todo"
        : event.skip
          ? "skip"
          : event.type === "test:fail"
            ? "fail"
            : "pass";
      if (current.children > 0 || event.kind === "suite") {
        requireEvent(status === "pass", `Node container non-pass: ${current.name ?? ""} (${status})`);
      }
      if (event.kind !== "suite") count[status]++;
      if (current.children === 0 && event.kind !== "suite") {
        leaves.push({ name: [...started.map((item) => item.name ?? ""), event.name ?? ""].join(" > "), status });
      }
    }
    if (event.type === "test:plan" && !event.file) {
      requireEvent(topLevelPlan === undefined, "Duplicate Node root plan");
      topLevelPlan = event.count;
    }
    if (event.type === "test:interrupted") throw new Error("Node execution interrupted");
    if (event.type === "test:summary" && !event.file) {
      requireEvent(summary === undefined, "Duplicate Node summary");
      summary = event;
    }
  }
  requireEvent(
    summary &&
      records.at(-1) === summary &&
      !started.length &&
      [...enqueued.values()].every((value) => value === 0),
    "Incomplete Node terminal capture",
  );
  requireEvent(leaves.length > 0, "No genuine Node test leaves");
  requireEvent(topLevelPlan === topLevel, "Conflicting Node root plan");
  requireEvent(
    summary.success &&
      summary.counts?.cancelled === 0 &&
      summary.counts.passed === count.pass &&
      summary.counts.failed === count.fail &&
      summary.counts.skipped === count.skip &&
      summary.counts.todo === count.todo,
    "Conflicting Node event summary",
  );
  return leaves;
}

interface BunFoundEntry {
  id: string | number;
  type: "test" | "describe";
  name: string;
  url: string;
  parentId?: string | number;
}

export function bunOutcomes(
  records: readonly BunInspectorRecord[],
  root: string,
  source: string,
  output: string,
): TestOutcome[] {
  const found = new Map<string | number, BunFoundEntry>();
  const ends = new Map<string | number, "pass" | "fail" | "skip" | "todo">();
  const started = new Set<string | number>();
  for (const { method, params } of records) {
    if (method === "LifecycleReporter.error") throw new Error("Bun lifecycle error");
    if (method === "TestReporter.found") {
      requireEvent(
        params !== undefined &&
          params.id !== undefined &&
          !found.has(params.id) &&
          (params.type === "test" || params.type === "describe") &&
          typeof params.name === "string" &&
          typeof params.url === "string" &&
          sourcePath(root, params.url) === source,
        "Invalid Bun discovery event",
      );
      if (params.parentId !== undefined) {
        requireEvent(found.get(params.parentId)?.type === "describe", "Unknown Bun parent event");
      }
      const entry: BunFoundEntry = {
        id: params.id,
        type: params.type,
        name: params.name,
        url: params.url,
        ...(params.parentId !== undefined ? { parentId: params.parentId } : {}),
      };
      found.set(params.id, entry);
    }
    if (method === "TestReporter.start") {
      requireEvent(
        params !== undefined &&
          params.id !== undefined &&
          found.get(params.id)?.type === "test" &&
          !started.has(params.id) &&
          !ends.has(params.id),
        "Invalid Bun start event",
      );
      started.add(params.id);
    }
    if (method === "TestReporter.end") {
      const status = params?.status;
      requireEvent(
        params !== undefined &&
          params.id !== undefined &&
          found.get(params.id)?.type === "test" &&
          !ends.has(params.id) &&
          (status === "pass" || status === "fail" || status === "skip" || status === "todo") &&
          (started.has(params.id) || status === "skip" || status === "todo"),
        "Invalid Bun terminal event",
      );
      ends.set(params.id, status);
    }
  }
  const leaves: TestOutcome[] = [];
  for (const test of found.values()) {
    if (test.type !== "test") continue;
    const status = ends.get(test.id);
    requireEvent(status, "Incomplete Bun terminal capture");
    const names = [test.name];
    for (let parent = test.parentId; parent !== undefined; ) {
      const parentEntry = found.get(parent);
      requireEvent(parentEntry, "Unknown Bun parent entry");
      names.unshift(parentEntry.name);
      parent = parentEntry.parentId;
    }
    leaves.push({ name: names.join(" > "), status });
  }
  const summary = [...output.matchAll(/^Ran (\d+) tests? across (\d+) files?\./gm)];
  requireEvent(
    summary.length === 1 &&
      Number(summary[0]?.[1]) === leaves.length &&
      Number(summary[0]?.[2]) === 1 &&
      leaves.length > 0,
    "Missing or inconsistent Bun completion summary",
  );
  return leaves;
}

const completionHook = fileURLToPath(new URL("./bun-test-completion.ts", import.meta.url));

export function bunInspectorArgs(args: readonly string[]): string[] {
  return ["test", "--inspect-brk=127.0.0.1:0", "--preload", completionHook, ...args];
}

export async function inspectBun(
  executable: string,
  args: readonly string[],
  { cwd, env, timeout = 60_000 }: InspectBunOptions,
): Promise<InspectBunResult> {
  // Bun prints a private loopback endpoint and waits for Inspector.initialized.
  const nonce = randomUUID();
  const child = Bun.spawn([executable, ...bunInspectorArgs(args)], {
    cwd,
    env: { ...env, MIRAGE_BUN_INSPECTOR_NONCE: nonce },
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  });
  const records: BunInspectorRecord[] = [];
  const acknowledged = new Set<number>();
  let ws: WebSocket | undefined;
  let closed: Promise<void> | undefined;
  let protocolError: string | undefined;
  let released = false;
  let completedHook = false;
  let stderr = "";
  const stop = setTimeout(() => {
    protocolError ??= "Bun inspector timed out";
    child.kill("SIGKILL");
    ws?.close();
  }, timeout);
  const stdoutPromise = new Response(child.stdout).text();
  const decoder = new TextDecoder();
  try {
    for await (const chunk of child.stderr) {
      stderr += decoder.decode(chunk, { stream: true });
      if (ws) continue;
      const address = stderr.match(/^\s*(ws:\/\/127\.0\.0\.1:\d+\/[\w-]+)\s*$/m)?.[1];
      if (!address) continue;
      const socket = new WebSocket(address);
      ws = socket;
      closed = new Promise<void>((done) => {
        socket.addEventListener("close", () => done(), { once: true });
      });
      socket.onopen = () => {
        for (const [index, method] of [
          "TestReporter.enable",
          "LifecycleReporter.enable",
          "Debugger.enable",
          "Console.enable",
        ].entries()) {
          socket.send(JSON.stringify({ id: index + 1, method }));
        }
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as BunInspectorRecord;
          if (message.error) throw new Error("Bun inspector rejected an observation request");
          if (message.id !== undefined && [1, 2, 3, 4].includes(message.id)) acknowledged.add(message.id);
          if (!released && acknowledged.size === 4) {
            released = true;
            socket.send(JSON.stringify({ id: 5, method: "Inspector.initialized" }));
          }
          if (message.method?.startsWith("TestReporter.") || message.method === "LifecycleReporter.error") {
            records.push(message);
          }
          if (
            message.method === "Console.messageAdded" &&
            message.params?.message?.text === `Mirage Bun tests complete: ${nonce}`
          ) {
            if (completedHook || !released) throw new Error("Unexpected Bun inspector completion marker");
            completedHook = true;
            child.stdin.write(nonce);
            child.stdin.end();
          }
        } catch (error) {
          protocolError = error instanceof Error ? error.message : String(error);
        }
      };
      socket.onerror = () => {
        protocolError = "Bun inspector connection error";
      };
    }
    stderr += decoder.decode();
    const [exitCode, stdout] = await Promise.all([child.exited, stdoutPromise]);
    if (closed) await closed;
    return {
      exitCode,
      stdout,
      stderr,
      records,
      completed: !protocolError && completedHook && ws?.readyState === WebSocket.CLOSED,
      protocolError,
    };
  } finally {
    clearTimeout(stop);
    ws?.close();
    if (child.exitCode === null) child.kill("SIGKILL");
  }
}
