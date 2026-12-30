import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canonicalJson,
  checkPath,
  computePresentationSha256,
  freezeBatch,
  hashSpec,
  scanSpecs,
  verifyBatch,
  verifyConsent,
  verifySpec,
} from "../mirage/scripts/spec-integrity.mts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_PATH = join(REPO_ROOT, "mirage", "scripts", "spec-integrity.mts");
const OBSERVER_SCRIPT = join(REPO_ROOT, "scripts", "verify-plugin-v2-readonly.ts");
const RUNTIMES = [
  { name: "node", bin: "node" },
  { name: "bun", bin: "bun" },
];

function runCliRuntime(bin: string, args: readonly string[]) {
  const res = spawnSync(bin, [SCRIPT_PATH, ...args], { encoding: "utf8" });
  assert.equal(res.error, undefined, `${bin} spawn failed: ${res.error?.message}`);
  const parsed = JSON.parse(res.stdout) as {
    ok: boolean;
    mode?: string;
    entriesChecked?: number;
    errors?: string[];
    presentationSha256?: string;
  };
  return { status: res.status, json: parsed, stderr: res.stderr };
}

function withTempDir<T>(fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "mirage-spec-integrity-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

interface BaselineFixture {
  specRel: string;
  bodySha256: string;
  manifestSha256: string;
  manifest: string;
}

function buildBaselineFixture(
  root: string,
  { heading = "## Review status", specRel = "docs/specs/2026/12/2026-12-25-sample.md" } = {},
): BaselineFixture {
  mkdirSync(join(root, "src"), { recursive: true });
  mkdirSync(join(root, dirname(specRel)), { recursive: true });
  writeFileSync(join(root, "src", "config.js"), "export const retries = 3;\n", "utf8");
  writeFileSync(join(root, "src", "index.js"), "export const version = 1;\n", "utf8");

  const draftBody = [
    "# Sample Specification",
    "",
    "Change default retries from 3 to 5.",
    "",
    "## Criteria",
    "",
    "- `AC-01`: `retries` equals 5.",
    "",
  ].join("\n");

  const initialSpec = `${draftBody}${heading}\n\nDraft.\n`;
  writeFileSync(join(root, specRel), initialSpec, "utf8");

  const hashed = hashSpec({
    root,
    specPath: specRel,
    rev: "abc1234",
    sources: ["src/config.js", "src/index.js"],
    absents: ["src/new-feature.js"],
  });
  assert.equal(hashed.ok, true, String(hashed.reason ?? ""));
  const manifest = String(hashed.manifest);
  const bodySha256 = String(hashed.bodySha256);
  const manifestSha256 = String(hashed.manifestSha256);

  const finalSpec = [
    draftBody + heading,
    "",
    "Ready for approval (0 blockers).",
    "",
    `- Body SHA-256: \`${bodySha256}\``,
    `- Manifest SHA-256: \`${manifestSha256}\``,
    "",
    "```text",
    manifest.trimEnd(),
    "```",
    "",
  ].join("\n");
  writeFileSync(join(root, specRel), finalSpec, "utf8");

  return {
    specRel,
    bodySha256,
    manifestSha256,
    manifest,
  };
}

function writeConsentPair(
  evidenceRoot: string,
  fixture: BaselineFixture,
  {
    presentationOverrides = {},
    responseOverrides = {},
  }: { presentationOverrides?: Record<string, unknown>; responseOverrides?: Record<string, unknown> } = {},
) {
  mkdirSync(evidenceRoot, { recursive: true });
  const presentation = {
    presentationId: "PRES-001",
    specPath: fixture.specRel,
    bodySha256: fixture.bodySha256,
    manifestSha256: fixture.manifestSha256,
    decisions: ["D1: Update retries to 5"],
    reviewVerdict: "Ready for approval (0 blockers)",
    reviewCoverage: "4/4 entries READ_FULL, 0 omitted",
    exemptions: [],
    reservations: ["Minor: keep default timeout unchanged"],
    acceptedRisks: [],
    proposedScope: ["unit-a", "unit-b"],
    ...presentationOverrides,
  };
  const presentationSha256 = computePresentationSha256(presentation);
  const response = {
    presentationId: presentation.presentationId,
    presentationSha256,
    specPath: fixture.specRel,
    bodySha256: fixture.bodySha256,
    manifestSha256: fixture.manifestSha256,
    specApproved: true,
    implementationAuthorized: true,
    publishAuthorized: false,
    mergeAuthorized: false,
    grantedScope: ["unit-a"],
    ...responseOverrides,
  };

  writeFileSync(join(evidenceRoot, "presentation.json"), JSON.stringify(presentation, null, 2) + "\n", "utf8");
  writeFileSync(join(evidenceRoot, "response.json"), JSON.stringify(response, null, 2) + "\n", "utf8");
  return { presentation, response, presentationSha256 };
}

test("AC-11.1(1): hash and verify-spec pass on clean baseline and merged historical specs across Node 26 and Bun 1.5.0", () => {
  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    const outputs = RUNTIMES.map(({ bin }) =>
      runCliRuntime(bin, [
        "verify-spec",
        "--root",
        root,
        "--spec",
        fixture.specRel,
        "--expected-body",
        fixture.bodySha256,
        "--expected-manifest",
        fixture.manifestSha256,
        "--expected-path",
        fixture.specRel,
      ]),
    );
    for (const out of outputs) {
      assert.equal(out.status, 0);
      assert.equal(out.json.ok, true);
      assert.equal(out.json.mode, "full");
      assert.equal(out.json.entriesChecked, 4);
    }
    const [out0, out1] = outputs;
    assert.ok(out0 && out1);
    assert.deepEqual(out0.json, out1.json);

    const hashOutputs = RUNTIMES.map(({ bin }) =>
      runCliRuntime(bin, [
        "hash",
        "--root",
        root,
        "--spec",
        fixture.specRel,
        "--rev",
        "abc1234",
        "--source",
        "src/config.js",
        "--source",
        "src/index.js",
        "--absent",
        "src/new-feature.js",
      ]),
    );
    const [h0, h1] = hashOutputs;
    assert.ok(h0 && h1);
    assert.equal(h0.status, 0);
    assert.deepEqual(h0.json, h1.json);
  });

  for (const specRel of [
    "docs/specs/2026/12/2026-12-23-mirage-2.md",
    "docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md",
  ]) {
    const outputs = RUNTIMES.map(({ bin }) =>
      runCliRuntime(bin, ["verify-spec", "--root", REPO_ROOT, "--spec", specRel, "--spec-only"]),
    );
    for (const out of outputs) {
      assert.equal(out.status, 0, `${specRel} failed --spec-only: ${JSON.stringify(out.json)}`);
      assert.equal(out.json.ok, true);
      assert.equal(out.json.mode, "spec-only");
    }
    const [s0, s1] = outputs;
    assert.ok(s0 && s1);
    assert.deepEqual(s0.json, s1.json);
  }

  const fullMergedLot05 = runCliRuntime(process.execPath, [
    "verify-spec",
    "--root",
    REPO_ROOT,
    "--spec",
    "docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md",
  ]);
  assert.equal(fullMergedLot05.status, 1);
  assert.equal(fullMergedLot05.json.ok, false);
  assert.ok((fullMergedLot05.json.errors ?? []).length > 0);
});

