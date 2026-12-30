import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
} from "node:fs";
import type { Stats } from "node:fs";
import { join, resolve, sep } from "node:path";

export type AccessMode = "read" | "create";

export type ConfinedPathResult =
  | { ok: false; path: string; root: string; resolvedPath: string | null; exists: false; reason: string; code?: string }
  | { ok: true; path: string; root: string; resolvedPath: string; canonicalRoot: string; exists: boolean; stat?: Stats };

export type ConfinedDirResult =
  | { ok: false; path: string; root: string; exists: false; reason: string; code?: string }
  | { ok: true; path: string; root: string; resolvedPath: string; canonicalRoot: string; exists: boolean; stat?: Stats };

export type ReadFileBufferResult =
  | { ok: false; reason: string; code?: string }
  | { ok: true; buffer: Buffer; stat: Stats; resolvedPath: string; canonicalRoot: string };

export type ReadFileUtf8Result =
  | { ok: false; reason: string; code?: string }
  | { ok: true; text: string; stat: Stats; resolvedPath: string; canonicalRoot: string };

export type ReadRegularFileBufferResult =
  | { ok: false; reason: string; code?: string }
  | { ok: true; buffer: Buffer; stat: Stats };

export type ReadRegularFileUtf8Result =
  | { ok: false; reason: string; code?: string }
  | { ok: true; text: string; stat: Stats };

export interface ReadHooks {
  beforeOpen?: () => void;
}

const ALLOWED_MODES = new Set<string>(["read", "create"]);
const READ_OPEN_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

function errCode(err: unknown): string | undefined {
  return err !== null && typeof err === "object" && "code" in err && typeof err.code === "string"
    ? err.code
    : undefined;
}

function errCodeOrMessage(err: unknown): string {
  const code = errCode(err);
  if (code !== undefined) return code;
  if (err !== null && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return String(err);
}

export function isInsideRoot(canonicalRoot: string, candidateRealPath: string): boolean {
  return candidateRealPath === canonicalRoot || candidateRealPath.startsWith(canonicalRoot + sep);
}

export function validateRelativePathSyntax(relPath: unknown): string | null {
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
    if (seg.length === 0) return `Empty path segment forbidden: ${relPath}`;
    if (seg === "." || seg === "..") return `Dot traversal segment forbidden: ${relPath}`;
  }
  return null;
}

function canonicalizeRoot(root: string): { ok: false; root: string; reason: string; code?: string } | { ok: true; canonicalRoot: string } {
  if (typeof root !== "string" || root.trim().length === 0) {
    return { ok: false, root: "", reason: "Root path must be a non-empty directory path" };
  }
  const normalizedRoot = resolve(root);
  let rootStat: Stats;
  try {
    rootStat = lstatSync(normalizedRoot);
  } catch (err) {
    const code = errCode(err);
    return {
      ok: false,
      root: normalizedRoot,
      reason: `Root directory does not exist or is unreadable: ${root} (${errCodeOrMessage(err)})`,
      ...(code !== undefined ? { code } : {}),
    };
  }
  if (rootStat.isSymbolicLink()) {
    return { ok: false, root: normalizedRoot, reason: `Root directory must not be a symlink: ${root}`, code: "ELOOP" };
  }
  if (!rootStat.isDirectory()) {
    return { ok: false, root: normalizedRoot, reason: `Root path is not a directory: ${root}`, code: "ENOTDIR" };
  }
  try {
    return { ok: true, canonicalRoot: realpathSync(normalizedRoot) };
  } catch (err) {
    const code = errCode(err);
    return {
      ok: false,
      root: normalizedRoot,
      reason: `Unable to canonicalize root directory: ${root} (${errCodeOrMessage(err)})`,
      ...(code !== undefined ? { code } : {}),
    };
  }
}

