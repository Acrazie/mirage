import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export function retainEvidence(raw, destination) {
  if (!existsSync(raw)) return;
  const top = /^(?:projection|outcomes|python-summary)\.json$/u;
  const python = /^python\/[1-9]\d*\/(?:launch\.json|process\.json|report\.xml|events\.json|std(?:out|err)\.log)$/u;
  const matrix = /^(?:repo|statechart|watch-pr|tools)\/mirage-matrix-[\w-]+\/(?:summary\.json|(?:bun|node24|node26)-[1-9]\d*\/(?:receipt\.json|process\.json|process\.log|report\.xml|node-events\.jsonl|bun-events\.json|cases\.json))$/u;
  let total = 0;
  function collect(dir, depth) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const source = join(dir, entry.name);
      if (entry.isDirectory() && depth < 3) collect(source, depth + 1);
      const path = relative(raw, source);
      if (![top, python, matrix].some(pattern => pattern.test(path))) continue;
      const stat = lstatSync(source);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 8_000_000) throw new Error(`Unsafe evidence file: ${path}`);
      total += stat.size;
      if (total > 32_000_000) throw new Error("Evidence upload exceeds its byte budget");
      const target = join(destination, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, readFileSync(source), { flag: "wx" });
    }
  }
  mkdirSync(destination);
  collect(raw, 0);
}