test("AC-11.1(2)-(5): detects body alteration, path substitution, source alteration/symlink/hardlink, and absence violation", () => {
  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    const specFile = join(root, fixture.specRel);
    writeFileSync(specFile, readFileSync(specFile, "utf8").replace("retries from 3 to 5", "retries from 3 to 6"));
    const res = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /Body SHA-256 mismatch/.test(e)));
  });

  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    const res1 = verifySpec({
      root,
      specPath: fixture.specRel,
      expectedPath: "docs/specs/2026/12/2026-12-25-other.md",
    });
    assert.equal(res1.ok, false);
    assert.ok(res1.errors.some((e) => /Path substitution/.test(e)));

    const renamedRel = "docs/specs/2026/12/2026-12-25-renamed.md";
    writeFileSync(join(root, renamedRel), readFileSync(join(root, fixture.specRel), "utf8"));
    const res2 = verifySpec({ root, specPath: renamedRel });
    assert.equal(res2.ok, false);
    assert.ok(res2.errors.some((e) => /path substitution/i.test(e)));
  });

  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    writeFileSync(join(root, "src", "config.js"), "export const retries = 9;\n");
    const res = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /src\/config\.js/.test(e) && /SHA-256 mismatch/.test(e)));
  });

  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    const target = join(root, "src", "real-config.js");
    writeFileSync(target, readFileSync(join(root, "src", "config.js")));
    rmSync(join(root, "src", "config.js"));
    symlinkSync(target, join(root, "src", "config.js"));
    const res = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /Symlink destination forbidden/.test(e)));
  });

  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    linkSync(join(root, "src", "config.js"), join(root, "src", "config-hardlink.js"));
    const res = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /Multi-hard-link file forbidden/.test(e)));
  });

  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    writeFileSync(join(root, "src", "new-feature.js"), "export const x = 1;\n");
    const res = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /Expected absent path exists: src\/new-feature\.js/.test(e)));
  });

  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    symlinkSync(join(root, "src", "nonexistent-target.js"), join(root, "src", "new-feature.js"));
    const res = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /Expected absent path violated.*src\/new-feature\.js/.test(e)));
  });
});

test("AC-11.1(6) & R2-L2: rejects 0/2 review headings, trailing H2, CR endings, self-referential manifest, and unclosed fences", () => {
  withTempDir((root) => {
    const fixture = buildBaselineFixture(root);
    const specFile = join(root, fixture.specRel);
    const valid = readFileSync(specFile, "utf8");

    writeFileSync(specFile, valid.replace("## Review status", "## Notes"));
    assert.equal(verifySpec({ root, specPath: fixture.specRel }).ok, false);

    writeFileSync(specFile, "## Review status\n\nFirst.\n\n" + valid);
    assert.equal(verifySpec({ root, specPath: fixture.specRel }).ok, false);

    writeFileSync(specFile, valid + "\n## Appendix\n\nTrailing.\n");
    assert.equal(verifySpec({ root, specPath: fixture.specRel }).ok, false);

    writeFileSync(specFile, valid.replaceAll("\n", "\r\n"));
    assert.equal(verifySpec({ root, specPath: fixture.specRel }).ok, false);

    writeFileSync(
      specFile,
      valid.replace("```text\n", `\`\`\`text\nself.md abc1234 ${fixture.manifestSha256}\n`),
    );
    const selfRef = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(selfRef.ok, false);
    assert.ok(selfRef.errors.some((e) => /Self-referential manifest hash/.test(e)));

    writeFileSync(specFile, "# Sample\n\n```js\nconst x = 1;\n\n## Review status\n\nDraft.\n");
    const unclosedBacktick = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(unclosedBacktick.ok, false);
    assert.ok(unclosedBacktick.errors.some((e) => /Unclosed fenced code block/.test(e)));

    writeFileSync(specFile, "# Sample\n\n~~~\nconst y = 2;\n\n## Review status\n\nDraft.\n");
    const unclosedTilde = verifySpec({ root, specPath: fixture.specRel });
    assert.equal(unclosedTilde.ok, false);
    assert.ok(unclosedTilde.errors.some((e) => /Unclosed fenced code block/.test(e)));
  });
});

