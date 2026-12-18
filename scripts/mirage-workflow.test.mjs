import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

for (const host of ["codex", "claude-code", "antigravity"]) {
  const root = new URL(`../harness/mirage/${host}/skills/${host === "antigravity" ? "mirage-mode" : "mode"}/`, import.meta.url);
  const read = path => readFileSync(new URL(path, root), "utf8");

  test(`${host}: every change enters the spec workflow, even under delegation`, () => {
    const entry = read("SKILL.md");
    const worker = read("worker.md");
    const design = read("playbooks/design-phase.md");
    for (const text of [entry, worker]) {
      assert.match(text, /playbooks\/design-phase\.md/);
      assert.match(text, /playbooks\/opening-a-pr\.md/);
    }
    assert.ok(entry.indexOf("playbooks/design-phase.md") < entry.indexOf("## Non-negotiables"));
    assert.match(design, /docs\/specs\/YYYY\/MM\/YYYY-MM-DD-/);
    assert.match(entry, /Every change.*human approval and implementation authorization/);
    assert.match(design, /AC-01/);
    assert.match(design, /review not required/);
    assert.match(design, /before each actor's first write/);
    assert.match(design, /manifest/i);
    assert.match(design, /Independent design review/);
    assert.match(worker, /receipt/i);
    const routes = ["autonomous-run", "autopilot-full", "multi-phase-plan", "prototype"].map(name => read(`playbooks/${name}.md`));
    for (const route of routes) assert.match(route, /design-phase\.md/);
    for (const text of [entry, worker, design, read("../principle-never-block-on-the-human/SKILL.md"), ...routes]) {
      assert.doesNotMatch(text, /stop only for a deploy|skip the plan|without waiting for its stop|countersign is the approval|out-of-band fixes in their own PR|Just do it|follows its usual playbook/i);
    }
  });

  test(`${host}: publication has one evidence contract, not an unconditional ready path`, () => {
    const opening = read("playbooks/opening-a-pr.md");
    for (const text of [opening, read("worker.md"), read("playbooks/autopilot-full.md")]) {
      assert.doesNotMatch(text, /draft: false|open PRs ready|never as a draft|40 lines|without .--draft/i);
    }
    const template = "references/pull_request_template.md";
    for (const text of [opening, read("playbooks/design-phase.md")]) assert.ok(text.includes(template), template);
    for (const term of ["draft", "waiver", "head", "merge", "duplicate"]) assert.ok(opening.toLowerCase().includes(term), term);
    const body = read(template);
    for (const field of ["Spec", "AC-", "Check", "Expected", "Observed", "Status", "Revision", "Evidence"]) assert.ok(body.includes(field), field);
    for (const name of ["shipping", "babysit", "autopilot-full", "autopilot-stack", "autonomous-run"]) assert.match(read(`playbooks/${name}.md`), /opening-a-pr\.md/);
  });
}

test("antigravity: setup-mirage configures project model tiers with safe preview and fallback", () => {
  const root = new URL("../harness/mirage/antigravity/", import.meta.url);
  const setup = readFileSync(new URL("skills/setup-mirage/SKILL.md", root), "utf8");
  const adapter = readFileSync(new URL("docs/harness/antigravity.md", root), "utf8");
  for (const text of [setup, adapter]) {
    assert.match(text, /\.agents\/rules\/mirage-models\.md/);
    assert.match(text, /~\/\.gemini\/config\/rules\/mirage-models\.md/);
    assert.match(text, /trigger: always_on/);
    for (const tier of ["inherit", "pro", "flash", "flash_lite"]) assert.ok(text.includes(tier), tier);
    assert.match(text, /symlink/i);
    assert.match(text, /cross-vendor/i);
  }
  for (const budget of ["large", "medium", "small"]) assert.match(setup, new RegExp(`\`${budget}\``));
  for (const role of [
    "feature, refactoring",
    "bug-fix",
    "perf-issue",
    "hillclimb",
    "judgment and prose",
    "arena runners",
    "arena cross-judge pool",
    "swarm workers",
    "interrogate reviewers",
  ]) {
    assert.ok(setup.includes(role), role);
  }
  assert.match(setup, /explicit approval/i);
  assert.match(setup, /hard-linked/i);
  assert.match(adapter, /^## Models$/m);
});
