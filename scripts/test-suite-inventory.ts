import { readdirSync } from "node:fs";
import { join } from "node:path";

export interface SuiteInventory {
  sets: Record<string, string[]>;
  platforms: Record<string, Record<string, string>>;
  cliCases?: Record<string, string[]>;
}

export interface SuiteReceipt {
  suite: string;
  status: string;
  reason?: string;
}

const corpus: Record<string, [string, RegExp]> = {
  repo: ["scripts", /\.test\.ts$/u],
  tools: ["mirage/scripts", /^(spec-integrity|watch-pr|mirage-config|retro-signals)\.mts$/u],
};

export function expectedSuites(inventory: SuiteInventory, platform: string, lane: string): string[] {
  const set = inventory.platforms?.[platform]?.[lane];
  const files = typeof set === "string" && Object.hasOwn(inventory.sets ?? {}, set) ? inventory.sets?.[set] : undefined;
  if (
    !Array.isArray(files) ||
    files.length === 0 ||
    new Set(files).size !== files.length ||
    files.some(
      (file) =>
        typeof file !== "string" ||
        !/^[\w.-]+(?:\/[\w.-]+)+$/u.test(file) ||
        file.split("/").some((part) => part === "." || part === ".."),
    )
  ) {
    throw new Error(`Invalid or missing suite inventory for ${platform}/${lane}`);
  }
  return files as string[];
}

export function auditInventory(root: string, inventory: SuiteInventory): void {
  const platforms = ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"];
  for (const [lane, [location, matches]] of Object.entries(corpus)) {
    const actual = readdirSync(join(root, location), { withFileTypes: true })
      .filter((entry) => matches.test(entry.name))
      .map((entry) => {
        if (!entry.isFile()) throw new Error(`Invalid test artifact: ${location}/${entry.name}`);
        return `${location}/${entry.name}`;
      });
    for (const platform of platforms) {
      const expected = expectedSuites(inventory, platform, lane);
      const unregistered = actual.filter((path) => !expected.includes(path));
      const missing = expected.filter((path) => !actual.includes(path));
      if (unregistered.length || missing.length) {
        throw new Error(`${platform}/${lane}: unregistered suites [${unregistered}]; missing files [${missing}]`);
      }
    }
  }
}

export function reconcileSuites(expected: string[], receipts: SuiteReceipt[]): string[] {
  const issues: string[] = [];
  const observed = new Set<string>();
  for (const receipt of receipts) {
    if (observed.has(receipt.suite)) issues.push(`Duplicate suite: ${receipt.suite}`);
    if (!expected.includes(receipt.suite)) issues.push(`Unexpected suite: ${receipt.suite}`);
    if (receipt.status !== "PASS") issues.push(`${receipt.suite}: ${receipt.status}: ${receipt.reason ?? ""}`);
    observed.add(receipt.suite);
  }
  for (const suite of expected) if (!observed.has(suite)) issues.push(`Missing suite: ${suite}`);
  return issues;
}