test("AC-10.1(1)-(6): distinct approval, implementation, publish, merge grants, scope rules, evidence-root confinement, and verdict allowlist", () => {
  withTempDir((outer) => {
    const root = join(outer, "project");
    const evidence = join(outer, "evidence");
    const fixture = buildBaselineFixture(root);

    writeConsentPair(evidence, fixture, {
      responseOverrides: { specApproved: true, implementationAuthorized: false },
    });
    const approvalOnly = verifyConsent({
      root,
      specPath: fixture.specRel,
      evidenceRoot: evidence,
      presentationPath: "presentation.json",
      responsePath: "response.json",
      action: "implement",
      scope: "unit-a",
    });
    assert.equal(approvalOnly.ok, false);
    assert.ok((approvalOnly.errors as string[]).some((e) => /implementation authorization/i.test(e)));

    const { presentation, presentationSha256 } = writeConsentPair(evidence, fixture);
    const reorderedPresentation = Object.fromEntries(Object.entries(presentation).reverse());
    assert.equal(canonicalJson(presentation), canonicalJson(reorderedPresentation));
    assert.equal(computePresentationSha256(reorderedPresentation), presentationSha256);

    const cliOutputs = RUNTIMES.map(({ bin }) =>
      runCliRuntime(bin, [
        "verify-consent",
        "--root",
        root,
        "--spec",
        fixture.specRel,
        "--evidence-root",
        evidence,
        "--presentation",
        "presentation.json",
        "--response",
        "response.json",
        "--action",
        "implement",
        "--scope",
        "unit-a",
        "--expected-presentation-sha",
        presentationSha256,
      ]),
    );
    for (const out of cliOutputs) {
      assert.equal(out.status, 0);
      assert.equal(out.json.ok, true);
      assert.equal(out.json.presentationSha256, presentationSha256);
    }
    const [c0, c1] = cliOutputs;
    assert.ok(c0 && c1);
    assert.deepEqual(c0.json, c1.json);

    for (const badScope of [["*"], ["all"], [], ["unit-c"]]) {
      writeConsentPair(evidence, fixture, { responseOverrides: { grantedScope: badScope } });
      const res = verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "implement",
      });
      assert.equal(res.ok, false);
    }

    writeConsentPair(evidence, fixture, { responseOverrides: { grantedScope: ["unit-a"] } });
    const wrongUnit = verifyConsent({
      root,
      specPath: fixture.specRel,
      evidenceRoot: evidence,
      presentationPath: "presentation.json",
      responsePath: "response.json",
      action: "implement",
      scope: "unit-b",
    });
    assert.equal(wrongUnit.ok, false);
    assert.ok((wrongUnit.errors as string[]).some((e) => /not explicitly granted/.test(e)));

    const missingPres = verifyConsent({
      root,
      specPath: fixture.specRel,
      evidenceRoot: evidence,
      presentationPath: "does-not-exist.json",
      responsePath: "response.json",
      action: "implement",
    });
    assert.equal(missingPres.ok, false);

    writeConsentPair(evidence, fixture, {
      responseOverrides: { implementationAuthorized: true, publishAuthorized: false, mergeAuthorized: false },
    });
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "publish",
      }).ok,
      false,
    );
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "merge",
      }).ok,
      false,
    );

    writeFileSync(join(root, "src", "config.js"), "export const retries = 5;\n");
    writeFileSync(join(root, "src", "new-feature.js"), "export const added = true;\n");

    writeConsentPair(evidence, fixture, {
      responseOverrides: { publishAuthorized: true, mergeAuthorized: true },
    });
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "implement",
      }).ok,
      false,
    );
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "publish",
      }).ok,
      true,
    );
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "merge",
      }).ok,
      true,
    );

    for (const badVerdict of ["Draft", "Pending", "Changes requested", "Not ready for approval", "Ready with 1 blocker"]) {
      writeConsentPair(evidence, fixture, { presentationOverrides: { reviewVerdict: badVerdict } });
      assert.equal(
        verifyConsent({
          root,
          specPath: fixture.specRel,
          evidenceRoot: evidence,
          presentationPath: "presentation.json",
          responsePath: "response.json",
          action: "publish",
        }).ok,
        false,
      );
    }

    writeConsentPair(evidence, fixture, {
      presentationOverrides: { reviewVerdict: "Exempted", exemptions: [] },
      responseOverrides: { publishAuthorized: true },
    });
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "publish",
      }).ok,
      false,
    );

    writeConsentPair(evidence, fixture, {
      presentationOverrides: { reviewVerdict: "Exempted", exemptions: ["Minor internal typo, no triggers"] },
      responseOverrides: { publishAuthorized: true },
    });
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "publish",
      }).ok,
      true,
    );

    const escaped = join(outer, "escaped.json");
    writeFileSync(escaped, readFileSync(join(evidence, "presentation.json")));
    symlinkSync(escaped, join(evidence, "link-pres.json"));
    assert.equal(
      verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "link-pres.json",
        responsePath: "response.json",
        action: "publish",
      }).ok,
      false,
    );
  });
});

