import { isAbsolute, relative, resolve, sep } from "node:path";

function invalid(message) {
  throw new Error(message);
}

export function sourcePath(root, path) {
  if (typeof path !== "string" || path.includes("\\") || path.split("/").includes("..")) {
    invalid(`Invalid report source: ${path}`);
  }
  const rel = relative(root, resolve(root, path));
  if (!rel || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    invalid(`Report source outside checkout: ${path}`);
  }
  return rel;
}

function checkCounters(attrs, cases, scope, childCount) {
  const count = status => cases.filter(test => test.status === status).length;
  const expected = {
    tests: cases.length,
    failures: count("fail"),
    errors: count("error"),
    skipped: count("skip") + count("todo"),
    disabled: 0,
    todo: count("todo"),
  };
  if (childCount !== undefined) expected.tests = childCount;
  for (const [field, value] of Object.entries(expected)) {
    if (attrs[field] !== undefined && (!/^\d+$/u.test(attrs[field]) || Number(attrs[field]) !== value)) {
      invalid(`Conflicting JUnit ${field} counter at ${scope}: expected ${value}, got ${attrs[field]}`);
    }
  }
}

function terminalOutcome(test) {
  const children = test.children.filter(child => child.name).map(child => child.name);
  const outcomes = children.filter(name => ["failure", "error", "skipped"].includes(name));
  if (children.some(name => !["failure", "error", "skipped", "system-out", "system-err", "properties"].includes(name)) ||
      outcomes.length > 1 || test.attributes.status || test.attributes.disabled === "true") {
    invalid(`Ambiguous JUnit outcome: ${test.attributes.name}`);
  }
  if (outcomes[0] === "failure") return "fail";
  if (outcomes[0] === "error") return "error";
  if (outcomes[0] === "skipped") {
    const skipped = test.children.find(child => child.name === "skipped");
    return skipped.attributes.type === "todo" || skipped.attributes.message === "TODO" ? "todo" : "skip";
  }
  if (test.attributes.failure !== undefined) invalid(`Missing JUnit failure element: ${test.attributes.name}`);
  return "pass";
}

function readSuite(node, options, ancestors = []) {
  const attrs = node.attributes;
  const elements = node.children.filter(child => child.name);
  const direct = [];
  const nested = [];
  for (const child of elements) {
    if (child.name === "testcase") {
      const name = child.attributes.name;
      if (!name) invalid("JUnit testcase missing name");
      const file = child.attributes.file ?? attrs.file;
      if (sourcePath(options.cwd, file) !== options.source) invalid(`Wrong JUnit source: ${file}`);
      direct.push({ name: [...ancestors, name].join(" > "), status: terminalOutcome(child) });
    } else if (child.name === "testsuite" && child.attributes.name) {
      const isBunFile = options.runner === "bun" && ancestors.length === 0 &&
        child.attributes.name === child.attributes.file && child.attributes.line === undefined;
      nested.push(...readSuite(child, options, isBunFile ? ancestors : [...ancestors, child.attributes.name]));
    } else if (!["system-out", "system-err", "properties"].includes(child.name)) {
      invalid(`Unexpected JUnit element: ${child.name}`);
    }
  }
  const cases = [...direct, ...nested];
  // Node's native nested suites report their direct children, not descendant leaves, in tests.
  const tests = options.runner === "node" && node.name === "testsuite" ?
    elements.filter(child => ["testcase", "testsuite"].includes(child.name)).length : undefined;
  checkCounters(attrs, cases, attrs.name ?? node.name, tests);
  return cases;
}

export function validateJUnit(xml, options) {
  if (typeof xml !== "string" || !xml.trim() || xml.length > 4_000_000 || /<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(xml)) {
    invalid("Absent, empty or unsafe JUnit report");
  }
  const root = Bun.XML.parse(xml, { compact: false });
  if (!["testsuites", "testsuite"].includes(root.name)) invalid("Invalid JUnit root");
  const cases = readSuite(root, options);
  if (!options.completed || !Array.isArray(options.events)) invalid("Incomplete terminal event capture");
  if (!cases.length) invalid("No genuine JUnit leaves");
  const key = item => JSON.stringify([item.name, item.status]);
  const canonical = items => items.map(key).sort();
  if (JSON.stringify(canonical(cases)) !== JSON.stringify(canonical(options.events))) {
    invalid("JUnit leaves do not match terminal events");
  }
  if (new Set(cases.map(item => item.name)).size !== cases.length) {
    invalid("Ambiguous testcase identity");
  }
  const nonPass = cases.filter(item => item.status !== "pass");
  if (nonPass.length) invalid(`JUnit non-pass: ${nonPass.map(item => `${item.name} (${item.status})`).join(", ")}`);
  if (options.exitCode !== 0 || options.signal) invalid(`Suite exit mismatch: ${options.signal ?? options.exitCode}`);
  return cases;
}