export function checkConfinedPath(root: string, relPath: string, mode: AccessMode = "read"): ConfinedPathResult {
  if (!ALLOWED_MODES.has(mode)) {
    throw new Error(`Invalid mode: ${String(mode)}`);
  }
  const baseFail = {
    ok: false as const,
    path: typeof relPath === "string" ? relPath : "",
    root: typeof root === "string" ? root : "",
    resolvedPath: null as string | null,
    exists: false as const,
  };

  const rootRes = canonicalizeRoot(root);
  if (!rootRes.ok) {
    return {
      ...baseFail,
      root: rootRes.root,
      reason: rootRes.reason,
      ...(rootRes.code !== undefined ? { code: rootRes.code } : {}),
    };
  }
  const { canonicalRoot } = rootRes;
  const syntaxError = validateRelativePathSyntax(relPath);
  if (syntaxError) {
    return { ...baseFail, root: canonicalRoot, reason: syntaxError };
  }

  const segments = relPath.split("/");
  const candidateResolved = join(canonicalRoot, ...segments);
  if (!isInsideRoot(canonicalRoot, resolve(candidateResolved))) {
    return { ...baseFail, root: canonicalRoot, reason: `Resolved path escapes canonical root: ${relPath}` };
  }

  let current = canonicalRoot;
  let allParentsExist = true;
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i];
    if (seg === undefined) {
      return { ...baseFail, root: canonicalRoot, resolvedPath: candidateResolved, reason: `Missing parent segment at index ${i}` };
    }
    current = join(current, seg);
    let st: Stats;
    try {
      st = lstatSync(current);
    } catch (err) {
      const code = errCode(err);
      if (code === "ENOENT") {
        if (mode === "read") {
          return {
            ...baseFail,
            root: canonicalRoot,
            resolvedPath: candidateResolved,
            reason: `Parent directory does not exist: ${segments.slice(0, i + 1).join("/")}`,
            code,
          };
        }
        allParentsExist = false;
        break;
      }
      return {
        ...baseFail,
        root: canonicalRoot,
        resolvedPath: candidateResolved,
        reason: `Unreadable parent directory: ${segments.slice(0, i + 1).join("/")} (${errCodeOrMessage(err)})`,
        ...(code !== undefined ? { code } : {}),
      };
    }
    if (st.isSymbolicLink()) {
      return {
        ...baseFail,
        root: canonicalRoot,
        resolvedPath: candidateResolved,
        reason: `Symlink parent directory forbidden: ${segments.slice(0, i + 1).join("/")}`,
        code: "ELOOP",
      };
    }
    if (!st.isDirectory()) {
      return {
        ...baseFail,
        root: canonicalRoot,
        resolvedPath: candidateResolved,
        reason: `Non-directory parent component: ${segments.slice(0, i + 1).join("/")}`,
        code: "ENOTDIR",
      };
    }
    let realParent: string;
    try {
      realParent = realpathSync(current);
    } catch (err) {
      const code = errCode(err);
      return {
        ...baseFail,
        root: canonicalRoot,
        resolvedPath: candidateResolved,
        reason: `Unable to resolve parent directory: ${segments.slice(0, i + 1).join("/")} (${errCodeOrMessage(err)})`,
        ...(code !== undefined ? { code } : {}),
      };
    }
    if (!isInsideRoot(canonicalRoot, realParent)) {
      return {
        ...baseFail,
        root: canonicalRoot,
        resolvedPath: candidateResolved,
        reason: `Parent directory resolves outside canonical root: ${segments.slice(0, i + 1).join("/")}`,
      };
    }
  }

  if (!allParentsExist) {
    return {
      ok: true,
      path: relPath,
      root: canonicalRoot,
      resolvedPath: candidateResolved,
      canonicalRoot,
      exists: false,
    };
  }

  let targetStat: Stats;
  try {
    targetStat = lstatSync(candidateResolved);
  } catch (err) {
    const code = errCode(err);
    if (code === "ENOENT") {
      if (mode === "read") {
        return {
          ...baseFail,
          root: canonicalRoot,
          resolvedPath: candidateResolved,
          reason: `Target file does not exist: ${relPath}`,
          code,
        };
      }
      return {
        ok: true,
        path: relPath,
        root: canonicalRoot,
        resolvedPath: candidateResolved,
        canonicalRoot,
        exists: false,
      };
    }
    return {
      ...baseFail,
      root: canonicalRoot,
      resolvedPath: candidateResolved,
      reason: `Unreadable target path: ${relPath} (${errCodeOrMessage(err)})`,
      ...(code !== undefined ? { code } : {}),
    };
  }

  if (targetStat.isSymbolicLink()) {
    return {
      ...baseFail,
      root: canonicalRoot,
      resolvedPath: candidateResolved,
      reason: `Symlink destination forbidden: ${relPath}`,
      code: "ELOOP",
    };
  }
  if (!targetStat.isFile()) {
    return {
      ...baseFail,
      root: canonicalRoot,
      resolvedPath: candidateResolved,
      reason: `Non-regular destination file forbidden: ${relPath}`,
    };
  }
  if (targetStat.nlink > 1) {
    return {
      ...baseFail,
      root: canonicalRoot,
      resolvedPath: candidateResolved,
      reason: `Multi-hard-link file forbidden (nlink=${targetStat.nlink}): ${relPath}`,
    };
  }

  let realTarget: string;
  try {
    realTarget = realpathSync(candidateResolved);
  } catch (err) {
    const code = errCode(err);
    return {
      ...baseFail,
      root: canonicalRoot,
      resolvedPath: candidateResolved,
      reason: `Unable to resolve target file: ${relPath} (${errCodeOrMessage(err)})`,
      ...(code !== undefined ? { code } : {}),
    };
  }
  if (!isInsideRoot(canonicalRoot, realTarget)) {
    return {
      ...baseFail,
      root: canonicalRoot,
      resolvedPath: candidateResolved,
      reason: `Target file resolves outside canonical root: ${relPath}`,
    };
  }

  return {
    ok: true,
    path: relPath,
    root: canonicalRoot,
    resolvedPath: candidateResolved,
    canonicalRoot,
    exists: true,
    stat: targetStat,
  };
}

