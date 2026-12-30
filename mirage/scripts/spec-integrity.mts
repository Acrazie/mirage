#!/usr/bin/env node

import { createHash } from "node:crypto";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import type { Stats } from "node:fs";
import { basename, dirname, isAbsolute, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkConfinedDir,
  checkConfinedPath,
  isInsideRoot,
  readConfinedFileBuffer,
  readConfinedFileUtf8,
  readRegularFileBuffer,
  validateRelativePathSyntax,
} from "./_confined.mts";

const SHA256_RE = /^[0-9a-f]{64}$/;
const DEFAULT_REVIEW_HEADINGS = ["## Review status", "## État de la revue"];
const ALLOWED_VERDICTS = new Set(["Ready for approval (0 blockers)", "Exempted"]);
const ALLOWED_ACTIONS = new Set(["implement", "publish", "merge"]);
const ALLOWED_MODES = new Set(["read", "create"]);
const WILDCARD_SCOPES = new Set(["*", "all"]);
const RESERVED_BATCH_NAMES = new Set(["MANIFEST.txt", "ORIGINAL.json", "__original__"]);
const POSITIVE_INT_RE = /^[1-9]\d*$/;
const URI_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export interface FreezeBatchHooks {
  beforeMkdir?: () => void;
}

export interface OriginalBatchInfo {
  path: string;
  rev: string;
  heading: string;
  bodySha256: string;
  frozenRelPath: string;
}

export interface ScanSpecMatch {
  line: number;
  text: string;
}

export interface ScanSpecEntry {
  path: string;
  title: string | null;
  hasPriorDecisions: boolean;
  linkedSpecs: string[];
  escapingLinks: string[];
  matchedTerms: string[];
  matches: ScanSpecMatch[];
}

export interface UnsafeEntry {
  path: string;
  reason: string;
}

type CheckPathResult =
  | { ok: false; command: "check-path"; mode: string; root: string; specPath: string; resolvedPath: string | null; exists: boolean; reason: string }
  | { ok: true; command: "check-path"; mode: string; root: string; specPath: string; resolvedPath: string; exists: boolean };

type BoundaryResult =
  | { ok: false; error: string }
  | { ok: true; heading: string; bodySha256: string; reviewLines: string[] };

interface ParsedReview {
  errors: string[];
  declaredBodySha256: string | null;
  declaredManifestSha256: string | null;
  manifestLines: string[];
}

interface VerifySpecResult {
  ok: boolean;
  command: "verify-spec";
  mode: "full" | "spec-only";
  specPath: string;
  bodySha256: string | null;
  manifestSha256: string | null;
  entriesChecked: number;
  errors: string[];
}

interface FlagDef {
  required?: boolean;
  boolean?: boolean;
  multi?: boolean;
}

class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function sha256Buffer(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function sha256Text(text: string): string {
  return sha256Buffer(Buffer.from(text, "utf8"));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const entries = keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
  return `{${entries.join(",")}}`;
}

export function computePresentationSha256(presentation: unknown): string {
  return sha256Text(canonicalJson(presentation));
}

export function checkPath({
  root,
  specPath,
  mode = "read",
}: {
  root: string;
  specPath: string;
  mode?: string;
}): CheckPathResult {
  if (!ALLOWED_MODES.has(mode)) {
    throw new UsageError(`Invalid --mode value: ${String(mode)} (expected read or create)`);
  }
  const res = checkConfinedPath(root, specPath, mode as "read" | "create");
  if (!res.ok) {
    return {
      ok: false,
      command: "check-path",
      mode,
      root: res.root,
      specPath: res.path,
      resolvedPath: res.resolvedPath,
      exists: false,
      reason: res.reason,
    };
  }
  return {
    ok: true,
    command: "check-path",
    mode,
    root: res.root,
    specPath: res.path,
    resolvedPath: res.resolvedPath,
    exists: res.exists,
  };
}

function parseSpecBoundary(rawBuffer: Buffer, explicitHeading: string | null = null): BoundaryResult {
  if (rawBuffer.includes(0x0d)) {
    return { ok: false, error: "CR line endings forbidden in specification" };
  }

  const allowedHeadings = explicitHeading ? [explicitHeading] : DEFAULT_REVIEW_HEADINGS;
  if (explicitHeading && !explicitHeading.startsWith("## ")) {
    return { ok: false, error: `Review heading must start with "## ": ${explicitHeading}` };
  }

  const text = rawBuffer.toString("utf8");
  const lines = text.split("\n");
  let fenceChar: string | null = null;
  let fenceLen = 0;

  const headingMatches: Array<{ index: number; heading: string }> = [];
  const level2Headings: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    if (fenceChar === null) {
      const openMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);
      const marker = openMatch?.[1];
      const info = openMatch?.[2];
      if (marker !== undefined && info !== undefined) {
        const ch = marker[0];
        if (ch !== undefined && (ch === "~" || !info.includes("`"))) {
          fenceChar = ch;
          fenceLen = marker.length;
          continue;
        }
      }
      if (allowedHeadings.includes(line)) {
        headingMatches.push({ index: i, heading: line });
      }
      if (line.startsWith("## ")) {
        level2Headings.push(i);
      }
    } else {
      const closeRe = new RegExp(`^[ ]{0,3}${fenceChar === "`" ? "`" : "~"}{${fenceLen},}[ \\t]*$`);
      if (closeRe.test(line)) {
        fenceChar = null;
        fenceLen = 0;
      }
    }
  }

  if (fenceChar !== null) {
    return { ok: false, error: "Unclosed fenced code block in specification" };
  }
  if (headingMatches.length === 0) {
    return { ok: false, error: "Missing review status heading in specification" };
  }
  if (headingMatches.length > 1) {
    return { ok: false, error: `Ambiguous review status boundary: found ${headingMatches.length} matching headings` };
  }

  const match = headingMatches[0];
  if (!match) {
    return { ok: false, error: "Missing review status heading in specification" };
  }
  const { index: headingLineIndex, heading } = match;
  const trailingH2 = level2Headings.find((lineIdx) => lineIdx > headingLineIndex);
  if (trailingH2 !== undefined) {
    return { ok: false, error: `Level-2 heading found after review status heading at line ${trailingH2 + 1}` };
  }

  const bodyText = headingLineIndex === 0 ? "" : lines.slice(0, headingLineIndex).join("\n") + "\n";
  const bodySha256 = sha256Text(bodyText);
  const reviewLines = lines.slice(headingLineIndex + 1);

  return {
    ok: true,
    heading,
    bodySha256,
    reviewLines,
  };
}

function parseReviewSection(reviewLines: string[]): ParsedReview {
  const errors: string[] = [];
  const declaredBodies: string[] = [];
  const declaredManifests: string[] = [];
  const textBlocks: string[][] = [];

  let fenceChar: string | null = null;
  let fenceLen = 0;
  let blockInfo = "";
  let blockLines: string[] = [];

  for (let i = 0; i < reviewLines.length; i++) {
    const line = reviewLines[i];
    if (line === undefined) continue;
    if (fenceChar === null) {
      const openMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);
      const marker = openMatch?.[1];
      const rawInfo = openMatch?.[2];
      if (marker !== undefined && rawInfo !== undefined) {
        const info = rawInfo.trim();
        const ch = marker[0];
        if (ch !== undefined && (ch === "~" || !info.includes("`"))) {
          fenceChar = ch;
          fenceLen = marker.length;
          blockInfo = info;
          blockLines = [];
          continue;
        }
      }
      const bodyMatch = line.match(/^- (?:Body SHA-256|SHA-256 du corps):?\s+`([0-9a-f]{64})`\s*$/);
      if (bodyMatch?.[1] !== undefined) {
        declaredBodies.push(bodyMatch[1]);
      }
      const manifestMatch = line.match(/^- (?:Manifest SHA-256|SHA-256 du manifeste):?\s+`([0-9a-f]{64})`\s*$/);
      if (manifestMatch?.[1] !== undefined) {
        declaredManifests.push(manifestMatch[1]);
      }
    } else {
      const closeRe = new RegExp(`^[ ]{0,3}${fenceChar === "`" ? "`" : "~"}{${fenceLen},}[ \\t]*$`);
      if (closeRe.test(line)) {
        if (blockInfo === "text") {
          textBlocks.push(blockLines);
        }
        fenceChar = null;
        fenceLen = 0;
        blockInfo = "";
        blockLines = [];
      } else {
        blockLines.push(line);
      }
    }
  }

  if (declaredBodies.length !== 1) {
    errors.push(`Expected exactly 1 declared Body SHA-256 in review status section, found ${declaredBodies.length}`);
  }
  if (declaredManifests.length !== 1) {
    errors.push(`Expected exactly 1 declared Manifest SHA-256 in review status section, found ${declaredManifests.length}`);
  }
  if (textBlocks.length !== 1) {
    errors.push(`Expected exactly 1 fenced text manifest block in review status section, found ${textBlocks.length}`);
  }

  const manifestLines = textBlocks.length === 1 ? (textBlocks[0] ?? []) : [];
  if (textBlocks.length === 1 && manifestLines.length === 0) {
    errors.push("Manifest block is empty");
  }

  return {
    errors,
    declaredBodySha256: declaredBodies.length === 1 ? (declaredBodies[0] ?? null) : null,
    declaredManifestSha256: declaredManifests.length === 1 ? (declaredManifests[0] ?? null) : null,
    manifestLines,
  };
}

