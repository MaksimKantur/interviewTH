// Path rules for the agent: what it may read and write. Pure functions — unit tested.
import path from "node:path";
import picomatch from "picomatch";
import { vitamirConfig } from "../../vitamir.config";

export type PathRules = {
  editablePaths: readonly string[];
  protectedPaths: readonly string[];
  secretPaths: readonly string[];
};

export const defaultRules: PathRules = vitamirConfig;

/** Repo-relative POSIX path, or null if `target` is outside `root`. */
export function toRepoPath(root: string, target: string): string | null {
  const abs = path.resolve(root, target);
  const rel = path.relative(root, abs);
  if (rel === "") return "";
  if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join("/");
}

const match = (patterns: readonly string[], p: string) =>
  patterns.length > 0 && picomatch(patterns as string[], { dot: true })(p);

export function isProtected(repoPath: string, rules: PathRules = defaultRules) {
  return match(rules.protectedPaths, repoPath);
}

export type PathVerdict = { ok: true; repoPath: string } | { ok: false; reason: string };

export function checkRead(root: string, target: string, rules: PathRules = defaultRules): PathVerdict {
  const repoPath = toRepoPath(root, target);
  if (repoPath === null) return { ok: false, reason: "Reading outside the project is not allowed." };
  if (repoPath !== "" && match(rules.secretPaths, repoPath)) {
    return { ok: false, reason: `${repoPath} may contain secrets and is off-limits.` };
  }
  return { ok: true, repoPath };
}

export function checkWrite(root: string, target: string, rules: PathRules = defaultRules): PathVerdict {
  const repoPath = toRepoPath(root, target);
  if (repoPath === null || repoPath === "") {
    return { ok: false, reason: "Writing outside the project is not allowed." };
  }
  if (match(rules.secretPaths, repoPath)) return { ok: false, reason: `${repoPath} is off-limits.` };
  if (isProtected(repoPath, rules)) {
    return {
      ok: false,
      reason: `${repoPath} is in a protected zone. Changes there must be done by a developer.`,
    };
  }
  if (!match(rules.editablePaths, repoPath)) {
    return { ok: false, reason: `${repoPath} is outside the editable area (${rules.editablePaths.join(", ")}).` };
  }
  return { ok: true, repoPath };
}
