import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

export function projection(root) {
  function collect(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) return collect(file);
      if (!entry.isFile()) throw new Error(`Unexpected projected input type: ${relative(root, file)}`);
      return [[relative(root, file), createHash("sha256").update(readFileSync(file)).digest("hex")]];
    });
  }
  return Object.fromEntries(collect(root).sort(([a], [b]) => a < b ? -1 : Number(a > b)));
}

if (import.meta.main) {
  writeFileSync(process.argv[2], JSON.stringify(projection(process.cwd())), { flag: "wx" });
}