export function hashSpec({
  root,
  specPath,
  rev,
  sources = [],
  absents = [],
  heading = null,
}: {
  root: string;
  specPath: string;
  rev: string;
  sources?: string[];
  absents?: string[];
  heading?: string | null;
}): Record<string, unknown> & { ok: boolean } {
  if (!isNonEmptyString(rev) || /\s/.test(rev)) {
    return {
      ok: false,
      command: "hash",
      specPath: specPath ?? "",
      reason: "Revision (--rev) must be a non-empty token without whitespace",
    };
  }

  const specRead = readConfinedFileBuffer(root, specPath);
  if (!specRead.ok) {
    return {
      ok: false,
      command: "hash",
      specPath,
      reason: specRead.reason,
    };
  }
  const rawSpec = specRead.buffer;
  const specRoot = specRead.canonicalRoot;

  const boundary = parseSpecBoundary(rawSpec, heading);
  if (!boundary.ok) {
    return {
      ok: false,
      command: "hash",
      specPath,
      reason: boundary.error,
    };
  }

  const lines = [`${specPath} body ${boundary.bodySha256}`];
  const seen = new Set([specPath]);

  for (const src of sources) {
    if (seen.has(src)) {
      return {
        ok: false,
        command: "hash",
        specPath,
        reason: `Duplicate manifest path: ${src}`,
      };
    }
    seen.add(src);
    const srcRead = readConfinedFileBuffer(specRoot, src);
    if (!srcRead.ok) {
      return {
        ok: false,
        command: "hash",
        specPath,
        reason: `Source check failed for ${src}: ${srcRead.reason}`,
      };
    }
    lines.push(`${src} ${rev} ${sha256Buffer(srcRead.buffer)}`);
  }

  for (const abs of absents) {
    if (seen.has(abs)) {
      return {
        ok: false,
        command: "hash",
        specPath,
        reason: `Duplicate manifest path: ${abs}`,
      };
    }
    seen.add(abs);
    const absCheck = checkPath({ root: specRoot, specPath: abs, mode: "create" });
    if (!absCheck.ok) {
      return {
        ok: false,
        command: "hash",
        specPath,
        reason: `Absence check failed for ${abs}: ${absCheck.reason}`,
      };
    }
    if (absCheck.exists) {
      return {
        ok: false,
        command: "hash",
        specPath,
        reason: `Expected absent path exists: ${abs}`,
      };
    }
    lines.push(`${abs} ${rev} absent`);
  }

  const manifest = lines.join("\n") + "\n";
  const manifestSha256 = sha256Text(manifest);

  return {
    ok: true,
    command: "hash",
    specPath,
    heading: boundary.heading,
    bodySha256: boundary.bodySha256,
    manifestSha256,
    entryCount: lines.length,
    manifest,
  };
}

