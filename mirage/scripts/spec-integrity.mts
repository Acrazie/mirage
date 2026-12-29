#!/usr/bin/env node

import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import type { Stats } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SHA256_RE = /^[0-9a-f]{64}$/;
const DEFAULT_REVIEW_HEADINGS = ["## Review status", "## État de la revue"];
const ALLOWED_VERDICTS = new Set(["Ready for approval (0 blockers)", "Exempted"]);
const ALLOWED_ACTIONS = new Set(["implement", "publish", "merge"]);
const ALLOWED_MODES = new Set(["read", "create"]);
const WILDCARD_SCOPES = new Set(["*", "all"]);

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

function errCodeOrMessage(err: unknown): string {
  if (err !== null && typeof err === "object") {
    if ("code" in err && typeof err.code === "string") return err.code;
    if ("message" in err && typeof err.message === "string") return err.message;
  }
  return String(err);
}

function errCode(err: unknown): string | undefined {
  return err !== null && typeof err === "object" && "code" in err && typeof err.code === "string"
    ? err.code
    : undefined;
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

function validateRelativePathSyntax(relPath: unknown): string | null {
  if (typeof relPath !== "string" || relPath.length === 0) {
    return "Path must be a non-empty relative path";
  }
  if (relPath.includes("\0")) {
    return `Path contains NUL byte: ${relPath}`;
  }
  if (relPath.includes("\\")) {
    return `Backslashes forbidden in relative path: ${relPath}`;
  }
  if (relPath.startsWith("/")) {
    return `Absolute path forbidden: ${relPath}`;
  }
  if (relPath.endsWith("/")) {
    return `Trailing slash forbidden: ${relPath}`;
  }
  for (const seg of relPath.split("/")) {
    if (seg.length === 0) {
      return `Empty path segment forbidden: ${relPath}`;
    }
    if (seg === "." || seg === "..") {
      return `Dot traversal segment forbidden: ${relPath}`;
    }
  }
  return null;
}

function isInsideRoot(canonicalRoot: string, candidateRealPath: string): boolean {
  return candidateRealPath === canonicalRoot || candidateRealPath.startsWith(canonicalRoot + sep);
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

  const baseResult = {
    ok: false as const,
    command: "check-path" as const,
    mode,
    root: typeof root === "string" ? root : "",
    specPath: typeof specPath === "string" ? specPath : "",
    resolvedPath: null as string | null,
    exists: false,
  };

  if (!isNonEmptyString(root)) {
    return { ...baseResult, reason: "Root path must be a non-empty directory path" };
  }

  let rootStat: Stats;
  try {
    rootStat = lstatSync(root);
  } catch (err) {
    return { ...baseResult, reason: `Root directory does not exist or is unreadable: ${root} (${errCodeOrMessage(err)})` };
  }

  if (rootStat.isSymbolicLink()) {
    return { ...baseResult, reason: `Root directory must not be a symlink: ${root}` };
  }
  if (!rootStat.isDirectory()) {
    return { ...baseResult, reason: `Root path is not a directory: ${root}` };
  }

  let canonicalRoot: string;
  try {
    canonicalRoot = realpathSync(root);
  } catch (err) {
    return { ...baseResult, reason: `Unable to canonicalize root directory: ${root} (${errCodeOrMessage(err)})` };
  }
  baseResult.root = canonicalRoot;

  const syntaxError = validateRelativePathSyntax(specPath);
  if (syntaxError) {
    return { ...baseResult, reason: syntaxError };
  }

  const segments = specPath.split("/");
  const candidateResolved = join(canonicalRoot, ...segments);
  if (!isInsideRoot(canonicalRoot, resolve(candidateResolved))) {
    return { ...baseResult, reason: `Resolved path escapes canonical root: ${specPath}` };
  }
  baseResult.resolvedPath = candidateResolved;

  let current = canonicalRoot;
  let allParentsExist = true;
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i];
    if (seg === undefined) {
      return { ...baseResult, reason: `Missing parent segment at index ${i}` };
    }
    current = join(current, seg);
    let st: Stats;
    try {
      st = lstatSync(current);
    } catch (err) {
      if (errCode(err) === "ENOENT") {
        if (mode === "read") {
          return { ...baseResult, reason: `Parent directory does not exist: ${segments.slice(0, i + 1).join("/")}` };
        }
        allParentsExist = false;
        break;
      }
      return { ...baseResult, reason: `Unreadable parent directory: ${segments.slice(0, i + 1).join("/")} (${errCodeOrMessage(err)})` };
    }

    if (st.isSymbolicLink()) {
      return { ...baseResult, reason: `Symlink parent directory forbidden: ${segments.slice(0, i + 1).join("/")}` };
    }
    if (!st.isDirectory()) {
      return { ...baseResult, reason: `Non-directory parent component: ${segments.slice(0, i + 1).join("/")}` };
    }

    let realParent: string;
    try {
      realParent = realpathSync(current);
    } catch (err) {
      return { ...baseResult, reason: `Unable to resolve parent directory: ${segments.slice(0, i + 1).join("/")} (${errCodeOrMessage(err)})` };
    }
    if (!isInsideRoot(canonicalRoot, realParent)) {
      return { ...baseResult, reason: `Parent directory resolves outside canonical root: ${segments.slice(0, i + 1).join("/")}` };
    }
  }

  if (!allParentsExist) {
    return {
      ok: true,
      command: "check-path",
      mode,
      root: canonicalRoot,
      specPath,
      resolvedPath: candidateResolved,
      exists: false,
    };
  }

  let targetStat: Stats;
  try {
    targetStat = lstatSync(candidateResolved);
  } catch (err) {
    if (errCode(err) === "ENOENT") {
      if (mode === "read") {
        return { ...baseResult, reason: `Target file does not exist: ${specPath}` };
      }
      return {
        ok: true,
        command: "check-path",
        mode,
        root: canonicalRoot,
        specPath,
        resolvedPath: candidateResolved,
        exists: false,
      };
    }
    return { ...baseResult, reason: `Unreadable target path: ${specPath} (${errCodeOrMessage(err)})` };
  }

  if (targetStat.isSymbolicLink()) {
    return { ...baseResult, reason: `Symlink destination forbidden: ${specPath}` };
  }
  if (!targetStat.isFile()) {
    return { ...baseResult, reason: `Non-regular destination file forbidden: ${specPath}` };
  }
  if (targetStat.nlink > 1) {
    return { ...baseResult, reason: `Multi-hard-link file forbidden (nlink=${targetStat.nlink}): ${specPath}` };
  }

  let realTarget: string;
  try {
    realTarget = realpathSync(candidateResolved);
  } catch (err) {
    return { ...baseResult, reason: `Unable to resolve target file: ${specPath} (${errCodeOrMessage(err)})` };
  }
  if (!isInsideRoot(canonicalRoot, realTarget)) {
    return { ...baseResult, reason: `Target file resolves outside canonical root: ${specPath}` };
  }

  return {
    ok: true,
    command: "check-path",
    mode,
    root: canonicalRoot,
    specPath,
    resolvedPath: candidateResolved,
    exists: true,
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

  const specCheck = checkPath({ root, specPath, mode: "read" });
  if (!specCheck.ok) {
    return {
      ok: false,
      command: "hash",
      specPath,
      reason: specCheck.reason,
    };
  }

  let rawSpec: Buffer;
  try {
    rawSpec = readFileSync(specCheck.resolvedPath);
  } catch (err) {
    return {
      ok: false,
      command: "hash",
      specPath,
      reason: `Unable to read specification: ${errCodeOrMessage(err)}`,
    };
  }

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
    const srcCheck = checkPath({ root: specCheck.root, specPath: src, mode: "read" });
    if (!srcCheck.ok) {
      return {
        ok: false,
        command: "hash",
        specPath,
        reason: `Source check failed for ${src}: ${srcCheck.reason}`,
      };
    }
    let srcBytes: Buffer;
    try {
      srcBytes = readFileSync(srcCheck.resolvedPath);
    } catch (err) {
      return {
        ok: false,
        command: "hash",
        specPath,
        reason: `Unable to read source ${src}: ${errCodeOrMessage(err)}`,
      };
    }
    lines.push(`${src} ${rev} ${sha256Buffer(srcBytes)}`);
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
    const absCheck = checkPath({ root: specCheck.root, specPath: abs, mode: "create" });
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

  const specCheck = checkPath({ root, specPath, mode: "read" });
  if (!specCheck.ok) {
    errors.push(specCheck.reason);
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

  let rawSpec: Buffer;
  try {
    rawSpec = readFileSync(specCheck.resolvedPath);
  } catch (err) {
    errors.push(`Unable to read specification: ${errCodeOrMessage(err)}`);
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
        const absCheck = checkPath({ root: specCheck.root, specPath: entryPath, mode: "create" });
        if (!absCheck.ok) {
          errors.push(`Expected absent path violated (${entryPath}): ${absCheck.reason}`);
        } else if (absCheck.exists) {
          errors.push(`Expected absent path exists: ${entryPath}`);
        }
      } else {
        const srcCheck = checkPath({ root: specCheck.root, specPath: entryPath, mode: "read" });
        if (!srcCheck.ok) {
          errors.push(`Contractual source check failed (${entryPath}): ${srcCheck.reason}`);
        } else {
          try {
            const actualSha = sha256Buffer(readFileSync(srcCheck.resolvedPath));
            if (actualSha !== hashOrAbsent) {
              errors.push(`Contractual source SHA-256 mismatch for ${entryPath}: expected ${hashOrAbsent}, computed ${actualSha}`);
            }
          } catch (err) {
            errors.push(`Unable to read contractual source ${entryPath}: ${errCodeOrMessage(err)}`);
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
  const pathCheck = checkPath({ root, specPath: relPath, mode: "read" });
  if (!pathCheck.ok) {
    return { ok: false, error: `${label} confinement failed: ${pathCheck.reason}` };
  }
  let raw: string;
  try {
    raw = readFileSync(pathCheck.resolvedPath, "utf8");
  } catch (err) {
    return { ok: false, error: `Unable to read ${label}: ${errCodeOrMessage(err)}` };
  }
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
        error: "Missing subcommand (expected check-path, hash, verify-spec, or verify-consent)",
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