test("AC-11.1(7) & R2-L1: detects constant-hash verdict, reservation, exemption, and coverage substitution", () => {
  withTempDir((outer) => {
    const root = join(outer, "project");
    const evidence = join(outer, "evidence");
    const fixture = buildBaselineFixture(root);
    const { presentation } = writeConsentPair(evidence, fixture);

    const mutations = [
      { ...presentation, reviewVerdict: "Exempted", exemptions: ["Post-hoc exemption"] },
      { ...presentation, reviewVerdict: "Not ready for approval" },
      { ...presentation, reservations: [] },
      { ...presentation, exemptions: ["Injected exemption"] },
      { ...presentation, reviewCoverage: "2/4 entries READ_FULL" },
      { ...presentation, acceptedRisks: ["Silent risk"] },
    ];

    for (const tampered of mutations) {
      assert.equal(tampered.bodySha256, fixture.bodySha256);
      assert.equal(tampered.manifestSha256, fixture.manifestSha256);
      writeFileSync(join(evidence, "presentation.json"), JSON.stringify(tampered, null, 2) + "\n", "utf8");
      const res = verifyConsent({
        root,
        specPath: fixture.specRel,
        evidenceRoot: evidence,
        presentationPath: "presentation.json",
        responsePath: "response.json",
        action: "implement",
        scope: "unit-a",
      });
      assert.equal(res.ok, false);
      assert.ok((res.errors as string[]).some((e) => /presentationSha256/.test(e)));
    }
  });
});

test("AC-11.1(8) & SI-D4 (Lot 01 medium reserve): refuses symlink parent and symlink destination with zero writes under observeReadOnly", () => {
  const outer = mkdtempSync(join(tmpdir(), "mirage-lot01-reserve-"));
  try {
    const project = join(outer, "project");
    const external = join(outer, "external-target");
    mkdirSync(join(project, "docs", "specs", "2026"), { recursive: true });
    mkdirSync(external, { recursive: true });
    symlinkSync(external, join(project, "docs", "specs", "2026", "12"));

    for (const { bin } of RUNTIMES) {
      const parentCreate = spawnSync(
        "node",
        [
          OBSERVER_SCRIPT,
          "--watch-root",
          project,
          "--watch-root",
          external,
          "--",
          bin,
          SCRIPT_PATH,
          "check-path",
          "--root",
          project,
          "--spec",
          "docs/specs/2026/12/new-spec.md",
          "--mode",
          "create",
        ],
        { encoding: "utf8" },
      );
      const report = JSON.parse(parentCreate.stdout);
      assert.equal(parentCreate.status, 0, JSON.stringify(report.reasons));
      assert.equal(report.verdict, "PASS");
      assert.equal(report.childExitCode, 1);
    }

    const project2 = join(outer, "project2");
    const external2 = join(outer, "external-target2");
    mkdirSync(join(project2, "docs", "specs", "2026", "12"), { recursive: true });
    mkdirSync(external2, { recursive: true });
    writeFileSync(join(external2, "secret.md"), "# Secret\n");
    symlinkSync(join(external2, "secret.md"), join(project2, "docs", "specs", "2026", "12", "new-spec.md"));

    for (const { bin } of RUNTIMES) {
      for (const mode of ["create", "read"]) {
        const destCheck = spawnSync(
          "node",
          [
            OBSERVER_SCRIPT,
            "--watch-root",
            project2,
            "--watch-root",
            external2,
            "--",
            bin,
            SCRIPT_PATH,
            "check-path",
            "--root",
            project2,
            "--spec",
            "docs/specs/2026/12/new-spec.md",
            "--mode",
            mode,
          ],
          { encoding: "utf8" },
        );
        const report = JSON.parse(destCheck.stdout);
        assert.equal(destCheck.status, 0, JSON.stringify(report.reasons));
        assert.equal(report.verdict, "PASS");
        assert.equal(report.childExitCode, 1);
      }
    }

    for (const badPath of ["/etc/passwd", "docs\\specs\\a.md", "docs//a.md", "docs/", "../escape.md", "docs/./a.md"]) {
      assert.equal(checkPath({ root: project2, specPath: badPath, mode: "create" }).ok, false);
    }
    const symlinkRoot = join(outer, "root-link");
    symlinkSync(project2, symlinkRoot);
    assert.equal(checkPath({ root: symlinkRoot, specPath: "docs/specs/2026/12/ok.md", mode: "create" }).ok, false);
  } finally {
    rmSync(outer, { recursive: true, force: true });
  }
});

