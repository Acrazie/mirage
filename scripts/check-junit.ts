import { isAbsolute, relative, resolve, sep } from "node:path";

export type TestStatus = "pass" | "fail" | "error" | "skip" | "todo";

export interface TestOutcome {
  name: string;
  status: TestStatus;
}

export interface ValidateJUnitOptions {
  cwd: string;
  source: string;
  runner: "node" | "bun";
  completed: boolean;
  events: readonly TestOutcome[];
  exitCode: number | null;
  signal: NodeJS.Signals | string | null;
}

interface XmlNode {
  name?: string;
  attributes?: Record<string, string | undefined>;
  children?: readonly XmlNode[];
}

function invalid(message: string): never {
  throw new Error(message);
}

export function sourcePath(root: string, path: unknown): string {
  if (typeof path !== "string" || path.includes("\\") || path.split("/").includes("..")) {
    invalid(`Invalid report source: ${String(path)}`);
  }
  const rel = relative(root, resolve(root, path));
  if (!rel || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    invalid(`Report source outside checkout: ${path}`);
  }
  return rel;
}

function checkCounters(
  attrs: Record<string, string | undefined>,
  cases: readonly TestOutcome[],
  scope: string,
  childCount: number | undefined,
): void {
  const count = (status: TestStatus): number => cases.filter((test) => test.status === status).length;
  const expected: Record<string, number> = {
    tests: childCount !== undefined ? childCount : cases.length,
    failures: count("fail"),
    errors: count("error"),
    skipped: count("skip") + count("todo"),
    disabled: 0,
    todo: count("todo"),
  };
  for (const [field, value] of Object.entries(expected)) {
    const raw = attrs[field];
    if (raw !== undefined && (!/^\d+$/u.test(raw) || Number(raw) !== value)) {
      invalid(`Conflicting JUnit ${field} counter at ${scope}: expected ${value}, got ${raw}`);
    }
  }
}

function terminalOutcome(test: XmlNode): TestStatus {
  const attrs = test.attributes ?? {};
  const children = (test.children ?? []).filter((child): child is XmlNode & { name: string } => typeof child.name === "string" && child.name.length > 0);
  const names = children.map((child) => child.name);
  const outcomes = names.filter((name) => ["failure", "error", "skipped"].includes(name));
  if (
    names.some((name) => !["failure", "error", "skipped", "system-out", "system-err", "properties"].includes(name)) ||
    outcomes.length > 1 ||
    attrs.status ||
    attrs.disabled === "true"
  ) {
    invalid(`Ambiguous JUnit outcome: ${attrs.name ?? "(unnamed)"}`);
  }
  if (outcomes[0] === "failure") return "fail";
  if (outcomes[0] === "error") return "error";
  if (outcomes[0] === "skipped") {
    const skipped = children.find((child) => child.name === "skipped");
    const skippedAttrs = skipped?.attributes ?? {};
    return skippedAttrs.type === "todo" || skippedAttrs.message === "TODO" ? "todo" : "skip";
  }
  if (attrs.failure !== undefined) invalid(`Missing JUnit failure element: ${attrs.name ?? "(unnamed)"}`);
  return "pass";
}

function readSuite(node: XmlNode, options: ValidateJUnitOptions, ancestors: readonly string[] = []): TestOutcome[] {
  const attrs = node.attributes ?? {};
  const elements = (node.children ?? []).filter((child): child is XmlNode & { name: string } => typeof child.name === "string" && child.name.length > 0);
  const direct: TestOutcome[] = [];
  const nested: TestOutcome[] = [];
  for (const child of elements) {
    const childAttrs = child.attributes ?? {};
    if (child.name === "testcase") {
      const name = childAttrs.name;
      if (!name) invalid("JUnit testcase missing name");
      const file = childAttrs.file ?? attrs.file;
      if (sourcePath(options.cwd, file) !== options.source) invalid(`Wrong JUnit source: ${String(file)}`);
      direct.push({ name: [...ancestors, name].join(" > "), status: terminalOutcome(child) });
    } else if (child.name === "testsuite" && childAttrs.name) {
      const isBunFile =
        options.runner === "bun" &&
        ancestors.length === 0 &&
        childAttrs.name === childAttrs.file &&
        childAttrs.line === undefined;
      nested.push(...readSuite(child, options, isBunFile ? ancestors : [...ancestors, childAttrs.name]));
    } else if (!["system-out", "system-err", "properties"].includes(child.name)) {
      invalid(`Unexpected JUnit element: ${child.name}`);
    }
  }
  const cases = [...direct, ...nested];
  // Node's native nested suites report their direct children, not descendant leaves, in tests.
  const tests =
    options.runner === "node" && node.name === "testsuite"
      ? elements.filter((child) => ["testcase", "testsuite"].includes(child.name)).length
      : undefined;
  checkCounters(attrs, cases, attrs.name ?? node.name ?? "root", tests);
  return cases;
}

export function validateJUnit(xml: string, options: ValidateJUnitOptions): TestOutcome[] {
  if (typeof xml !== "string" || !xml.trim() || xml.length > 4_000_000 || /<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(xml)) {
    invalid("Absent, empty or unsafe JUnit report");
  }
  const root = Bun.XML.parse(xml, { compact: false }) as XmlNode;
  if (!root.name || !["testsuites", "testsuite"].includes(root.name)) invalid("Invalid JUnit root");
  const cases = readSuite(root, options);
  if (!options.completed || !Array.isArray(options.events)) invalid("Incomplete terminal event capture");
  if (!cases.length) invalid("No genuine JUnit leaves");
  const key = (item: TestOutcome): string => JSON.stringify([item.name, item.status]);
  const canonical = (items: readonly TestOutcome[]): string[] => items.map(key).sort();
  if (JSON.stringify(canonical(cases)) !== JSON.stringify(canonical(options.events))) {
    invalid("JUnit leaves do not match terminal events");
  }
  if (new Set(cases.map((item) => item.name)).size !== cases.length) {
    invalid("Ambiguous testcase identity");
  }
  const nonPass = cases.filter((item) => item.status !== "pass");
  if (nonPass.length) invalid(`JUnit non-pass: ${nonPass.map((item) => `${item.name} (${item.status})`).join(", ")}`);
  if (options.exitCode !== 0 || options.signal) invalid(`Suite exit mismatch: ${options.signal ?? options.exitCode}`);
  return cases;
}
