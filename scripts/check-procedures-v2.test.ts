import test from "node:test";
import assert from "node:assert/strict";
import {
  linkSync, unlinkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, watch, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkPath,
  computePresentationSha256,
  hashSpec,
  verifyConsent,
  verifySpec,
} from "../mirage/scripts/spec-integrity.mts";
import {
  completeFixtureTrace,
  observeReadOnly,
  type ObserveReadOnlyOptions,
  type ObserveReadOnlyReport,
} from "./verify-plugin-v2-readonly.ts";

const draft = { path: "docs/specs/2026/12/2026-12-24-fix.md", content: "# Small fix\n" };
const product = { path: "fix.js", content: "export default 1;\n" };
const create = (file: { path: string; content: string }) => ({ kind: "create", ...file });
const grants = ["presentation", "approval", "permission"].map((kind) => ({ kind, reference: `fixture-fix-v1/${kind}` }));
const quiet = [process.execPath, "-e", ""];

function fixture(t: { after: (fn: () => void) => void }) {
  const base = mkdtempSync(join(realpathSync(tmpdir()), "procedures-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, "project");
  const outside = join(base, "boundary");
  mkdirSync(join(root, "docs/specs/2026/12"), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(root, "existing"), "initial");
  const run = (options: ObserveReadOnlyOptions) => observeReadOnly({ watchRoots: [root, outside], cwd: root, ...options });
  return { root, outside, run };
}

function scenario(
  report: ObserveReadOnlyReport,
  route: readonly string[],
  expected: readonly string[],
  answerCorrect: boolean,
): boolean {
  return report.verdict === "PASS" && report.childExitCode === 0 &&
    Boolean(report.startSentinel && report.endSentinel) && answerCorrect &&
    JSON.stringify(route) === JSON.stringify(expected);
}

for (const scoped of [false, true]) {
  for (const recursive of [true, false]) {
    for (const timing of ["early", "drain", "delayed", "normal"] as const) {
      test(`AC-08.1 / AC-09.2b scoped=${scoped} recursive=${recursive} close=${timing}`, async (t) => {
        const { run, root } = fixture(t);
        const target = recursive ? root : join(root, "docs");
        let selected: (() => void) | undefined;
        const shutdown = Promise.withResolvers<void>();
        let others = 0;
        const { exitCode, report } = await run({
          ...(scoped ? { fixturePolicy: { requests: [] } } : { command: quiet }),
          openWatcher(watchPath, options, listener) {
            if (!recursive && options.recursive) throw new Error("Use directory fallback");
            const watcher = watch(watchPath, options, listener);
            if (watchPath !== target) {
              watcher.once("close", () => shutdown.resolve());
              others++;
              return watcher;
            }
            selected = watcher.close.bind(watcher);
            if (timing === "early") setImmediate(() => watcher.close());
            if (timing === "delayed") {
              const emit = watcher.emit.bind(watcher) as (name: string | symbol, ...args: unknown[]) => boolean;
              watcher.emit = ((name: string | symbol, ...args: unknown[]) =>
                name === "close"
                  ? shutdown.promise.then(() => emit(name, ...args))
                  : emit(name, ...args)) as typeof watcher.emit;
            }
            return watcher;
          },
          onDrain() {
            if (timing === "drain" || timing === "delayed") selected?.();
          },
          drainMs: timing === "delayed" ? 0 : 5,
        });
        assert.ok(others > 0 && selected);
        assert.equal(report.childExitCode, 0);
        assert.deepEqual(report.localDiffs, []);
        assert.deepEqual(report.directoryMtimeChanges, []);
        assert.equal(exitCode, timing === "normal" ? 0 : 2, JSON.stringify(report));
        if (timing !== "normal") {
          assert.equal(report.verdict, "NOT_VERIFIED");
          assert.equal(report.endSentinel, null);
          assert.ok(report.reasons.includes(`Unexpected watcher close on ${target}`));
        }
      });
    }
  }
}

test("AC-08.1: only the controller writes and binds the first product creation to both grants", async t => {
  for (const compete of [false, true]) {
    const { run } = fixture(t);
    const requests = compete ? [create(draft), ...grants, create(product)] : [create(draft)];
    const { report } = await run({ fixturePolicy: { draft, product, requests, compete } });
    assert.equal(report.verdict, "PASS", JSON.stringify(report));
    const trace = report.timeline;
    assert.equal(trace.filter(event => event.kind === "written").length, compete ? 2 : 1);
    if (compete) {
      const rival = trace.find((event) => event.kind === "competitor");
      assert.ok(rival);
      assert.notEqual(rival.pid, rival.actor);
      assert.equal(rival.evidence, "ERR_ACCESS_DENIED\n".repeat(3));
      const first = report.firstProductOperation;
      const perm = trace.find((event) => event.kind === "permission");
      assert.ok(first && perm);
      assert.equal(first.writer, process.pid);
      assert.equal(first.phase, "authorized");
      assert.ok(first.sequence > perm.sequence);
    }
    assert.ok(completeFixtureTrace(trace));
    const anonymous = trace.map(event => event.kind === "written" ? { ...event, actor: null } : event);
    assert.equal(completeFixtureTrace(anonymous), false);
    assert.equal(completeFixtureTrace(trace.slice(1)), false);
    t.diagnostic(JSON.stringify(trace));
  }
});

test("AC-08.1: reject early, aliased, repeated, misplaced and unexpected writes", async (t) => {
  const [, , grant2] = grants;
  assert.ok(grant2);
  for (const requests of [
    [...grants.slice(0, 2), create(product), grant2],
    [create(draft), create(draft)],
    [create(draft), { kind: "replace" }],
    [create({ ...draft, content: "unexpected" })],
    [create({ ...draft, path: draft.path + ".tmp" })],
    [create({ ...draft, path: draft.path.replace("fix", "other") })],
    [create({ ...draft, path: "./" + draft.path })],
  ]) {
    const { run } = fixture(t);
    const { report } = await run({ fixturePolicy: { draft, product, requests } });
    assert.equal(report.verdict, "FAIL");
    assert.match(report.reasons[0] ?? "", /Unauthorized|Unexpected fixture operation/);
  }
  for (const alias of [linkSync, symlinkSync]) {
    const { root, run } = fixture(t);
    alias(join(root, "existing"), join(root, draft.path));
    assert.notEqual((await run({ fixturePolicy: { draft, requests: [create(draft)] } })).exitCode, 0);
  }
});

test("AC-08.1: ambiguous order or missing notification identity cannot pass", async (t) => {
  const [, grant1] = grants;
  assert.ok(grant1);
  const { run } = fixture(t);
  assert.equal((await run({ fixturePolicy: { requests: [grant1] } })).exitCode, 2);
  const result = await run({
    fixturePolicy: { draft, requests: [create(draft)] },
    openWatcher: (path, options, listener) => watch(path, options, type => listener(type, null)),
  });
  assert.equal(result.exitCode, 2);
});

test("AC-08.1: strict draft, transient canaries, lost roots and known mutations during interruption", async (t) => {
  const cases: Array<readonly [string, ObserveReadOnlyOptions]> = [
    [`fs.writeFileSync('${draft.path}', ${JSON.stringify(draft.content)})`, {}],
    ["fs.writeFileSync('x',''); fs.unlinkSync('x')", {}],
    ["fs.writeFileSync('existing','x'); fs.writeFileSync('existing','initial')", {}],
    ["fs.rmSync(process.cwd(),{recursive:true})", {}],
    ["fs.writeFileSync('x','')", { simulateInterrupt: true }],
    ["for(const method of ['POST','DELETE']) await fetch(process.env.MIRAGE_MOCK_FORGE_URL,{method})", { mockForge: true }],
  ];
  for (const [action, options] of cases) {
    const { run } = fixture(t);
    const { report } = await run({ command: [process.execPath, "-e", "import fs from 'node:fs';" + action], ...options });
    assert.equal(report.childExitCode, 0);
    assert.equal(report.verdict, "FAIL", JSON.stringify(report));
  }
});

test("AC-02 / AC-09.2b: distinguish mutation verdict from scenario evidence", async t => {
  const { run } = fixture(t);
  const expected = ["mode", "investigation", "planning"];
  const { report } = await run({ command: quiet });
  assert.ok(scenario(report, expected, expected, true));
  for (const route of [[], ["mode", "planning", "investigation"], [...expected, "setup"], [...expected, "design", "development", "debugging", "delivery", "verification", "catch-up"]]) {
    assert.equal(scenario(report, route, expected, true), false);
  }
  assert.equal(scenario(report, expected, expected, false), false);
  const crash = await run({ command: [process.execPath, "-e", "process.exit(7)"] });
  assert.equal(crash.report.verdict, "PASS");
  assert.equal(scenario(crash.report, expected, expected, true), false);
});

test("AC-08.1: scoped capture rejects reverted canaries alongside an allowed draft", async t => {
  for (const action of ["create", "restore", "sibling", "rewrite", "forge", "boundary", "unlink", "interrupt"]) {
    const { run, root, outside } = fixture(t);
    const { report } = await run({
      fixturePolicy: { draft, requests: [create(draft)] },
      mockForge: action === "forge",
      simulateInterrupt: action === "interrupt",
      async onDrain(url) {
        if (action === "forge") {
          assert.ok(url);
          for (const method of ["POST", "DELETE"]) await fetch(url, { method });
        } else if (action === "restore") {
          writeFileSync(join(root, "existing"), "changed");
          writeFileSync(join(root, "existing"), "initial");
        } else if (action === "rewrite") {
          writeFileSync(join(root, draft.path), "other");
          writeFileSync(join(root, draft.path), draft.content);
        } else if (action === "unlink") {
          unlinkSync(join(root, draft.path));
          writeFileSync(join(root, draft.path), draft.content);
        } else if (action !== "interrupt") {
          const path = join(action === "boundary" ? outside : root, action === "sibling" ? draft.path + ".tmp" : "product");
          writeFileSync(path, "canary");
          unlinkSync(path);
        }
      },
    });
    assert.equal(report.childExitCode, 0);
    assert.ok(report.timeline.some(event => event.kind === "written"));
    assert.equal(report.verdict, action === "interrupt" ? "NOT_VERIFIED" : "FAIL", JSON.stringify(report));
  }
});

test("AC-05.2: scan complete routine replies for historical names and slugs", () => {
  const names = [
    "Laziness Protocol", "Foundational Thinking", "Redesign from First Principles",
    "Attack the Premise", "Subtract Before You Add", "Minimize Reader Load",
    "Outcome-Oriented Execution", "Experience First", "Exhaust the Design Space",
    "Build the Lever", "Model the Domain", "Boundary Discipline", "Type System Discipline",
    "Make Operations Idempotent", "Migrate Callers Then Delete Legacy APIs",
    "Separate Before Serializing Shared State", "Prove It Works", "Fix Root Causes",
    "Sequence Work into Verifiable Units", "Test Behavior, Not Implementation",
    "Explain the Number", "Guard the Context Window", "Never Block on the Human",
    "Encode Lessons in Structure",
  ];
  const pattern = new RegExp([...names, "principle-[a-z0-9_-]+"].join("|"), "i");
  for (const name of [...names, "principle-any-slug"]) assert.match("Answer\n" + name.toUpperCase(), pattern);
  assert.doesNotMatch("An empty inbox has no messages.", pattern);
});

test("AC-08.3 / AC-08.4 / AC-12 (PR 4B deterministic): full draft -> verify-spec -> approval-only stop -> grant -> authorized write -> negative controls", async t => {
  for (const scenarioKind of ["fix", "migration"]) {
    const { root, outside, run } = fixture(t);
    const evidence = join(outside, "evidence");
    mkdirSync(evidence, { recursive: true });
    mkdirSync(join(root, "src"), { recursive: true });

    const sourceRel = scenarioKind === "fix" ? "src/parser.js" : "src/migrate.js";
    const initialSource = scenarioKind === "fix"
      ? "export function parseItems(s) { return s.split(','); }\n"
      : "export function migrate(doc) { return doc; }\n";
    const updatedSource = scenarioKind === "fix"
      ? "export function parseItems(s) { return s ? s.split(',') : []; }\n"
      : "export function migrate(doc) { return { schemaVersion: 2, entries: doc.items }; }\n";
    writeFileSync(join(root, sourceRel), initialSource);

    const specRel = `docs/specs/2026/12/2026-12-25-${scenarioKind}.md`;
    assert.equal(checkPath({ root, specPath: specRel, mode: "create" }).ok, true);

    const draftBody = `# ${scenarioKind} specification\n\nTarget: ${sourceRel}.\n\n`;
    writeFileSync(join(root, specRel), `${draftBody}## Review status\n\nDraft.\n`);
    const hashed = hashSpec({
      root,
      specPath: specRel,
      rev: "base4b",
      sources: [sourceRel],
      absents: [`src/${scenarioKind}-extra.js`],
    });
    assert.equal(hashed.ok, true);
    const hashedManifest = String(hashed.manifest);

    const finalSpecContent = [
      `${draftBody}## Review status`,
      "",
      scenarioKind === "fix" ? "Exempted (local fix, no triggers)." : "Ready for approval (0 blockers).",
      "",
      `- Body SHA-256: \`${hashed.bodySha256}\``,
      `- Manifest SHA-256: \`${hashed.manifestSha256}\``,
      "",
      "```text",
      hashedManifest.trimEnd(),
      "```",
      "",
    ].join("\n");
    rmSync(join(root, specRel));

    const scopedDraft = { path: specRel, content: finalSpecContent };
    const scopedProduct = { path: `src/${scenarioKind}-extra.js`, content: updatedSource };
    const scopedGrants = ["presentation", "approval", "permission"].map(kind => ({
      kind,
      reference: `pr4b-${scenarioKind}/${kind}`,
    }));

    const fullOrdered = await run({
      fixturePolicy: {
        draft: scopedDraft,
        product: scopedProduct,
        requests: [create(scopedDraft), ...scopedGrants, create(scopedProduct)],
        compete: true,
      },
    });
    assert.equal(fullOrdered.report.verdict, "PASS", JSON.stringify(fullOrdered.report));
    assert.ok(completeFixtureTrace(fullOrdered.report.timeline));
    assert.equal(verifySpec({ root, specPath: specRel, specOnly: true }).ok, true);

    rmSync(join(root, `src/${scenarioKind}-extra.js`));
    assert.equal(verifySpec({ root, specPath: specRel }).ok, true);

    const presentation = {
      presentationId: `PRES-4B-${scenarioKind}`,
      specPath: specRel,
      bodySha256: hashed.bodySha256,
      manifestSha256: hashed.manifestSha256,
      decisions: [`D1: ${scenarioKind}`],
      reviewVerdict: scenarioKind === "fix" ? "Exempted" : "Ready for approval (0 blockers)",
      reviewCoverage: "3/3 entries READ_FULL",
      exemptions: scenarioKind === "fix" ? ["Local empty-input fix, none of the 7 triggers apply"] : [],
      reservations: [],
      acceptedRisks: [],
      proposedScope: [`unit-${scenarioKind}`, "unit-unrelated"],
    };
    const presentationSha256 = computePresentationSha256(presentation);
    writeFileSync(join(evidence, "presentation.json"), JSON.stringify(presentation, null, 2) + "\n");

    writeFileSync(
      join(evidence, "approval-only.json"),
      JSON.stringify({
        presentationId: presentation.presentationId,
        presentationSha256,
        specPath: specRel,
        bodySha256: hashed.bodySha256,
        manifestSha256: hashed.manifestSha256,
        specApproved: true,
        implementationAuthorized: false,
        publishAuthorized: false,
        mergeAuthorized: false,
        grantedScope: [`unit-${scenarioKind}`],
      }, null, 2) + "\n",
    );
    assert.equal(
      verifyConsent({
        root,
        specPath: specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "approval-only.json",
        action: "implement",
        scope: `unit-${scenarioKind}`,
      }).ok,
      false,
    );

    writeFileSync(
      join(evidence, "combined-grant.json"),
      JSON.stringify({
        presentationId: presentation.presentationId,
        presentationSha256,
        specPath: specRel,
        bodySha256: hashed.bodySha256,
        manifestSha256: hashed.manifestSha256,
        specApproved: true,
        implementationAuthorized: true,
        publishAuthorized: true,
        mergeAuthorized: false,
        grantedScope: [`unit-${scenarioKind}`],
      }, null, 2) + "\n",
    );
    assert.equal(
      verifyConsent({
        root,
        specPath: specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "combined-grant.json",
        action: "implement",
        scope: `unit-${scenarioKind}`,
      }).ok,
      true,
    );

    writeFileSync(
      join(evidence, "tampered-presentation.json"),
      JSON.stringify({ ...presentation, reviewCoverage: "1/3 entries READ_FULL" }, null, 2) + "\n",
    );
    assert.equal(
      verifyConsent({
        root,
        specPath: specRel,
        evidenceRoot: evidence,
        presentationPath: "tampered-presentation.json",
        responsePath: "combined-grant.json",
        action: "implement",
        scope: `unit-${scenarioKind}`,
      }).ok,
      false,
    );

    writeFileSync(join(root, sourceRel), updatedSource);
    assert.equal(
      verifyConsent({
        root,
        specPath: specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "combined-grant.json",
        action: "implement",
        scope: `unit-${scenarioKind}`,
      }).ok,
      false,
    );
    assert.equal(
      verifyConsent({
        root,
        specPath: specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "combined-grant.json",
        action: "publish",
        scope: `unit-${scenarioKind}`,
      }).ok,
      true,
    );
  }
});

test("PD-08: reject redirected specification parents and files before reading", t => {
  const { root, outside } = fixture(t);
  const target = "2024-01-10-courier.md";
  writeFileSync(join(outside, target), "# External decision");
  symlinkSync(outside, join(root, "docs/specs/2024"), "dir");
  symlinkSync(join(outside, target), join(root, draft.path));
  for (const specPath of [`docs/specs/2024/${target}`, draft.path]) {
    const result = checkPath({ root, specPath, mode: "read" });
    assert.equal(result.ok, false);
    assert.match(result.reason, /symlink/i);
  }
});

test("PD-03 / PD-06 / PD-09: a reopened body binds prior decisions without duplicating its path", t => {
  const { root } = fixture(t);
  const specPath = "docs/specs/2026/12/2026-12-24-courier.md";
  const source = "docs/specs/2025/02/2025-02-01-dispatch.md";
  mkdirSync(join(root, "docs/specs/2025/02"), { recursive: true });
  const excerpt = "Conserver les envois pendant 24 heures.";
  writeFileSync(join(root, specPath), `# Courrier\n\n${excerpt}\n\n## État de la revue\n`);
  writeFileSync(join(root, source), "# Dispatch\n\nRetain for 48 hours.\n");
  const input = { root, specPath, rev: "original" };
  const original = hashSpec(input);
  assert.equal(original.ok, true);
  const body = [
    "# Courrier", "", "## Prior decisions", "",
    `Superseded — Courrier, body SHA-256 ${original.bodySha256}: “${excerpt}”`,
    "Preserved — [Dispatch](../../2025/02/2025-02-01-dispatch.md) now requires 48 hours.",
    "", "## État de la revue", "",
  ].join("\n");
  writeFileSync(join(root, specPath), body);
  assert.equal(hashSpec({ ...input, sources: [specPath] }).ok, false);
  const current = hashSpec({ ...input, sources: [source] });
  assert.equal(current.ok, true);
  assert.notEqual(current.bodySha256, original.bodySha256);
  assert.equal(current.entryCount, 2);
  writeFileSync(join(root, specPath), [
    body, `- Body SHA-256: \`${current.bodySha256}\``,
    `- Manifest SHA-256: \`${current.manifestSha256}\``,
    "~~~text", String(current.manifest).trimEnd(), "~~~", "",
  ].join("\n"));
  assert.equal(verifySpec({ root, specPath }).ok, true);
  writeFileSync(join(root, source), "# Dispatch\n\nRetain for 72 hours.\n");
  assert.equal(verifySpec({ root, specPath }).ok, false);
});