export function verifySpec({
  root,
  specPath,
  specOnly = false,
  expectedBody = null,
  expectedManifest = null,
  expectedPath = null,
  heading = null,
}: {
  root: string;
  specPath: string;
  specOnly?: boolean;
  expectedBody?: string | null;
  expectedManifest?: string | null;
  expectedPath?: string | null;
  heading?: string | null;
}): VerifySpecResult {
  const mode = specOnly ? "spec-only" : "full";
  const errors: string[] = [];

  const specRead = readConfinedFileBuffer(root, specPath);
  if (!specRead.ok) {
    errors.push(specRead.reason);
    return {
      ok: false,
      command: "verify-spec",
      mode,
      specPath,
      bodySha256: null,
      manifestSha256: null,
      entriesChecked: 0,
      errors,
    };
  }

  if (expectedPath !== null && expectedPath !== specPath) {
    errors.push(`Path substitution detected: expected ${expectedPath}, got ${specPath}`);
  }

  const rawSpec = specRead.buffer;
  const specRoot = specRead.canonicalRoot;

  const boundary = parseSpecBoundary(rawSpec, heading);
  if (!boundary.ok) {
    errors.push(boundary.error);
    return {
      ok: false,
      command: "verify-spec",
      mode,
      specPath,
      bodySha256: null,
      manifestSha256: null,
      entriesChecked: 0,
      errors,
    };
  }

  const { bodySha256, reviewLines } = boundary;
  const review = parseReviewSection(reviewLines);
  errors.push(...review.errors);

  if (review.declaredBodySha256 && review.declaredBodySha256 !== bodySha256) {
    errors.push(`Body SHA-256 mismatch: declared ${review.declaredBodySha256}, computed ${bodySha256}`);
  }
  if (expectedBody !== null && expectedBody !== bodySha256) {
    errors.push(`Expected Body SHA-256 mismatch: expected ${expectedBody}, computed ${bodySha256}`);
  }

  let manifestSha256: string | null = null;
  let entriesChecked = 0;

  if (review.manifestLines.length > 0) {
    const manifestText = review.manifestLines.join("\n") + "\n";
    manifestSha256 = sha256Text(manifestText);

    if (
      (review.declaredManifestSha256 && manifestText.includes(review.declaredManifestSha256)) ||
      manifestText.includes(manifestSha256)
    ) {
      errors.push("Self-referential manifest hash forbidden inside manifest block");
    }

    if (review.declaredManifestSha256 && review.declaredManifestSha256 !== manifestSha256) {
      errors.push(`Manifest SHA-256 mismatch: declared ${review.declaredManifestSha256}, computed ${manifestSha256}`);
    }
    if (expectedManifest !== null && expectedManifest !== manifestSha256) {
      errors.push(`Expected Manifest SHA-256 mismatch: expected ${expectedManifest}, computed ${manifestSha256}`);
    }

    const firstLine = review.manifestLines[0] ?? "";
    const firstParts = firstLine.split(" ");
    if (firstParts.length !== 3 || firstParts[1] !== "body") {
      errors.push(`Malformed manifest line 1: ${firstLine}`);
    } else {
      if (firstParts[0] !== specPath) {
        errors.push(`Spec path substitution in manifest line 1: manifest has ${firstParts[0]}, actual is ${specPath}`);
      }
      if (firstParts[2] !== bodySha256) {
        errors.push(`Body SHA-256 mismatch in manifest line 1: manifest has ${firstParts[2]}, computed ${bodySha256}`);
      }
    }
    entriesChecked += 1;

    const seenPaths = new Set([specPath]);
    for (let i = 1; i < review.manifestLines.length; i++) {
      const line = review.manifestLines[i] ?? "";
      const parts = line.split(" ");
      const entryPath = parts[0];
      const role = parts[1];
      const hashOrAbsent = parts[2];
      if (parts.length !== 3 || !entryPath || !role || !hashOrAbsent) {
        errors.push(`Malformed manifest entry at line ${i + 1}: ${line}`);
        continue;
      }
      const syntaxErr = validateRelativePathSyntax(entryPath);
      if (syntaxErr) {
        errors.push(`Invalid manifest path at line ${i + 1}: ${syntaxErr}`);
        continue;
      }
      if (seenPaths.has(entryPath)) {
        errors.push(`Duplicate manifest path at line ${i + 1}: ${entryPath}`);
        continue;
      }
      seenPaths.add(entryPath);

      if (hashOrAbsent !== "absent" && !SHA256_RE.test(hashOrAbsent)) {
        errors.push(`Invalid manifest digest at line ${i + 1} for ${entryPath}: ${hashOrAbsent}`);
        continue;
      }

      entriesChecked += 1;
      if (specOnly) {
        continue;
      }

      if (hashOrAbsent === "absent") {
        const absCheck = checkPath({ root: specRoot, specPath: entryPath, mode: "create" });
        if (!absCheck.ok) {
          errors.push(`Expected absent path violated (${entryPath}): ${absCheck.reason}`);
        } else if (absCheck.exists) {
          errors.push(`Expected absent path exists: ${entryPath}`);
        }
      } else {
        const srcRead = readConfinedFileBuffer(specRoot, entryPath);
        if (!srcRead.ok) {
          errors.push(`Contractual source check failed (${entryPath}): ${srcRead.reason}`);
        } else {
          const actualSha = sha256Buffer(srcRead.buffer);
          if (actualSha !== hashOrAbsent) {
            errors.push(`Contractual source SHA-256 mismatch for ${entryPath}: expected ${hashOrAbsent}, computed ${actualSha}`);
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    command: "verify-spec",
    mode,
    specPath,
    bodySha256,
    manifestSha256,
    entriesChecked,
    errors,
  };
}

function readConfinedJson(
  root: string,
  relPath: string,
  label: string,
): { ok: false; error: string } | { ok: true; value: Record<string, unknown> } {
  const readRes = readConfinedFileUtf8(root, relPath);
  if (!readRes.ok) {
    return { ok: false, error: `${label} confinement failed: ${readRes.reason}` };
  }
  const raw = readRes.text;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: `Malformed JSON in ${label}: ${errMessage(err)}` };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, error: `${label} must be a JSON object` };
  }
  return { ok: true, value: parsed };
}

function validateScopeArray(scopes: unknown, label: string): string | null {
  if (!Array.isArray(scopes) || scopes.length === 0) {
    return `${label} must be a non-empty array of unit identifiers`;
  }
  for (const item of scopes) {
    if (!isNonEmptyString(item)) {
      return `${label} contains an empty or non-string scope entry`;
    }
    if (WILDCARD_SCOPES.has(item.trim().toLowerCase())) {
      return `${label} forbids wildcard or ambiguous scope "${item}"`;
    }
  }
  return null;
}

export function verifyConsent({
  root,
  specPath,
  evidenceRoot = null,
  presentationPath,
  responsePath,
  action,
  scope = null,
  expectedPresentationSha = null,
  heading = null,
}: {
  root: string;
  specPath: string;
  evidenceRoot?: string | null;
  presentationPath: string;
  responsePath: string;
  action: string;
  scope?: string | null;
  expectedPresentationSha?: string | null;
  heading?: string | null;
}): Record<string, unknown> & { ok: boolean } {
  if (!ALLOWED_ACTIONS.has(action)) {
    throw new UsageError(`Invalid --action value: ${String(action)} (expected implement, publish, or merge)`);
  }

  const errors: string[] = [];
  const effectiveEvidenceRoot = evidenceRoot ?? root;

  const presRead = readConfinedJson(effectiveEvidenceRoot, presentationPath, "presentation");
  if (!presRead.ok) {
    errors.push(presRead.error);
  }
  const respRead = readConfinedJson(effectiveEvidenceRoot, responsePath, "response");
  if (!respRead.ok) {
    errors.push(respRead.error);
  }

  const specResult = verifySpec({
    root,
    specPath,
    specOnly: action !== "implement",
    heading,
  });
  if (!specResult.ok) {
    errors.push(...specResult.errors.map((e) => `verify-spec: ${e}`));
  }

  if (!presRead.ok || !respRead.ok) {
    return {
      ok: false,
      command: "verify-consent",
      action,
      specPath,
      bodySha256: specResult.bodySha256,
      manifestSha256: specResult.manifestSha256,
      presentationId: presRead.ok && isNonEmptyString(presRead.value.presentationId) ? presRead.value.presentationId : null,
      presentationSha256: presRead.ok ? computePresentationSha256(presRead.value) : null,
      grantedScope: respRead.ok && Array.isArray(respRead.value.grantedScope) ? respRead.value.grantedScope : [],
      errors,
    };
  }

  const pres = presRead.value;
  const resp = respRead.value;

  if (!isNonEmptyString(pres.presentationId)) {
    errors.push("presentation.presentationId must be a non-empty string");
  }
  if (!isNonEmptyString(pres.specPath)) {
    errors.push("presentation.specPath must be a non-empty string");
  }
  if (typeof pres.bodySha256 !== "string" || !SHA256_RE.test(pres.bodySha256)) {
    errors.push("presentation.bodySha256 must be a 64-hex SHA-256 digest");
  }
  if (typeof pres.manifestSha256 !== "string" || !SHA256_RE.test(pres.manifestSha256)) {
    errors.push("presentation.manifestSha256 must be a 64-hex SHA-256 digest");
  }
  if (
    !Array.isArray(pres.decisions) ||
    pres.decisions.some((d) => !isNonEmptyString(d) && !isPlainObject(d))
  ) {
    errors.push("presentation.decisions must be an array of non-empty strings or objects");
  }
  if (typeof pres.reviewVerdict !== "string" || !ALLOWED_VERDICTS.has(pres.reviewVerdict)) {
    errors.push(`presentation.reviewVerdict "${String(pres.reviewVerdict)}" is not in the strict allowlist`);
  }
  const hasCoverage =
    isNonEmptyString(pres.reviewCoverage) ||
    (isPlainObject(pres.reviewCoverage) && Object.keys(pres.reviewCoverage).length > 0);
  if (!hasCoverage) {
    errors.push("presentation.reviewCoverage must be a non-empty string or object");
  }
  if (!Array.isArray(pres.exemptions)) {
    errors.push("presentation.exemptions must be an array");
  } else if (pres.reviewVerdict === "Exempted" && pres.exemptions.length === 0) {
    errors.push('presentation.exemptions must be non-empty when reviewVerdict is "Exempted"');
  }
  if (!Array.isArray(pres.reservations)) {
    errors.push("presentation.reservations must be an array");
  }
  if (!Array.isArray(pres.acceptedRisks)) {
    errors.push("presentation.acceptedRisks must be an array");
  }
  const proposedScopeErr = validateScopeArray(pres.proposedScope, "presentation.proposedScope");
  if (proposedScopeErr) {
    errors.push(proposedScopeErr);
  }

  const presentationSha256 = computePresentationSha256(pres);
  if (expectedPresentationSha !== null && expectedPresentationSha !== presentationSha256) {
    errors.push(`Expected presentationSha256 mismatch: expected ${expectedPresentationSha}, computed ${presentationSha256}`);
  }

  if (specResult.specPath && pres.specPath !== specResult.specPath) {
    errors.push(`presentation.specPath (${String(pres.specPath)}) does not match verified spec (${specResult.specPath})`);
  }
  if (specResult.bodySha256 && pres.bodySha256 !== specResult.bodySha256) {
    errors.push(`presentation.bodySha256 (${String(pres.bodySha256)}) does not match verified spec (${specResult.bodySha256})`);
  }
  if (specResult.manifestSha256 && pres.manifestSha256 !== specResult.manifestSha256) {
    errors.push(`presentation.manifestSha256 (${String(pres.manifestSha256)}) does not match verified spec (${specResult.manifestSha256})`);
  }

  if (resp.presentationId !== pres.presentationId) {
    errors.push("response.presentationId does not match presentation.presentationId");
  }
  if (resp.presentationSha256 !== presentationSha256) {
    errors.push(`response.presentationSha256 (${String(resp.presentationSha256)}) does not match computed presentationSha256 (${presentationSha256})`);
  }
  if (resp.specPath !== specResult.specPath) {
    errors.push(`response.specPath (${String(resp.specPath)}) does not match verified spec (${specResult.specPath})`);
  }
  if (specResult.bodySha256 && resp.bodySha256 !== specResult.bodySha256) {
    errors.push(`response.bodySha256 (${String(resp.bodySha256)}) does not match verified spec (${specResult.bodySha256})`);
  }
  if (specResult.manifestSha256 && resp.manifestSha256 !== specResult.manifestSha256) {
    errors.push(`response.manifestSha256 (${String(resp.manifestSha256)}) does not match verified spec (${specResult.manifestSha256})`);
  }

  if (resp.specApproved !== true) {
    errors.push("Missing explicit specification approval (response.specApproved must be true)");
  }
  if (action === "implement" && resp.implementationAuthorized !== true) {
    errors.push("Missing explicit implementation authorization (response.implementationAuthorized must be true)");
  }
  if (action === "publish" && resp.publishAuthorized !== true) {
    errors.push("Missing explicit publication authorization (response.publishAuthorized must be true)");
  }
  if (action === "merge" && resp.mergeAuthorized !== true) {
    errors.push("Missing explicit merge authorization (response.mergeAuthorized must be true)");
  }

  const grantedScopeErr = validateScopeArray(resp.grantedScope, "response.grantedScope");
  if (grantedScopeErr) {
    errors.push(grantedScopeErr);
  } else if (Array.isArray(pres.proposedScope) && Array.isArray(resp.grantedScope)) {
    const proposedSet = new Set(pres.proposedScope);
    for (const unit of resp.grantedScope) {
      if (!proposedSet.has(unit)) {
        errors.push(`response.grantedScope contains unit "${String(unit)}" outside presentation.proposedScope`);
      }
    }
    if (scope !== null && !resp.grantedScope.includes(scope)) {
      errors.push(`Requested scope "${scope}" is not explicitly granted in response.grantedScope`);
    }
  }

  return {
    ok: errors.length === 0,
    command: "verify-consent",
    action,
    specPath,
    bodySha256: specResult.bodySha256,
    manifestSha256: specResult.manifestSha256,
    presentationId: isNonEmptyString(pres.presentationId) ? pres.presentationId : null,
    presentationSha256,
    grantedScope: Array.isArray(resp.grantedScope) ? resp.grantedScope : [],
    errors,
  };
}

interface ParsedFlags {
  singles: Map<string, string | null>;
  booleans: Map<string, boolean>;
  multis: Map<string, string[]>;
}

function errCode(err: unknown): string | undefined {
  return err !== null && typeof err === "object" && "code" in err && typeof err.code === "string"
    ? err.code
    : undefined;
}

function isReservedBatchPath(relPath: string): boolean {
  return RESERVED_BATCH_NAMES.has(relPath) || relPath.startsWith("__original__/");
}

function validateAbsoluteFilePath(value: string | null, flagName: string): string {
  if (typeof value !== "string" || value.length === 0 || value.includes("\0") || !isAbsolute(value)) {
    throw new UsageError(`${flagName} must be a non-empty absolute path without NUL bytes`);
  }
  return value;
}

function validateCanonicalRoot(root: string): { ok: false; reason: string } | { ok: true; canonicalRoot: string } {
  if (typeof root !== "string" || root.trim().length === 0) {
    return { ok: false, reason: "Root path must be a non-empty directory path" };
  }
  const normalizedRoot = resolve(root);
  let st: Stats;
  try {
    st = lstatSync(normalizedRoot);
  } catch (err) {
    return { ok: false, reason: `Root directory does not exist or is unreadable: ${root} (${errMessage(err)})` };
  }
  if (st.isSymbolicLink()) {
    return { ok: false, reason: `Root directory must not be a symlink: ${root}` };
  }
  if (!st.isDirectory()) {
    return { ok: false, reason: `Root path is not a directory: ${root}` };
  }
  try {
    return { ok: true, canonicalRoot: realpathSync(normalizedRoot) };
  } catch (err) {
    return { ok: false, reason: `Unable to canonicalize root directory: ${root} (${errMessage(err)})` };
  }
}

function chmodTreeWritableAndRemove(dirPath: string): void {
  const chmodRecursive = (current: string): void => {
    try {
      const st = lstatSync(current);
      if (st.isSymbolicLink()) return;
      if (st.isDirectory()) {
        chmodSync(current, 0o755);
        for (const entry of readdirSync(current)) {
          chmodRecursive(join(current, entry));
        }
      } else {
        chmodSync(current, 0o644);
      }
    } catch {
      void 0;
    }
  };
  chmodRecursive(dirPath);
  try {
    rmSync(dirPath, { recursive: true, force: true });
  } catch {
    void 0;
  }
}

function writeReadOnlyVerified(dst: string, bytes: Buffer): void {
  mkdirSync(dirname(dst), { recursive: true });
  writeFileSync(dst, bytes, { flag: "wx", mode: 0o444 });
  chmodSync(dst, 0o444);
  const st = lstatSync(dst);
  if ((st.mode & 0o222) !== 0) {
    throw new Error(`Frozen file remained writable after chmod 0o444: ${dst}`);
  }
  const readBack = readFileSync(dst);
  if (sha256Buffer(readBack) !== sha256Buffer(bytes)) {
    throw new Error(`Frozen file verification failed on read-back: ${dst}`);
  }
}

export function freezeBatch({
  root,
  specPath,
  rev,
  batchDir,
  sources = [],
  absents = [],
  heading = null,
  originalFile = null,
  originalSpec = null,
  originalRev = null,
  originalHeading = null,
  hooks,
}: {
  root: string;
  specPath: string;
  rev: string;
  batchDir: string;
  sources?: string[];
  absents?: string[];
  heading?: string | null;
  originalFile?: string | null;
  originalSpec?: string | null;
  originalRev?: string | null;
  originalHeading?: string | null;
  hooks?: FreezeBatchHooks;
}): Record<string, unknown> & { ok: boolean } {
  validateAbsoluteFilePath(batchDir, "--batch-dir");

  const anyOriginalFlag =
    originalFile !== null || originalSpec !== null || originalRev !== null || originalHeading !== null;
  if (anyOriginalFlag) {
    if (originalFile === null || originalSpec === null || originalRev === null) {
      throw new UsageError(
        "--original-file, --original-spec, and --original-rev must be provided together",
      );
    }
    validateAbsoluteFilePath(originalFile, "--original-file");
    if (!isNonEmptyString(originalRev) || /\s/.test(originalRev)) {
      throw new UsageError("--original-rev must be a non-empty token without whitespace");
    }
    if (originalHeading !== null && !originalHeading.startsWith("## ")) {
      throw new UsageError(`--original-heading must start with "## ": ${originalHeading}`);
    }
  }

  const fail = (reason: string, resolvedBatchDir: string = batchDir): Record<string, unknown> & { ok: boolean } => ({
    ok: false,
    command: "freeze-batch",
    specPath,
    batchDir: resolvedBatchDir,
    reason,
  });

  if (!isNonEmptyString(rev) || /\s/.test(rev)) {
    return fail("Revision (--rev) must be a non-empty token without whitespace");
  }

  const rootRes = validateCanonicalRoot(root);
  if (!rootRes.ok) {
    return fail(rootRes.reason);
  }
  const { canonicalRoot } = rootRes;

  const normalizedBatchDir = resolve(batchDir);
  let batchExists = true;
  try {
    lstatSync(normalizedBatchDir);
  } catch (err) {
    if (errCode(err) === "ENOENT") {
      batchExists = false;
    } else {
      return fail(`Unable to inspect --batch-dir: ${batchDir} (${errMessage(err)})`);
    }
  }
  if (batchExists) {
    return fail(`Batch directory already exists (refusing to overwrite): ${normalizedBatchDir}`, normalizedBatchDir);
  }

  const parentDir = dirname(normalizedBatchDir);
  let canonicalParent: string;
  try {
    if (!statSync(parentDir).isDirectory()) {
      return fail(`Parent of --batch-dir is not a directory: ${parentDir}`);
    }
    canonicalParent = realpathSync(parentDir);
  } catch (err) {
    return fail(`Parent of --batch-dir does not exist or is unreadable: ${parentDir} (${errMessage(err)})`);
  }

  const resolvedBatchDir = join(canonicalParent, basename(normalizedBatchDir));
  if (
    resolvedBatchDir === canonicalRoot ||
    isInsideRoot(canonicalRoot, resolvedBatchDir) ||
    isInsideRoot(resolvedBatchDir, canonicalRoot)
  ) {
    return fail(`Batch directory must be strictly outside repository root and not an ancestor: ${resolvedBatchDir}`, resolvedBatchDir);
  }

  const checkCandidatePath = (rel: string, label: string): string | null => {
    const syntaxErr = validateRelativePathSyntax(rel);
    if (syntaxErr) return `${label}: ${syntaxErr}`;
    if (isReservedBatchPath(rel)) return `${label} uses reserved batch-metadata path: ${rel}`;
    return null;
  };

  const specPathErr = checkCandidatePath(specPath, "--spec");
  if (specPathErr) return fail(specPathErr, resolvedBatchDir);

  const seen = new Set<string>([specPath]);
  for (const src of sources) {
    const err = checkCandidatePath(src, "--source");
    if (err) return fail(err, resolvedBatchDir);
    if (seen.has(src)) return fail(`Duplicate manifest path: ${src}`, resolvedBatchDir);
    seen.add(src);
  }
  for (const abs of absents) {
    const err = checkCandidatePath(abs, "--absent");
    if (err) return fail(err, resolvedBatchDir);
    if (seen.has(abs)) return fail(`Duplicate manifest path: ${abs}`, resolvedBatchDir);
    seen.add(abs);
  }
  if (originalSpec !== null) {
    const err = checkCandidatePath(originalSpec, "--original-spec");
    if (err) return fail(err, resolvedBatchDir);
  }

  const specRead = readConfinedFileBuffer(canonicalRoot, specPath);
  if (!specRead.ok) {
    return fail(`Spec read failed for ${specPath}: ${specRead.reason}`, resolvedBatchDir);
  }
  const boundary = parseSpecBoundary(specRead.buffer, heading);
  if (!boundary.ok) {
    return fail(boundary.error, resolvedBatchDir);
  }

  const lines = [`${specPath} body ${boundary.bodySha256}`];
  const filesToWrite: Array<{ rel: string; buffer: Buffer }> = [{ rel: specPath, buffer: specRead.buffer }];

  for (const src of sources) {
    const srcRead = readConfinedFileBuffer(canonicalRoot, src);
    if (!srcRead.ok) {
      return fail(`Source check failed for ${src}: ${srcRead.reason}`, resolvedBatchDir);
    }
    lines.push(`${src} ${rev} ${sha256Buffer(srcRead.buffer)}`);
    filesToWrite.push({ rel: src, buffer: srcRead.buffer });
  }

  for (const abs of absents) {
    const absCheck = checkConfinedPath(canonicalRoot, abs, "create");
    if (!absCheck.ok) {
      return fail(`Absence check failed for ${abs}: ${absCheck.reason}`, resolvedBatchDir);
    }
    if (absCheck.exists) {
      return fail(`Expected absent path exists: ${abs}`, resolvedBatchDir);
    }
    lines.push(`${abs} ${rev} absent`);
  }

  const manifest = lines.join("\n") + "\n";
  const manifestSha256 = sha256Text(manifest);
  const manifestBuffer = Buffer.from(manifest, "utf8");

  let originalInfo: OriginalBatchInfo | null = null;
  let originalBuffer: Buffer | null = null;
  if (anyOriginalFlag && originalFile !== null && originalSpec !== null && originalRev !== null) {
    const resolvedOrigFile = resolve(originalFile);
    const origRead = readRegularFileBuffer(resolvedOrigFile);
    if (!origRead.ok) {
      return fail(`Original file check failed: ${origRead.reason}`, resolvedBatchDir);
    }
    try {
      const realOrig = realpathSync(resolvedOrigFile);
      if (isInsideRoot(resolvedBatchDir, realOrig)) {
        return fail(`Original file must not be inside batch directory: ${realOrig}`, resolvedBatchDir);
      }
    } catch (err) {
      return fail(`Unable to canonicalize --original-file: ${errMessage(err)}`, resolvedBatchDir);
    }
    const origBoundary = parseSpecBoundary(origRead.buffer, originalHeading);
    if (!origBoundary.ok) {
      return fail(`Original spec boundary error: ${origBoundary.error}`, resolvedBatchDir);
    }
    const frozenRelPath = `__original__/${originalSpec}`;
    originalInfo = {
      path: originalSpec,
      rev: originalRev,
      heading: origBoundary.heading,
      bodySha256: origBoundary.bodySha256,
      frozenRelPath,
    };
    originalBuffer = origRead.buffer;
  }

  let createdBatchDir = false;
  try {
    hooks?.beforeMkdir?.();
    mkdirSync(resolvedBatchDir);
    createdBatchDir = true;

    for (const item of filesToWrite) {
      writeReadOnlyVerified(join(resolvedBatchDir, ...item.rel.split("/")), item.buffer);
    }
    writeReadOnlyVerified(join(resolvedBatchDir, "MANIFEST.txt"), manifestBuffer);

    if (originalInfo !== null && originalBuffer !== null) {
      writeReadOnlyVerified(join(resolvedBatchDir, ...originalInfo.frozenRelPath.split("/")), originalBuffer);
      const originalMetaBuf = Buffer.from(JSON.stringify(originalInfo, null, 2) + "\n", "utf8");
      writeReadOnlyVerified(join(resolvedBatchDir, "ORIGINAL.json"), originalMetaBuf);
    }
  } catch (err) {
    if (createdBatchDir) {
      chmodTreeWritableAndRemove(resolvedBatchDir);
    }
    return fail(`Failed to freeze batch: ${errMessage(err)}`, resolvedBatchDir);
  }

  return {
    ok: true,
    command: "freeze-batch",
    batchDir: resolvedBatchDir,
    specPath,
    heading: boundary.heading,
    bodySha256: boundary.bodySha256,
    manifestSha256,
    entryCount: lines.length,
    manifest,
    frozenFiles: [specPath, ...sources],
    absentPaths: [...absents],
    original: originalInfo,
  };
}

export function verifyBatch({
  root,
  specPath,
  batchDir,
  heading = null,
}: {
  root: string;
  specPath: string;
  batchDir: string;
  heading?: string | null;
}): Record<string, unknown> & { ok: boolean } {
  validateAbsoluteFilePath(batchDir, "--batch-dir");

  const errors: string[] = [];
  let bodySha256: string | null = null;
  let manifestSha256: string | null = null;
  let entriesChecked = 0;
  let originalVerified: boolean | null = null;

  const rootRes = validateCanonicalRoot(root);
  if (!rootRes.ok) {
    errors.push(rootRes.reason);
    return {
      ok: false,
      command: "verify-batch",
      batchDir,
      specPath,
      bodySha256,
      manifestSha256,
      entriesChecked,
      originalVerified,
      errors,
    };
  }
  const { canonicalRoot } = rootRes;

  const normalizedBatchDir = resolve(batchDir);
  let batchStat: Stats;
  try {
    batchStat = lstatSync(normalizedBatchDir);
  } catch (err) {
    errors.push(`Batch directory does not exist or is unreadable: ${normalizedBatchDir} (${errMessage(err)})`);
    return {
      ok: false,
      command: "verify-batch",
      batchDir: normalizedBatchDir,
      specPath,
      bodySha256,
      manifestSha256,
      entriesChecked,
      originalVerified,
      errors,
    };
  }
  if (batchStat.isSymbolicLink()) {
    errors.push(`Batch directory must not be a symlink: ${normalizedBatchDir}`);
    return {
      ok: false,
      command: "verify-batch",
      batchDir: normalizedBatchDir,
      specPath,
      bodySha256,
      manifestSha256,
      entriesChecked,
      originalVerified,
      errors,
    };
  }
  if (!batchStat.isDirectory()) {
    errors.push(`Batch path is not a directory: ${normalizedBatchDir}`);
    return {
      ok: false,
      command: "verify-batch",
      batchDir: normalizedBatchDir,
      specPath,
      bodySha256,
      manifestSha256,
      entriesChecked,
      originalVerified,
      errors,
    };
  }

  let resolvedBatchDir: string;
  try {
    resolvedBatchDir = realpathSync(normalizedBatchDir);
  } catch (err) {
    errors.push(`Unable to canonicalize batch directory: ${normalizedBatchDir} (${errMessage(err)})`);
    return {
      ok: false,
      command: "verify-batch",
      batchDir: normalizedBatchDir,
      specPath,
      bodySha256,
      manifestSha256,
      entriesChecked,
      originalVerified,
      errors,
    };
  }

  if (
    resolvedBatchDir === canonicalRoot ||
    isInsideRoot(canonicalRoot, resolvedBatchDir) ||
    isInsideRoot(resolvedBatchDir, canonicalRoot)
  ) {
    errors.push(`Batch directory must be strictly outside repository root and not an ancestor: ${resolvedBatchDir}`);
    return {
      ok: false,
      command: "verify-batch",
      batchDir: resolvedBatchDir,
      specPath,
      bodySha256,
      manifestSha256,
      entriesChecked,
      originalVerified,
      errors,
    };
  }

  const specSyntaxErr = validateRelativePathSyntax(specPath);
  if (specSyntaxErr) {
    errors.push(`Invalid --spec path: ${specSyntaxErr}`);
  } else if (isReservedBatchPath(specPath)) {
    errors.push(`--spec uses reserved batch-metadata path: ${specPath}`);
  }

  const manifestRead = readConfinedFileBuffer(resolvedBatchDir, "MANIFEST.txt");
  if (!manifestRead.ok) {
    errors.push(`MANIFEST.txt confinement/read failed: ${manifestRead.reason}`);
  } else {
    if ((manifestRead.stat.mode & 0o222) !== 0) {
      errors.push("MANIFEST.txt is writable (expected read-only 0o444)");
    }
    const rawManifest = manifestRead.buffer;
    manifestSha256 = sha256Buffer(rawManifest);

    if (rawManifest.includes(0x0d)) {
      errors.push("CR line endings forbidden in MANIFEST.txt");
    } else if (rawManifest.length === 0 || rawManifest[rawManifest.length - 1] !== 0x0a) {
      errors.push("MANIFEST.txt must be non-empty and end with a trailing LF");
    } else {
      const manifestLines = rawManifest.subarray(0, rawManifest.length - 1).toString("utf8").split("\n");
      const hasBlank = manifestLines.some((l) => l.length === 0);
      if (hasBlank) {
        errors.push("Blank line forbidden in MANIFEST.txt");
      }

      const firstLine = manifestLines[0] ?? "";
      const firstParts = firstLine.split(" ");
      if (firstParts.length !== 3 || firstParts[1] !== "body") {
        errors.push(`Malformed manifest line 1: ${firstLine}`);
      } else {
        const manifestSpec = firstParts[0] ?? "";
        const declaredBodySha = firstParts[2] ?? "";
        if (manifestSpec !== specPath) {
          errors.push(`Spec path substitution in MANIFEST.txt line 1: expected ${specPath}, got ${manifestSpec}`);
        }
        if (isReservedBatchPath(manifestSpec)) {
          errors.push(`Manifest line 1 uses reserved batch-metadata path: ${manifestSpec}`);
        }
        if (!SHA256_RE.test(declaredBodySha)) {
          errors.push(`Invalid body SHA-256 in MANIFEST.txt line 1: ${declaredBodySha}`);
        } else {
          bodySha256 = declaredBodySha;
          if (!specSyntaxErr && !isReservedBatchPath(specPath)) {
            const frozenSpecRead = readConfinedFileBuffer(resolvedBatchDir, specPath);
            if (!frozenSpecRead.ok) {
              errors.push(`Frozen spec read failed (${specPath}): ${frozenSpecRead.reason}`);
            } else {
              if ((frozenSpecRead.stat.mode & 0o222) !== 0) {
                errors.push(`Frozen spec is writable (${specPath})`);
              }
              const frozenBoundary = parseSpecBoundary(frozenSpecRead.buffer, heading);
              if (!frozenBoundary.ok) {
                errors.push(`Frozen spec boundary error (${specPath}): ${frozenBoundary.error}`);
              } else if (frozenBoundary.bodySha256 !== declaredBodySha) {
                errors.push(`Frozen spec body SHA-256 mismatch for ${specPath}: expected ${declaredBodySha}, computed ${frozenBoundary.bodySha256}`);
              }
            }

            const liveSpecRead = readConfinedFileBuffer(canonicalRoot, specPath);
            if (!liveSpecRead.ok) {
              errors.push(`Live spec read failed (${specPath}): ${liveSpecRead.reason}`);
            } else {
              const liveBoundary = parseSpecBoundary(liveSpecRead.buffer, heading);
              if (!liveBoundary.ok) {
                errors.push(`Live spec boundary error (${specPath}): ${liveBoundary.error}`);
              } else if (liveBoundary.bodySha256 !== declaredBodySha) {
                errors.push(`Live spec body SHA-256 mismatch for ${specPath}: expected ${declaredBodySha}, computed ${liveBoundary.bodySha256}`);
              }
            }
          }
        }
      }
      entriesChecked += 1;

      const seenPaths = new Set<string>([specPath]);
      for (let i = 1; i < manifestLines.length; i++) {
        const line = manifestLines[i] ?? "";
        if (line.length === 0) continue;
        const parts = line.split(" ");
        const entryPath = parts[0];
        const entryRev = parts[1];
        const hashOrAbsent = parts[2];
        if (parts.length !== 3 || !entryPath || !entryRev || !hashOrAbsent) {
          errors.push(`Malformed manifest entry at line ${i + 1}: ${line}`);
          continue;
        }
        const syntaxErr = validateRelativePathSyntax(entryPath);
        if (syntaxErr) {
          errors.push(`Invalid manifest path at line ${i + 1}: ${syntaxErr}`);
          continue;
        }
        if (isReservedBatchPath(entryPath)) {
          errors.push(`Reserved batch-metadata path forbidden in manifest line ${i + 1}: ${entryPath}`);
          continue;
        }
        if (seenPaths.has(entryPath)) {
          errors.push(`Duplicate manifest path at line ${i + 1}: ${entryPath}`);
          continue;
        }
        seenPaths.add(entryPath);

        if (hashOrAbsent !== "absent" && !SHA256_RE.test(hashOrAbsent)) {
          errors.push(`Invalid manifest digest at line ${i + 1} for ${entryPath}: ${hashOrAbsent}`);
          continue;
        }

        entriesChecked += 1;
        if (hashOrAbsent === "absent") {
          const frozenAbs = checkConfinedPath(resolvedBatchDir, entryPath, "create");
          if (!frozenAbs.ok) {
            errors.push(`Frozen absent check failed (${entryPath}): ${frozenAbs.reason}`);
          } else if (frozenAbs.exists) {
            errors.push(`Expected absent path exists in batch directory: ${entryPath}`);
          }
          const liveAbs = checkConfinedPath(canonicalRoot, entryPath, "create");
          if (!liveAbs.ok) {
            errors.push(`Live absent check failed (${entryPath}): ${liveAbs.reason}`);
          } else if (liveAbs.exists) {
            errors.push(`Expected absent path exists in live repo: ${entryPath}`);
          }
        } else {
          const frozenSrc = readConfinedFileBuffer(resolvedBatchDir, entryPath);
          if (!frozenSrc.ok) {
            errors.push(`Frozen source check failed (${entryPath}): ${frozenSrc.reason}`);
          } else {
            if ((frozenSrc.stat.mode & 0o222) !== 0) {
              errors.push(`Frozen source is writable (${entryPath})`);
            }
            const actualSha = sha256Buffer(frozenSrc.buffer);
            if (actualSha !== hashOrAbsent) {
              errors.push(`Frozen source SHA-256 mismatch for ${entryPath}: expected ${hashOrAbsent}, computed ${actualSha}`);
            }
          }
          const liveSrc = readConfinedFileBuffer(canonicalRoot, entryPath);
          if (!liveSrc.ok) {
            errors.push(`Live source check failed (${entryPath}): ${liveSrc.reason}`);
          } else {
            const actualSha = sha256Buffer(liveSrc.buffer);
            if (actualSha !== hashOrAbsent) {
              errors.push(`Live source SHA-256 mismatch for ${entryPath}: expected ${hashOrAbsent}, computed ${actualSha}`);
            }
          }
        }
      }
    }
  }

  const origMetaPath = join(resolvedBatchDir, "ORIGINAL.json");
  let origMetaExists = false;
  try {
    lstatSync(origMetaPath);
    origMetaExists = true;
  } catch (err) {
    if (errCode(err) === "ENOENT") {
      originalVerified = null;
    } else {
      errors.push(`Unable to stat ORIGINAL.json: ${errMessage(err)}`);
      originalVerified = false;
    }
  }

  if (origMetaExists) {
    const origErrStart = errors.length;
    const origMetaRead = readConfinedFileBuffer(resolvedBatchDir, "ORIGINAL.json");
    if (!origMetaRead.ok) {
      errors.push(`ORIGINAL.json confinement/read failed: ${origMetaRead.reason}`);
    } else {
      if ((origMetaRead.stat.mode & 0o222) !== 0) {
        errors.push("ORIGINAL.json is writable (expected read-only 0o444)");
      }
      let parsedOrig: unknown = null;
      try {
        parsedOrig = JSON.parse(origMetaRead.buffer.toString("utf8"));
      } catch (err) {
        errors.push(`Malformed JSON in ORIGINAL.json: ${errMessage(err)}`);
      }
      if (parsedOrig !== null && !isPlainObject(parsedOrig)) {
        errors.push("ORIGINAL.json must be a JSON object");
      } else if (isPlainObject(parsedOrig)) {
        const origPath = parsedOrig.path;
        const origRev = parsedOrig.rev;
        const origHeading = parsedOrig.heading;
        const origBodySha = parsedOrig.bodySha256;
        const origFrozenRel = parsedOrig.frozenRelPath;

        let schemaOk = true;
        if (typeof origPath !== "string") {
          errors.push("ORIGINAL.json.path must be a string");
          schemaOk = false;
        } else {
          const pathSyntax = validateRelativePathSyntax(origPath);
          if (pathSyntax) {
            errors.push(`ORIGINAL.json.path invalid: ${pathSyntax}`);
            schemaOk = false;
          } else if (isReservedBatchPath(origPath)) {
            errors.push(`ORIGINAL.json.path uses reserved batch-metadata path: ${origPath}`);
            schemaOk = false;
          }
        }
        if (!isNonEmptyString(origRev) || /\s/.test(origRev)) {
          errors.push("ORIGINAL.json.rev must be a non-empty token without whitespace");
          schemaOk = false;
        }
        if (typeof origHeading !== "string" || !origHeading.startsWith("## ")) {
          errors.push('ORIGINAL.json.heading must be a non-empty string starting with "## "');
          schemaOk = false;
        }
        if (typeof origBodySha !== "string" || !SHA256_RE.test(origBodySha)) {
          errors.push("ORIGINAL.json.bodySha256 must be a 64-hex SHA-256 digest");
          schemaOk = false;
        }
        if (
          typeof origPath === "string" &&
          (typeof origFrozenRel !== "string" || origFrozenRel !== `__original__/${origPath}`)
        ) {
          errors.push(`ORIGINAL.json.frozenRelPath must equal "__original__/${origPath}"`);
          schemaOk = false;
        }

        if (
          schemaOk &&
          typeof origFrozenRel === "string" &&
          typeof origHeading === "string" &&
          typeof origBodySha === "string"
        ) {
          const frozenOrigRead = readConfinedFileBuffer(resolvedBatchDir, origFrozenRel);
          if (!frozenOrigRead.ok) {
            errors.push(`Frozen original read failed (${origFrozenRel}): ${frozenOrigRead.reason}`);
          } else {
            if ((frozenOrigRead.stat.mode & 0o222) !== 0) {
              errors.push(`Frozen original is writable (${origFrozenRel})`);
            }
            const origBoundary = parseSpecBoundary(frozenOrigRead.buffer, origHeading);
            if (!origBoundary.ok) {
              errors.push(`Frozen original boundary error (${origFrozenRel}): ${origBoundary.error}`);
            } else if (origBoundary.bodySha256 !== origBodySha) {
              errors.push(`Frozen original body SHA-256 mismatch: expected ${origBodySha}, computed ${origBoundary.bodySha256}`);
            }
          }
        }
      }
    }
    originalVerified = errors.length === origErrStart;
  }

  return {
    ok: errors.length === 0,
    command: "verify-batch",
    batchDir: resolvedBatchDir,
    specPath,
    bodySha256,
    manifestSha256,
    entriesChecked,
    originalVerified,
    errors,
  };
}

function extractScanMetadata(
  text: string,
  relPosix: string,
  scanDir: string,
): {
  lines: string[];
  title: string | null;
  hasPriorDecisions: boolean;
  linkedSpecs: string[];
  escapingLinks: string[];
} {
  const lines = text.split(/\r?\n/);
  let fenceChar: string | null = null;
  let fenceLen = 0;
  let title: string | null = null;
  let hasPriorDecisions = false;
  const linkedSet = new Set<string>();
  const escapingSet = new Set<string>();
  const parentPosix = posix.dirname(relPosix);

  for (const line of lines) {
    if (fenceChar === null) {
      const openMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);
      const marker = openMatch?.[1];
      const info = openMatch?.[2];
      if (marker !== undefined && info !== undefined) {
        const ch = marker[0];
        if (ch !== undefined && (ch === "~" || !info.includes("`"))) {
          fenceChar = ch;
          fenceLen = marker.length;
          continue;
        }
      }
      if (title === null) {
        const h1 = line.match(/^# (.+)$/);
        if (h1?.[1] !== undefined) {
          title = h1[1].trim();
        }
      }
      if (!hasPriorDecisions && /^## (?:Prior decisions|Décisions antérieures)[ \t]*$/.test(line)) {
        hasPriorDecisions = true;
      }
      for (const linkMatch of line.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
        const rawHref = (linkMatch[1] ?? "").trim();
        if (!rawHref || rawHref.startsWith("#") || URI_SCHEME_RE.test(rawHref)) {
          continue;
        }
        const stripped = rawHref.split("#")[0]?.split("?")[0] ?? "";
        if (!stripped.endsWith(".md")) {
          continue;
        }
        if (stripped.startsWith("/") || stripped.includes("\\")) {
          escapingSet.add(stripped);
          continue;
        }
        const resolved = posix.normalize(posix.join(parentPosix, stripped));
        if (resolved === ".." || resolved.startsWith("../")) {
          escapingSet.add(stripped);
          continue;
        }
        if (resolved === scanDir || resolved.startsWith(scanDir + "/")) {
          linkedSet.add(resolved);
        } else {
          escapingSet.add(resolved);
        }
      }
    } else {
      const closeRe = new RegExp(`^[ ]{0,3}${fenceChar === "`" ? "`" : "~"}{${fenceLen},}[ \\t]*$`);
      if (closeRe.test(line)) {
        fenceChar = null;
        fenceLen = 0;
      }
    }
  }

  return {
    lines,
    title,
    hasPriorDecisions,
    linkedSpecs: [...linkedSet].sort(),
    escapingLinks: [...escapingSet].sort(),
  };
}

export function scanSpecs({
  root,
  dir = "docs/specs",
  queries = [],
  maxMatches = 5,
}: {
  root: string;
  dir?: string;
  queries?: string[];
  maxMatches?: number;
}): Record<string, unknown> & { ok: boolean } {
  if (typeof dir !== "string" || dir.length === 0) {
    throw new UsageError("--dir must be a non-empty relative path");
  }
  if (!Number.isInteger(maxMatches) || maxMatches < 1 || maxMatches > 50) {
    throw new UsageError("--max-matches must be an integer between 1 and 50");
  }
  for (const q of queries) {
    if (typeof q !== "string" || q.trim().length === 0) {
      throw new UsageError("--query must be a non-empty string");
    }
  }

  const dirCheck = checkConfinedDir(root, dir);
  if (!dirCheck.ok) {
    return {
      ok: false,
      command: "scan-specs",
      dir,
      reason: dirCheck.reason,
    };
  }
  if (!dirCheck.exists) {
    return {
      ok: true,
      command: "scan-specs",
      dir,
      directoryStatus: "absent",
      complete: true,
      totalScanned: 0,
      matchedCount: 0,
      specs: [],
      unsafeEntries: [],
    };
  }

  const { canonicalRoot } = dirCheck;
  const unsafeEntries: UnsafeEntry[] = [];
  const specs: ScanSpecEntry[] = [];
  const lowerQueries = queries.map((q) => ({ raw: q, lower: q.toLowerCase() }));
  let totalScanned = 0;

  const visit = (absDir: string, relDir: string): void => {
    let entries: string[];
    try {
      entries = readdirSync(absDir).sort();
    } catch (err) {
      unsafeEntries.push({ path: relDir, reason: `unreadable-directory (${errCode(err) ?? errMessage(err)})` });
      return;
    }

    for (const name of entries) {
      const childAbs = join(absDir, name);
      const childRel = `${relDir}/${name}`;
      let st: Stats;
      try {
        st = lstatSync(childAbs);
      } catch (err) {
        unsafeEntries.push({ path: childRel, reason: `unreadable-entry (${errCode(err) ?? errMessage(err)})` });
        continue;
      }
      if (st.isSymbolicLink()) {
        unsafeEntries.push({ path: childRel, reason: "symlink" });
        continue;
      }
      if (st.isDirectory()) {
        let realChild: string;
        try {
          realChild = realpathSync(childAbs);
        } catch (err) {
          unsafeEntries.push({ path: childRel, reason: `unresolvable-directory (${errCode(err) ?? errMessage(err)})` });
          continue;
        }
        if (!isInsideRoot(canonicalRoot, realChild)) {
          unsafeEntries.push({ path: childRel, reason: "escapes-root" });
          continue;
        }
        visit(childAbs, childRel);
        continue;
      }
      if (!st.isFile()) {
        unsafeEntries.push({ path: childRel, reason: "non-regular-file" });
        continue;
      }
      if (st.nlink !== 1) {
        unsafeEntries.push({ path: childRel, reason: `hard-link (nlink=${st.nlink})` });
        continue;
      }
      if (!name.endsWith(".md")) {
        continue;
      }

      const readRes = readConfinedFileUtf8(canonicalRoot, childRel);
      if (!readRes.ok) {
        unsafeEntries.push({ path: childRel, reason: readRes.reason });
        continue;
      }
      totalScanned += 1;
      const meta = extractScanMetadata(readRes.text, childRel, dir);

      if (lowerQueries.length === 0) {
        specs.push({
          path: childRel,
          title: meta.title,
          hasPriorDecisions: meta.hasPriorDecisions,
          linkedSpecs: meta.linkedSpecs,
          escapingLinks: meta.escapingLinks,
          matchedTerms: [],
          matches: [],
        });
        continue;
      }

      const pathLower = childRel.toLowerCase();
      const titleLower = (meta.title ?? "").toLowerCase();
      const matchedSet = new Set<string>();
      for (const q of lowerQueries) {
        if (pathLower.includes(q.lower) || titleLower.includes(q.lower)) {
          matchedSet.add(q.raw);
        }
      }
      const matches: ScanSpecMatch[] = [];
      for (let i = 0; i < meta.lines.length; i++) {
        const line = meta.lines[i] ?? "";
        const lineLower = line.toLowerCase();
        let lineHit = false;
        for (const q of lowerQueries) {
          if (lineLower.includes(q.lower)) {
            matchedSet.add(q.raw);
            lineHit = true;
          }
        }
        if (lineHit && matches.length < maxMatches) {
          matches.push({ line: i + 1, text: line.slice(0, 160) });
        }
      }

      if (matchedSet.size > 0) {
        specs.push({
          path: childRel,
          title: meta.title,
          hasPriorDecisions: meta.hasPriorDecisions,
          linkedSpecs: meta.linkedSpecs,
          escapingLinks: meta.escapingLinks,
          matchedTerms: queries.filter((q) => matchedSet.has(q)),
          matches,
        });
      }
    }
  };

  visit(dirCheck.resolvedPath, dir);

  return {
    ok: true,
    command: "scan-specs",
    dir,
    directoryStatus: "present",
    complete: unsafeEntries.length === 0,
    totalScanned,
    matchedCount: specs.length,
    specs,
    unsafeEntries,
  };
}

function parseFlags(args: string[], spec: Record<string, FlagDef>): ParsedFlags {
  const singles = new Map<string, string | null>();
  const booleans = new Map<string, boolean>();
  const multis = new Map<string, string[]>();
  for (const [flag, def] of Object.entries(spec)) {
    if (def.multi) multis.set(flag, []);
    else if (def.boolean) booleans.set(flag, false);
    else singles.set(flag, null);
  }

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === undefined || !token.startsWith("--")) {
      throw new UsageError(`Unexpected positional argument: ${String(token)}`);
    }
    const def = Object.prototype.hasOwnProperty.call(spec, token) ? spec[token] : undefined;
    if (!def) {
      throw new UsageError(`Unknown flag: ${token}`);
    }
    if (def.boolean) {
      booleans.set(token, true);
      continue;
    }
    const val = args[i + 1];
    if (val === undefined) {
      throw new UsageError(`Missing value for flag: ${token}`);
    }
    i++;
    if (def.multi) {
      multis.get(token)?.push(val);
    } else if (singles.get(token) !== null) {
      throw new UsageError(`Duplicate flag: ${token}`);
    } else {
      singles.set(token, val);
    }
  }

  for (const [flag, def] of Object.entries(spec)) {
    if (def.required) {
      const val = singles.get(flag);
      if (val === null || val === undefined || val === "") {
        throw new UsageError(`Missing required flag: ${flag}`);
      }
    }
  }

  return { singles, booleans, multis };
}

