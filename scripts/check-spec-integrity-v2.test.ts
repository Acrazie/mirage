import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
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
  hashSpec,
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