export function checkConfinedDir(root: string, relPath: string): ConfinedDirResult {
  const baseFail = {
    ok: false as const,
    path: typeof relPath === "string" ? relPath : "",
    root: typeof root === "string" ? root : "",
    exists: false as const,
  };

  const rootRes = canonicalizeRoot(root);
  if (!rootRes.ok) {
    return {
      ...baseFail,
      root: rootRes.root,
      reason: rootRes.reason,
      ...(rootRes.code !== undefined ? { code: rootRes.code } : {}),
    };
  }
  const { canonicalRoot } = rootRes;
  const syntaxError = validateRelativePathSyntax(relPath);
  if (syntaxError) {
    return { ...baseFail, root: canonicalRoot, reason: syntaxError };
  }

  const segments = relPath.split("/");
  const candidateResolved = join(canonicalRoot, ...segments);
  if (!isInsideRoot(canonicalRoot, resolve(candidateResolved))) {
    return { ...baseFail, root: canonicalRoot, reason: `Resolved directory escapes canonical root: ${relPath}` };
  }

  let current = canonicalRoot;
  let lastStat: Stats | undefined;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg === undefined) {
      return { ...baseFail, root: canonicalRoot, reason: `Missing directory segment at index ${i}` };
    }
    current = join(current, seg);
    let st: Stats;
    try {
      st = lstatSync(current);
    } catch (err) {
      const code = errCode(err);
      if (code === "ENOENT") {
        return {
          ok: true,
          path: relPath,
          root: canonicalRoot,
          resolvedPath: candidateResolved,
          canonicalRoot,
          exists: false,
        };
      }
      return {
        ...baseFail,
        root: canonicalRoot,
        reason: `Unreadable directory component: ${segments.slice(0, i + 1).join("/")} (${errCodeOrMessage(err)})`,
        ...(code !== undefined ? { code } : {}),
      };
    }
    if (st.isSymbolicLink()) {
      return {
        ...baseFail,
        root: canonicalRoot,
        reason: `Symlink directory forbidden: ${segments.slice(0, i + 1).join("/")}`,
        code: "ELOOP",
      };
    }
    if (!st.isDirectory()) {
      return {
        ...baseFail,
        root: canonicalRoot,
        reason: `Non-directory component: ${segments.slice(0, i + 1).join("/")}`,
        code: "ENOTDIR",
      };
    }
    let realDir: string;
    try {
      realDir = realpathSync(current);
    } catch (err) {
      const code = errCode(err);
      return {
        ...baseFail,
        root: canonicalRoot,
        reason: `Unable to resolve directory: ${segments.slice(0, i + 1).join("/")} (${errCodeOrMessage(err)})`,
        ...(code !== undefined ? { code } : {}),
      };
    }
    if (!isInsideRoot(canonicalRoot, realDir)) {
      return {
        ...baseFail,
        root: canonicalRoot,
        reason: `Directory resolves outside canonical root: ${segments.slice(0, i + 1).join("/")}`,
      };
    }
    lastStat = st;
  }

  return {
    ok: true,
    path: relPath,
    root: canonicalRoot,
    resolvedPath: candidateResolved,
    canonicalRoot,
    exists: true,
    ...(lastStat !== undefined ? { stat: lastStat } : {}),
  };
}

function readFdBounded(fd: number, maxBytes: number): { ok: false; reason: string } | { ok: true; buffer: Buffer } {
  const chunks: Buffer[] = [];
  const chunkSize = Math.min(64 * 1024, maxBytes + 1);
  let total = 0;
  for (;;) {
    const remaining = maxBytes + 1 - total;
    const toRead = Math.min(chunkSize, remaining);
    const buf = Buffer.allocUnsafe(toRead);
    const bytesRead = readSync(fd, buf, 0, toRead, null);
    if (bytesRead === 0) break;
    total += bytesRead;
    if (total > maxBytes) {
      return { ok: false, reason: `File exceeds maximum allowed size (${maxBytes} bytes)` };
    }
    chunks.push(bytesRead === toRead ? buf : buf.subarray(0, bytesRead));
  }
  return { ok: true, buffer: chunks.length === 1 && chunks[0] ? chunks[0] : Buffer.concat(chunks, total) };
}