test("SI-D2: uniform exit code 2 on CLI usage errors across Node 26 and Bun 1.5.0", () => {
  const badInvocations = [
    [],
    ["unknown-cmd"],
    ["check-path", "--root", REPO_ROOT],
    ["check-path", "--root", REPO_ROOT, "--spec", "README.md", "--mode", "write"],
    [
      "verify-consent",
      "--root",
      REPO_ROOT,
      "--spec",
      "README.md",
      "--presentation",
      "a.json",
      "--response",
      "b.json",
      "--action",
      "deploy",
    ],
  ];
  for (const args of badInvocations) {
    for (const { bin } of RUNTIMES) {
      const out = runCliRuntime(bin, args);
      assert.equal(out.status, 2, `${bin} ${args.join(" ")} expected exit 2, got ${out.status}`);
      assert.equal(out.json.ok, false);
    }
  }
});

test("W1-01: spec-integrity rejects POSIX FIFO and trailing-slash symlink root without hanging", () => {
  withTempDir((root) => {
    const fifoSpec = join(root, "spec.fifo");
    const mk = spawnSync("mkfifo", [fifoSpec]);
    if (mk.status === 0) {
      const checkRes = checkPath({ root, specPath: "spec.fifo", mode: "read" });
      assert.equal(checkRes.ok, false);
      const verifyRes = verifySpec({ root, specPath: "spec.fifo" });
      assert.equal(verifyRes.ok, false);
      const consentRes = verifyConsent({
        root,
        specPath: "spec.fifo",
        presentationPath: "spec.fifo",
        responsePath: "spec.fifo",
        action: "implement",
      });
      assert.equal(consentRes.ok, false);
    }
    const outer = mkdtempSync(join(tmpdir(), "mirage-si-symroot-"));
    try {
      const symRoot = join(outer, "link");
      symlinkSync(root, symRoot);
      const res = checkPath({ root: symRoot + "/", specPath: "spec.md", mode: "create" });
      assert.equal(res.ok, false);
      if (!res.ok) assert.match(res.reason, /symlink/i);
    } finally {
      rmSync(outer, { recursive: true, force: true });
    }
  });
});

function cleanupReadOnlyTree(target: string): void {
  const chmodWalk = (current: string): void => {
    try {
      const st = lstatSync(current);
      if (st.isSymbolicLink()) return;
      if (st.isDirectory()) {
        chmodSync(current, 0o755);
        for (const entry of readdirSync(current)) chmodWalk(join(current, entry));
      } else {
        chmodSync(current, 0o644);
      }
    } catch {
      void 0;
    }
  };
  chmodWalk(target);
  rmSync(target, { recursive: true, force: true });
}