export function runCli(argv: string[]): { exitCode: number; result: Record<string, unknown> } {
  const [subcommand, ...rest] = argv;
  if (!subcommand) {
    return {
      exitCode: 2,
      result: {
        ok: false,
        command: null,
        error: "Missing subcommand (expected check-path, hash, verify-spec, verify-consent, freeze-batch, verify-batch, or scan-specs)",
      },
    };
  }

  try {
    if (subcommand === "check-path") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--spec": { required: true },
        "--mode": {},
      });
      const result = checkPath({
        root: flags.singles.get("--root") ?? "",
        specPath: flags.singles.get("--spec") ?? "",
        mode: flags.singles.get("--mode") ?? "read",
      });
      return { exitCode: result.ok ? 0 : 1, result: { ...result } };
    }

    if (subcommand === "hash") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--spec": { required: true },
        "--rev": { required: true },
        "--source": { multi: true },
        "--absent": { multi: true },
        "--heading": {},
      });
      const result = hashSpec({
        root: flags.singles.get("--root") ?? "",
        specPath: flags.singles.get("--spec") ?? "",
        rev: flags.singles.get("--rev") ?? "",
        sources: flags.multis.get("--source") ?? [],
        absents: flags.multis.get("--absent") ?? [],
        heading: flags.singles.get("--heading") ?? null,
      });
      return { exitCode: result.ok ? 0 : 1, result };
    }

    if (subcommand === "verify-spec") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--spec": { required: true },
        "--spec-only": { boolean: true },
        "--expected-body": {},
        "--expected-manifest": {},
        "--expected-path": {},
        "--heading": {},
      });
      const result = verifySpec({
        root: flags.singles.get("--root") ?? "",
        specPath: flags.singles.get("--spec") ?? "",
        specOnly: flags.booleans.get("--spec-only") === true,
        expectedBody: flags.singles.get("--expected-body") ?? null,
        expectedManifest: flags.singles.get("--expected-manifest") ?? null,
        expectedPath: flags.singles.get("--expected-path") ?? null,
        heading: flags.singles.get("--heading") ?? null,
      });
      return { exitCode: result.ok ? 0 : 1, result: { ...result } };
    }

    if (subcommand === "verify-consent") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--spec": { required: true },
        "--evidence-root": {},
        "--presentation": { required: true },
        "--response": { required: true },
        "--action": { required: true },
        "--scope": {},
        "--expected-presentation-sha": {},
        "--heading": {},
      });
      const result = verifyConsent({
        root: flags.singles.get("--root") ?? "",
        specPath: flags.singles.get("--spec") ?? "",
        evidenceRoot: flags.singles.get("--evidence-root") ?? null,
        presentationPath: flags.singles.get("--presentation") ?? "",
        responsePath: flags.singles.get("--response") ?? "",
        action: flags.singles.get("--action") ?? "",
        scope: flags.singles.get("--scope") ?? null,
        expectedPresentationSha: flags.singles.get("--expected-presentation-sha") ?? null,
        heading: flags.singles.get("--heading") ?? null,
      });
      return { exitCode: result.ok ? 0 : 1, result };
    }

    if (subcommand === "freeze-batch") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--spec": { required: true },
        "--rev": { required: true },
        "--batch-dir": { required: true },
        "--source": { multi: true },
        "--absent": { multi: true },
        "--heading": {},
        "--original-file": {},
        "--original-spec": {},
        "--original-rev": {},
        "--original-heading": {},
      });
      const result = freezeBatch({
        root: flags.singles.get("--root") ?? "",
        specPath: flags.singles.get("--spec") ?? "",
        rev: flags.singles.get("--rev") ?? "",
        batchDir: flags.singles.get("--batch-dir") ?? "",
        sources: flags.multis.get("--source") ?? [],
        absents: flags.multis.get("--absent") ?? [],
        heading: flags.singles.get("--heading") ?? null,
        originalFile: flags.singles.get("--original-file") ?? null,
        originalSpec: flags.singles.get("--original-spec") ?? null,
        originalRev: flags.singles.get("--original-rev") ?? null,
        originalHeading: flags.singles.get("--original-heading") ?? null,
      });
      return { exitCode: result.ok ? 0 : 1, result };
    }

    if (subcommand === "verify-batch") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--spec": { required: true },
        "--batch-dir": { required: true },
        "--heading": {},
      });
      const result = verifyBatch({
        root: flags.singles.get("--root") ?? "",
        specPath: flags.singles.get("--spec") ?? "",
        batchDir: flags.singles.get("--batch-dir") ?? "",
        heading: flags.singles.get("--heading") ?? null,
      });
      return { exitCode: result.ok ? 0 : 1, result };
    }

    if (subcommand === "scan-specs") {
      const flags = parseFlags(rest, {
        "--root": { required: true },
        "--dir": {},
        "--query": { multi: true },
        "--max-matches": {},
      });
      const maxMatchesRaw = flags.singles.get("--max-matches");
      let maxMatches = 5;
      if (maxMatchesRaw !== null && maxMatchesRaw !== undefined) {
        if (!POSITIVE_INT_RE.test(maxMatchesRaw)) {
          throw new UsageError(`Invalid --max-matches value: ${maxMatchesRaw} (expected integer in 1..50)`);
        }
        maxMatches = Number(maxMatchesRaw);
        if (!Number.isSafeInteger(maxMatches) || maxMatches < 1 || maxMatches > 50) {
          throw new UsageError(`Invalid --max-matches value: ${maxMatchesRaw} (expected integer in 1..50)`);
        }
      }
      const dirVal = flags.singles.get("--dir");
      const result = scanSpecs({
        root: flags.singles.get("--root") ?? "",
        dir: dirVal === null || dirVal === undefined ? "docs/specs" : dirVal,
        queries: flags.multis.get("--query") ?? [],
        maxMatches,
      });
      return { exitCode: result.ok ? 0 : 1, result };
    }

    return {
      exitCode: 2,
      result: {
        ok: false,
        command: subcommand,
        error: `Unknown subcommand: ${subcommand}`,
      },
    };
  } catch (err) {
    if (err instanceof UsageError) {
      return {
        exitCode: 2,
        result: {
          ok: false,
          command: subcommand,
          error: err.message,
        },
      };
    }
    return {
      exitCode: 1,
      result: {
        ok: false,
        command: subcommand,
        error: errMessage(err),
      },
    };
  }
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  }
}

if (isDirectExecution()) {
  const { exitCode, result } = runCli(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exit(exitCode);
}