function openAndReadCheckedFile(
  filePath: string,
  expectedStat: Stats,
  label: string,
  maxBytes?: number,
  hooks?: ReadHooks,
): { ok: false; reason: string; code?: string } | { ok: true; buffer: Buffer; stat: Stats } {
  hooks?.beforeOpen?.();
  let fd: number;
  try {
    fd = openSync(filePath, READ_OPEN_FLAGS);
  } catch (err) {
    const code = errCode(err);
    return {
      ok: false,
      reason: `Unable to open ${label}: ${errCodeOrMessage(err)}`,
      ...(code !== undefined ? { code } : {}),
    };
  }
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile()) {
      return { ok: false, reason: `Non-regular file forbidden: ${label}` };
    }
    if (opened.nlink !== 1) {
      return { ok: false, reason: `Multi-hard-link file forbidden (nlink=${opened.nlink}): ${label}` };
    }
    if (opened.dev !== expectedStat.dev || opened.ino !== expectedStat.ino) {
      return { ok: false, reason: `File identity changed between check and open (dev/ino mismatch): ${label}` };
    }
    if (maxBytes !== undefined) {
      if (opened.size > maxBytes) {
        return { ok: false, reason: `File exceeds maximum allowed size (${maxBytes} bytes): ${label}` };
      }
      const bounded = readFdBounded(fd, maxBytes);
      if (!bounded.ok) {
        return { ok: false, reason: `${bounded.reason}: ${label}` };
      }
      return { ok: true, buffer: bounded.buffer, stat: opened };
    }
    return { ok: true, buffer: readFileSync(fd), stat: opened };
  } catch (err) {
    const code = errCode(err);
    return {
      ok: false,
      reason: `Unable to read ${label}: ${errCodeOrMessage(err)}`,
      ...(code !== undefined ? { code } : {}),
    };
  } finally {
    closeSync(fd);
  }
}

export function readConfinedFileBuffer(root: string, relPath: string, hooks?: ReadHooks): ReadFileBufferResult {
  const check = checkConfinedPath(root, relPath, "read");
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      ...(check.code !== undefined ? { code: check.code } : {}),
    };
  }
  if (!check.exists || !check.stat) {
    return { ok: false, reason: `Target file does not exist: ${relPath}`, code: "ENOENT" };
  }
  const readRes = openAndReadCheckedFile(check.resolvedPath, check.stat, relPath, undefined, hooks);
  if (!readRes.ok) {
    return readRes;
  }
  return {
    ok: true,
    buffer: readRes.buffer,
    stat: readRes.stat,
    resolvedPath: check.resolvedPath,
    canonicalRoot: check.canonicalRoot,
  };
}

export function readConfinedFileUtf8(root: string, relPath: string, hooks?: ReadHooks): ReadFileUtf8Result {
  const res = readConfinedFileBuffer(root, relPath, hooks);
  if (!res.ok) return res;
  return {
    ok: true,
    text: res.buffer.toString("utf8"),
    stat: res.stat,
    resolvedPath: res.resolvedPath,
    canonicalRoot: res.canonicalRoot,
  };
}

export function readRegularFileBuffer(filePath: string, maxBytes?: number, hooks?: ReadHooks): ReadRegularFileBufferResult {
  let st: Stats;
  try {
    st = lstatSync(filePath);
  } catch (err) {
    const code = errCode(err);
    return {
      ok: false,
      reason: `Unreadable input file: ${errCodeOrMessage(err)}`,
      ...(code !== undefined ? { code } : {}),
    };
  }
  if (st.isSymbolicLink()) {
    return { ok: false, reason: "Symlink input file forbidden", code: "ELOOP" };
  }
  if (!st.isFile()) {
    return { ok: false, reason: "Non-regular input file forbidden" };
  }
  if (st.nlink !== 1) {
    return { ok: false, reason: `Multi-hard-link input file forbidden (nlink=${st.nlink})` };
  }
  return openAndReadCheckedFile(filePath, st, filePath, maxBytes, hooks);
}

export function readRegularFileUtf8(filePath: string, maxBytes?: number, hooks?: ReadHooks): ReadRegularFileUtf8Result {
  const readRes = readRegularFileBuffer(filePath, maxBytes, hooks);
  if (!readRes.ok) {
    return readRes;
  }
  return {
    ok: true,
    text: readRes.buffer.toString("utf8"),
    stat: readRes.stat,
  };
}