test("W2-01: freeze-batch and verify-batch enforce immutability, PD-09 external original, reserved paths, and rollback", () => {
  withTempDir((rawOuter) => {
    const outer = realpathSync(rawOuter);
    const root = join(outer, "repo");
    const batchDir = join(outer, "batch-valid");
    mkdirSync(join(root, "docs/specs/2026/12"), { recursive: true });
    mkdirSync(join(root, "src"), { recursive: true });

    const specRel = "docs/specs/2026/12/2026-12-30-reopened.md";
    const srcRel = "src/app.js";
    const absentRel = "src/absent.js";
    const originalContent = "# Ancienne spec\n\nCorps original.\n\n## État de la revue\n\nAncien état.\n";
    const reopenedContent = "# Reopened spec\n\nUpdated body.\n\n## Review status\n\nPending.\n";
    const originalFile = join(outer, "original-spec.md");
    writeFileSync(originalFile, originalContent);
    writeFileSync(join(root, specRel), reopenedContent);
    writeFileSync(join(root, srcRel), "export const ok = true;\n");

    try {
      const frozen = freezeBatch({
        root,
        specPath: specRel,
        rev: "base123",
        batchDir,
        sources: [srcRel],
        absents: [absentRel],
        originalFile,
        originalSpec: specRel,
        originalRev: "orig456",
        originalHeading: "## État de la revue",
      });
      assert.equal(frozen.ok, true, JSON.stringify(frozen));
      assert.equal(frozen.entryCount, 3);
      assert.equal(typeof frozen.manifest, "string");
      assert.equal((frozen.manifest as string).includes("__original__"), false);
      assert.equal((lstatSync(join(batchDir, "MANIFEST.txt")).mode & 0o222), 0);
      assert.equal((lstatSync(join(batchDir, "ORIGINAL.json")).mode & 0o222), 0);
      assert.equal((lstatSync(join(batchDir, "__original__", specRel)).mode & 0o222), 0);

      const verified = verifyBatch({ root, specPath: specRel, batchDir });
      assert.equal(verified.ok, true, JSON.stringify(verified));
      assert.equal(verified.originalVerified, true);
      assert.equal(verified.entriesChecked, 3);

      // Existing batchDir rejected
      const existsRes = freezeBatch({ root, specPath: specRel, rev: "base123", batchDir });
      assert.equal(existsRes.ok, false);

      // Inside-repo and ancestor batchDir rejected
      assert.equal(freezeBatch({ root, specPath: specRel, rev: "base123", batchDir: join(root, "inside-batch") }).ok, false);
      assert.equal(freezeBatch({ root, specPath: specRel, rev: "base123", batchDir: outer }).ok, false);

      // Symlinked batchDir with trailing slash rejected by verify-batch
      const symBatch = join(outer, "sym-batch");
      symlinkSync(batchDir, symBatch);
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir: symBatch + "/" }).ok, false);

      // Reserved paths rejected in freeze-batch
      for (const reserved of ["MANIFEST.txt", "ORIGINAL.json", "__original__", "__original__/x.md"]) {
        assert.equal(
          freezeBatch({ root, specPath: specRel, rev: "base123", batchDir: join(outer, "b-res"), sources: [reserved] }).ok,
          false,
        );
        assert.equal(
          freezeBatch({ root, specPath: specRel, rev: "base123", batchDir: join(outer, "b-res2"), absents: [reserved] }).ok,
          false,
        );
        assert.equal(
          freezeBatch({
            root,
            specPath: specRel,
            rev: "base123",
            batchDir: join(outer, "b-res3"),
            originalFile,
            originalSpec: reserved,
            originalRev: "orig456",
          }).ok,
          false,
        );
      }

      // Duplicate paths rejected
      assert.equal(
        freezeBatch({ root, specPath: specRel, rev: "base123", batchDir: join(outer, "b-dup"), sources: [srcRel, srcRel] }).ok,
        false,
      );
      assert.equal(
        freezeBatch({ root, specPath: specRel, rev: "base123", batchDir: join(outer, "b-dup2"), sources: [srcRel], absents: [srcRel] }).ok,
        false,
      );

      // EEXIST race hook must NOT delete pre-existing directory
      const raceBatch = join(outer, "race-batch");
      const raceRes = freezeBatch({
        root,
        specPath: specRel,
        rev: "base123",
        batchDir: raceBatch,
        hooks: {
          beforeMkdir: () => {
            mkdirSync(raceBatch);
            writeFileSync(join(raceBatch, "sentinel.txt"), "keep-me\n");
          },
        },
      });
      assert.equal(raceRes.ok, false);
      assert.equal(readFileSync(join(raceBatch, "sentinel.txt"), "utf8"), "keep-me\n");

      // Mid-batch write failure rolls back and leaves zero directory
      const rollbackBatch = join(outer, "rollback-batch");
      const badOrig = join(outer, "bad-orig.md");
      writeFileSync(badOrig, "# Bad\r\n\n## Review status\n");
      assert.equal(
        freezeBatch({
          root,
          specPath: specRel,
          rev: "base123",
          batchDir: rollbackBatch,
          originalFile: badOrig,
          originalSpec: specRel,
          originalRev: "orig456",
        }).ok,
        false,
      );
      assert.throws(() => lstatSync(rollbackBatch), /ENOENT/);

      // FIFO and symlink original-file rejected without hanging
      const fifoOrig = join(outer, "orig.fifo");
      if (spawnSync("mkfifo", [fifoOrig]).status === 0) {
        assert.equal(
          freezeBatch({
            root,
            specPath: specRel,
            rev: "base123",
            batchDir: join(outer, "b-fifo"),
            originalFile: fifoOrig,
            originalSpec: specRel,
            originalRev: "orig456",
          }).ok,
          false,
        );
      }
      const symOrig = join(outer, "orig.link");
      symlinkSync(originalFile, symOrig);
      assert.equal(
        freezeBatch({
          root,
          specPath: specRel,
          rev: "base123",
          batchDir: join(outer, "b-symorig"),
          originalFile: symOrig,
          originalSpec: specRel,
          originalRev: "orig456",
        }).ok,
        false,
      );
      const hardOrig = join(outer, "orig.hard");
      linkSync(originalFile, hardOrig);
      assert.equal(
        freezeBatch({
          root,
          specPath: specRel,
          rev: "base123",
          batchDir: join(outer, "b-hardorig"),
          originalFile: hardOrig,
          originalSpec: specRel,
          originalRev: "orig456",
        }).ok,
        false,
      );

      // Drifted live source, live spec body, and appeared absent file
      writeFileSync(join(root, srcRel), "export const ok = false;\n");
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir }).ok, false);
      writeFileSync(join(root, srcRel), "export const ok = true;\n");

      writeFileSync(join(root, specRel), "# Drifted spec\n\nNew text.\n\n## Review status\n\nPending.\n");
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir }).ok, false);
      writeFileSync(join(root, specRel), reopenedContent);

      writeFileSync(join(root, absentRel), "appeared\n");
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir }).ok, false);
      rmSync(join(root, absentRel));

      // Writable frozen file fails verify-batch
      chmodSync(join(batchDir, srcRel), 0o644);
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir }).ok, false);
      chmodSync(join(batchDir, srcRel), 0o444);

      // Tampered __original__ copy sets originalVerified: false
      const origCopyPath = join(batchDir, "__original__", specRel);
      chmodSync(origCopyPath, 0o644);
      writeFileSync(origCopyPath, "# Tampered\n\n## État de la revue\n");
      chmodSync(origCopyPath, 0o444);
      const badOrigVer = verifyBatch({ root, specPath: specRel, batchDir });
      assert.equal(badOrigVer.ok, false);
      assert.equal(badOrigVer.originalVerified, false);

      // Restore __original__ then corrupt ORIGINAL.json schema
      chmodSync(origCopyPath, 0o644);
      writeFileSync(origCopyPath, originalContent);
      chmodSync(origCopyPath, 0o444);
      const origJsonPath = join(batchDir, "ORIGINAL.json");
      chmodSync(origJsonPath, 0o644);
      writeFileSync(origJsonPath, JSON.stringify({ path: specRel, rev: "orig456", heading: "bad-heading", bodySha256: "0".repeat(64), frozenRelPath: "wrong/path" }));
      chmodSync(origJsonPath, 0o444);
      const badSchemaVer = verifyBatch({ root, specPath: specRel, batchDir });
      assert.equal(badSchemaVer.ok, false);
      assert.equal(badSchemaVer.originalVerified, false);

      // Writable / corrupted MANIFEST.txt fails verify-batch
      const manPath = join(batchDir, "MANIFEST.txt");
      const savedManifest = readFileSync(manPath);
      chmodSync(manPath, 0o644);
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir }).ok, false);
      writeFileSync(manPath, savedManifest.toString("utf8").replace("\n", "\r\n"));
      chmodSync(manPath, 0o444);
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir }).ok, false);
      chmodSync(manPath, 0o644);
      writeFileSync(manPath, savedManifest.toString("utf8") + "\n");
      chmodSync(manPath, 0o444);
      assert.equal(verifyBatch({ root, specPath: specRel, batchDir }).ok, false);

      // CLI exit 2 on partial --original-* flags or invalid --original-heading
      for (const badArgs of [
        ["freeze-batch", "--root", root, "--spec", specRel, "--rev", "abc", "--batch-dir", join(outer, "b-u1"), "--original-spec", specRel],
        ["freeze-batch", "--root", root, "--spec", specRel, "--rev", "abc", "--batch-dir", join(outer, "b-u2"), "--original-file", originalFile, "--original-spec", specRel, "--original-rev", "r1", "--original-heading", "NotH2"],
      ]) {
        const res = runCliRuntime("node", badArgs);
        assert.equal(res.status, 2, `Expected exit 2 for ${badArgs.join(" ")}`);
      }
    } finally {
      cleanupReadOnlyTree(batchDir);
    }
  });
});

