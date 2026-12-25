import { readdirSync } from "node:fs";
import { join } from "node:path";

const corpus = {
  repo: ["scripts", /\.test\.mjs$/u],
  statechart: ["mirage/skills/statechart/scripts/test", /\.test\.ts$/u],
  "watch-pr": ["mirage/skills/mirage-mode/scripts/watch-pr", /\.test\.ts$/u],
  python: ["harness/mirage-codex/scripts", /^test_.+\.py$/u, ["scripts"]],
  tools: ["mirage-v2/scripts", /^(spec-integrity|watch-pr)\.mjs$/u],
};

export function expectedSuites(inventory, platform, lane) {
  const set = inventory.platforms?.[platform]?.[lane];
  const files = Object.hasOwn(inventory.sets ?? {}, set) && inventory.sets[set];
  if (!Array.isArray(files) || files.length === 0 || new Set(files).size !== files.length ||
      files.some(file => typeof file !== "string" || !/^[\w.-]+(?:\/[\w.-]+)+$/u.test(file) ||
        file.split("/").some(part => part === "." || part === ".."))) {
    throw new Error(`Invalid or missing suite inventory for ${platform}/${lane}`);
  }
  return files;
}

export function auditInventory(root, inventory) {
  const platforms = ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"];
  for (const [lane, [dir, matches, extra = []]] of Object.entries(corpus)) {
    const actual = [dir, ...extra].flatMap(location => readdirSync(join(root, location), { withFileTypes: true })
      .filter(entry => matches.test(entry.name))
      .map(entry => {
        if (!entry.isFile()) throw new Error(`Invalid test artifact: ${location}/${entry.name}`);
        return `${location}/${entry.name}`;
      }));
    for (const platform of platforms) {
      const expected = expectedSuites(inventory, platform, lane);
      const unregistered = actual.filter(path => !expected.includes(path));
      const missing = expected.filter(path => !actual.includes(path));
      if (unregistered.length || missing.length) {
        throw new Error(`${platform}/${lane}: unregistered suites [${unregistered}]; missing files [${missing}]`);
      }
    }
  }
}

export function reconcileSuites(expected, receipts) {
  const issues = [];
  const observed = new Set();
  for (const receipt of receipts) {
    if (observed.has(receipt.suite)) issues.push(`Duplicate suite: ${receipt.suite}`);
    if (!expected.includes(receipt.suite)) issues.push(`Unexpected suite: ${receipt.suite}`);
    if (receipt.status !== "PASS") issues.push(`${receipt.suite}: ${receipt.status}: ${receipt.reason}`);
    observed.add(receipt.suite);
  }
  for (const suite of expected) if (!observed.has(suite)) issues.push(`Missing suite: ${suite}`);
  return issues;
}
