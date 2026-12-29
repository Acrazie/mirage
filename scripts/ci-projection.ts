import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

export function projection(root: string): Record<string, string> {
  function collect(dir: string): Array<[string, string]> {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) return collect(file);
      if (!entry.isFile()) throw new Error(`Unexpected projected input type: ${relative(root, file)}`);
      return [[relative(root, file), createHash("sha256").update(readFileSync(file)).digest("hex")] as [string, string]];
    });
  }
  return Object.fromEntries(collect(root).sort(([a], [b]) => (a < b ? -1 : Number(a > b))));
}

if (import.meta.main) {
  const outputPath = process.argv[2];
  if (!outputPath) throw new Error("Missing projection output path");
  writeFileSync(outputPath, JSON.stringify(projection(process.cwd())), { flag: "wx" });
}
