import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { basename } from "node:path";
import { sourcePath } from "./check-junit.mjs";

function requireEvent(value, message) {
  if (!value) throw new Error(message);
}

export function nodeOutcomes(records, root, source) {
  const started = [];
  const enqueued = new Map();
  const leaves = [];
  const count = { pass: 0, fail: 0, skip: 0, todo: 0 };
  const id = e => JSON.stringify([e.name, e.nesting, e.file, e.line, e.column]);
  let summary, topLevelPlan;
  let topLevel = 0;
  for (const event of records) {
    if (event.file) requireEvent(sourcePath(root, event.file) === source, `Wrong Node event source: ${event.file}`);
    const wrapper = event.nesting === 0 && event.line === 1 && event.column === 1 &&
      [source, basename(source), event.file].includes(event.name);
    if (event.type === "test:enqueue" && !wrapper) {
      enqueued.set(id(event), (enqueued.get(id(event)) ?? 0) + 1);
    }
    if (event.type === "test:start") {
      requireEvent(started.length === event.nesting, "Incomplete Node start events");
      if (started.length) started.at(-1).children++;
      else if (!wrapper) topLevel++;
      started.push({ ...event, children: 0 });
    }
    if (event.type === "test:pass" || event.type === "test:fail") {
      const current = started.pop();
      requireEvent(current && id(current) === id(event), "Unmatched Node terminal event");
      if (wrapper) continue;
      const key = id(event);
      requireEvent(enqueued.get(key) > 0, "Node terminal event not discovered");
      enqueued.set(key, enqueued.get(key) - 1);
      const status = event.todo ? "todo" : event.skip ? "skip" : event.type === "test:fail" ? "fail" : "pass";
      if (current.children > 0 || event.kind === "suite") {
        requireEvent(status === "pass", `Node container non-pass: ${current.name} (${status})`);
      }
      if (event.kind !== "suite") count[status]++;
      if (current.children === 0 && event.kind !== "suite") {
        leaves.push({ name: [...started.map(item => item.name), event.name].join(" > "), status });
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
  requireEvent(summary && records.at(-1) === summary && !started.length &&
    [...enqueued.values()].every(value => value === 0), "Incomplete Node terminal capture");
  requireEvent(leaves.length > 0, "No genuine Node test leaves");
  requireEvent(topLevelPlan === topLevel, "Conflicting Node root plan");
  requireEvent(summary.success && summary.counts.cancelled === 0 &&
    summary.counts.passed === count.pass && summary.counts.failed === count.fail &&
    summary.counts.skipped === count.skip && summary.counts.todo === count.todo, "Conflicting Node event summary");
  return leaves;
}

export function bunOutcomes(records, root, source, output) {
  const found = new Map();
  const ends = new Map();
  const started = new Set();
  for (const { method, params } of records) {
    if (method === "LifecycleReporter.error") throw new Error("Bun lifecycle error");
    if (method === "TestReporter.found") {
      requireEvent(!found.has(params.id) && ["test", "describe"].includes(params.type) &&
        typeof params.name === "string" && sourcePath(root, params.url) === source, "Invalid Bun discovery event");
      if (params.parentId !== undefined) requireEvent(found.get(params.parentId)?.type === "describe", "Unknown Bun parent event");
      found.set(params.id, params);
    }
    if (method === "TestReporter.start") {
      requireEvent(found.get(params.id)?.type === "test" && !started.has(params.id) && !ends.has(params.id),
        "Invalid Bun start event");
      started.add(params.id);
    }
    if (method === "TestReporter.end") {
      requireEvent(found.get(params.id)?.type === "test" && !ends.has(params.id) &&
        ["pass", "fail", "skip", "todo"].includes(params.status) &&
        (started.has(params.id) || ["skip", "todo"].includes(params.status)), "Invalid Bun terminal event");
      ends.set(params.id, params.status);
    }
  }
  const leaves = [];
  for (const test of found.values()) {
    if (test.type !== "test") continue;
    const status = ends.get(test.id);
    requireEvent(status, "Incomplete Bun terminal capture");
    const names = [test.name];
    for (let parent = test.parentId; parent !== undefined; parent = found.get(parent).parentId) {
      names.unshift(found.get(parent).name);
    }
    leaves.push({ name: names.join(" > "), status });
  }
  const summary = [...output.matchAll(/^Ran (\d+) tests? across (\d+) files?\./gm)];
  requireEvent(summary.length === 1 && Number(summary[0][1]) === leaves.length &&
    Number(summary[0][2]) === 1 && leaves.length > 0, "Missing or inconsistent Bun completion summary");
  return leaves;
}

const completionHook = fileURLToPath(new URL("./bun-test-completion.mjs", import.meta.url));

export function bunInspectorArgs(args) {
  return ["test", "--inspect-brk=127.0.0.1:0", "--preload", completionHook, ...args];
}

export async function inspectBun(executable, args, { cwd, env, timeout = 60_000 }) {
  // Bun prints a private loopback endpoint and waits for Inspector.initialized.
  const nonce = randomUUID();
  const child = Bun.spawn([executable, ...bunInspectorArgs(args)], {
    cwd, env: { ...env, MIRAGE_BUN_INSPECTOR_NONCE: nonce }, stdin: "pipe", stdout: "pipe", stderr: "pipe",
  });
  const records = [];
  const acknowledged = new Set();
  let ws, closed, protocolError, released = false, completedHook = false;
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
      ws = new WebSocket(address);
      closed = new Promise(done => ws.addEventListener("close", done, { once: true }));
      ws.onopen = () => {
        for (const [index, method] of ["TestReporter.enable", "LifecycleReporter.enable", "Debugger.enable",
          "Console.enable"].entries()) {
          ws.send(JSON.stringify({ id: index + 1, method }));
        }
      };
      ws.onmessage = ({ data }) => {
        try {
          const message = JSON.parse(data);
          if (message.error) throw new Error("Bun inspector rejected an observation request");
          if ([1, 2, 3, 4].includes(message.id)) acknowledged.add(message.id);
          if (!released && acknowledged.size === 4) {
            released = true;
            ws.send(JSON.stringify({ id: 5, method: "Inspector.initialized" }));
          }
          if (message.method?.startsWith("TestReporter.") || message.method === "LifecycleReporter.error") records.push(message);
          if (message.method === "Console.messageAdded" &&
              message.params?.message?.text === `Mirage Bun tests complete: ${nonce}`) {
            if (completedHook || !released) throw new Error("Unexpected Bun inspector completion marker");
            completedHook = true;
            child.stdin.write(nonce);
            child.stdin.end();
          }
        } catch (error) {
          protocolError = error.message;
        }
      };
      ws.onerror = () => { protocolError = "Bun inspector connection error"; };
    }
    stderr += decoder.decode();
    const [exitCode, stdout] = await Promise.all([child.exited, stdoutPromise]);
    if (closed) await closed;
    return { exitCode, stdout, stderr, records, completed: !protocolError && completedHook &&
      ws?.readyState === WebSocket.CLOSED, protocolError };
  } finally {
    clearTimeout(stop);
    ws?.close();
    if (child.exitCode === null) child.kill("SIGKILL");
  }
}