test("W2-02: scan-specs distinguishes absent/zero/incomplete, enforces non-following walk, fences, OR queries, and exit 2 flags", () => {
  withTempDir((rawOuter) => {
    const outer = realpathSync(rawOuter);
    const root = join(outer, "repo");
    mkdirSync(root, { recursive: true });

    // (a) Absent directory
    const absent = scanSpecs({ root, dir: "docs/specs" });
    assert.equal(absent.ok, true);
    assert.equal(absent.directoryStatus, "absent");
    assert.equal(absent.complete, true);
    assert.equal(absent.totalScanned, 0);

    // Populate specs tree
    mkdirSync(join(root, "docs/specs/2026/12"), { recursive: true });
    mkdirSync(join(root, "docs/specs/2025/01"), { recursive: true });
    writeFileSync(
      join(root, "docs/specs/2026/12/2026-12-30-courier.md"),
      [
        "# Courier Spec",
        "",
        "## Prior decisions",
        "",
        "See [Dispatch](../../2025/01/2025-01-01-dispatch.md#top).",
        "External [Site](https://example.com/a.md), [Anchor](#prior-decisions), [Root](/etc/passwd.md), [Win](foo\\bar.md), [Out](../../../../README.md).",
        "",
        "```md",
        "# Fenced Title",
        "## Prior decisions",
        "[FencedLink](../../2025/01/fenced.md)",
        "FENCED-CRITERION-ID-99",
        "```",
        "",
        "Long line " + "x".repeat(200),
      ].join("\r\n") + "\r\n",
    );
    writeFileSync(
      join(root, "docs/specs/2025/01/2025-01-01-dispatch.md"),
      "# Dispatch\n\nPlain body.\n",
    );
    writeFileSync(join(root, "docs/specs/2026/12/notes.txt"), "ignored\n");

    // (b) Present dir with zero matches
    const zero = scanSpecs({ root, queries: ["nonexistent-token-xyz"] });
    assert.equal(zero.ok, true);
    assert.equal(zero.directoryStatus, "present");
    assert.equal(zero.matchedCount, 0);
    assert.equal(zero.complete, true);

    // (c) + (d) OR multi-query, fenced criterion ID, path-only matches: [], CRLF, metadata ignoring fences, escapingLinks
    const found = scanSpecs({ root, queries: ["dispatch", "FENCED-CRITERION-ID-99"], maxMatches: 2 });
    assert.equal(found.ok, true);
    assert.equal(found.complete, true);
    assert.equal(found.matchedCount, 2);
    const specs = found.specs as Array<{
      path: string;
      title: string | null;
      hasPriorDecisions: boolean;
      linkedSpecs: string[];
      escapingLinks: string[];
      matchedTerms: string[];
      matches: Array<{ line: number; text: string }>;
    }>;
    const courier = specs.find((s) => s.path.endsWith("courier.md"));
    assert.ok(courier);
    assert.equal(courier.title, "Courier Spec");
    assert.equal(courier.hasPriorDecisions, true);
    assert.deepEqual(courier.linkedSpecs, ["docs/specs/2025/01/2025-01-01-dispatch.md"]);
    assert.deepEqual(courier.escapingLinks, ["/etc/passwd.md", "README.md", "foo\\bar.md"]);
    assert.ok(courier.matchedTerms.includes("dispatch"));
    assert.ok(courier.matchedTerms.includes("FENCED-CRITERION-ID-99"));
    assert.ok(courier.matches.length <= 2);

    const pathOnly = scanSpecs({ root, queries: ["2026-12-30-courier"] });
    assert.equal(pathOnly.matchedCount, 1);
    const pathHit = (pathOnly.specs as typeof specs)[0];
    assert.ok(pathHit);
    assert.deepEqual(pathHit.matches, []);

    const bounded = scanSpecs({ root, queries: ["Long line"], maxMatches: 1 });
    const boundedHit = (bounded.specs as typeof specs)[0]?.matches[0];
    assert.ok(boundedHit && boundedHit.text.length <= 160);

    // (e) Unsafe entries: symlinked year dir, symlinked file, FIFO, hard link, unreadable subdir
    writeFileSync(join(outer, "outside.md"), "# Outside\n");
    symlinkSync(outer, join(root, "docs/specs/2024"));
    symlinkSync(join(outer, "outside.md"), join(root, "docs/specs/2026/12/link.md"));
    const fifoPath = join(root, "docs/specs/2026/12/pipe.fifo");
    spawnSync("mkfifo", [fifoPath]);
    linkSync(join(root, "docs/specs/2025/01/2025-01-01-dispatch.md"), join(root, "docs/specs/2026/12/hard.md"));
    const unreadable = join(root, "docs/specs/2023");
    mkdirSync(unreadable, { mode: 0o000 });
    try {
      const partial = scanSpecs({ root });
      assert.equal(partial.ok, true);
      assert.equal(partial.complete, false);
      const unsafe = partial.unsafeEntries as Array<{ path: string; reason: string }>;
      assert.ok(unsafe.some((u) => u.path === "docs/specs/2024" && u.reason === "symlink"));
      assert.ok(unsafe.some((u) => u.path === "docs/specs/2026/12/link.md" && u.reason === "symlink"));
      assert.ok(unsafe.some((u) => u.path === "docs/specs/2026/12/hard.md" && /hard-link/.test(u.reason)));
      if (process.getuid?.() !== 0) {
        assert.ok(unsafe.some((u) => u.path === "docs/specs/2023" && /unreadable-directory/.test(u.reason)));
      }
      assert.ok((partial.totalScanned as number) >= 1);
    } finally {
      chmodSync(unreadable, 0o755);
    }

    // (f) Top-level symlinked dir exits 1
    const symTopRoot = join(outer, "symtop-repo");
    mkdirSync(join(symTopRoot, "docs"), { recursive: true });
    symlinkSync(outer, join(symTopRoot, "docs/specs"));
    const topRes = scanSpecs({ root: symTopRoot, dir: "docs/specs" });
    assert.equal(topRes.ok, false);

    // (g) CLI exit 2 on invalid --max-matches, empty --query, and empty --dir
    for (const badArgs of [
      ["scan-specs", "--root", root, "--max-matches", "5abc"],
      ["scan-specs", "--root", root, "--max-matches", "0"],
      ["scan-specs", "--root", root, "--max-matches", "51"],
      ["scan-specs", "--root", root, "--query", ""],
      ["scan-specs", "--root", root, "--dir", ""],
    ]) {
      const res = runCliRuntime("node", badArgs);
      assert.equal(res.status, 2, `Expected exit 2 for ${badArgs.join(" ")}`);
    }
  });
});

test("W2-04: compact micro-spec fixture passes hash and verify-spec with Exempted status", () => {
  withTempDir((root) => {
    const specRel = "docs/specs/2026/12/2026-12-30-micro.md";
    mkdirSync(join(root, dirname(specRel)), { recursive: true });
    mkdirSync(join(root, "src"), { recursive: true });
    writeFileSync(join(root, "src/util.js"), "export const x = 1;\n");

    const body = [
      "# Fix empty label fallback",
      "",
      "## Problem and scope",
      "",
      "Return default label when input is empty. Targets src/util.js only. Non-goal: refactor callers.",
      "",
      "## Prior decisions",
      "",
      "Scanned docs/specs/ across all years and months; zero matching prior decisions.",
      "",
      "## Acceptance criteria",
      "",
      "- `MS-01`: Empty input returns default label; whitespace-only input also trims to default.",
      "",
    ].join("\n");

    writeFileSync(join(root, specRel), `${body}## Review status\n\nDraft.\n`);
    const hashed = hashSpec({ root, specPath: specRel, rev: "abc1234", sources: ["src/util.js"] });
    assert.equal(hashed.ok, true);

    const finalSpec = [
      `${body}## Review status`,
      "",
      "Exempted: small local fix; none of the seven mandatory review triggers applies.",
      "",
      `- Body SHA-256: \`${hashed.bodySha256}\``,
      `- Manifest SHA-256: \`${hashed.manifestSha256}\``,
      "",
      "```text",
      String(hashed.manifest).trimEnd(),
      "```",
      "",
    ].join("\n");
    writeFileSync(join(root, specRel), finalSpec);
    const verified = verifySpec({ root, specPath: specRel });
    assert.equal(verified.ok, true, JSON.stringify(verified.errors));
    assert.match(finalSpec, /Exempted: small local fix; none of the seven mandatory review triggers applies\./);
  });
});
