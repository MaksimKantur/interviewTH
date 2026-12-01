// Git plumbing for the editor. Builds PR branches with `git merge-tree` + `commit-tree`,
// so the working tree the dev server is running from is never checked out or switched.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { vitamirConfig } from "../../vitamir.config";

const exec = promisify(execFile);

export class GitConflictError extends Error {
  constructor(message = "The change conflicts with newer changes on GitHub.") {
    super(message);
  }
}

export type GitOptions = { cwd: string; env?: Record<string, string> };

export async function git(args: string[], { cwd, env }: GitOptions): Promise<string> {
  const { stdout } = await exec("git", args, {
    cwd,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...env },
    maxBuffer: 20 * 1024 * 1024,
  });
  return stdout.trim();
}

export function botEnv(bot: { name: string; email: string } = vitamirConfig.bot) {
  return {
    GIT_AUTHOR_NAME: bot.name,
    GIT_AUTHOR_EMAIL: bot.email,
    GIT_COMMITTER_NAME: bot.name,
    GIT_COMMITTER_EMAIL: bot.email,
  };
}

/** Passes the token as an HTTP header via env, so it never shows up in `ps` or the remote URL. */
export function tokenEnv(token: string | null): Record<string, string> {
  if (!token) return {};
  return {
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`,
  };
}

export function parseGitHubRemote(url: string): { owner: string; repo: string } | null {
  const m =
    /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/(?:[^@/]+@)?github\.com\/)([^/]+)\/(.+?)(?:\.git)?\/?$/.exec(
      url.trim(),
    );
  return m ? { owner: m[1], repo: m[2] } : null;
}

export async function originRepo(cwd: string) {
  const url = await git(["remote", "get-url", "origin"], { cwd }).catch(() => "");
  return parseGitHubRemote(url);
}

export const httpsUrl = (r: { owner: string; repo: string }) => `https://github.com/${r.owner}/${r.repo}.git`;

/** Commits exactly `files` (as they are in the working tree) on the current branch. */
export async function commitFiles(files: string[], message: string, opts: GitOptions) {
  await git(["add", "--", ...files], opts);
  await git(["commit", "--only", "--no-verify", "-m", message, "--", ...files], {
    ...opts,
    env: { ...botEnv(), ...opts.env },
  });
  return git(["rev-parse", "HEAD"], opts);
}

/** Fetches a remote branch into a private ref and returns its commit SHA. */
export async function fetchBranch(remoteUrl: string, branch: string, opts: GitOptions) {
  const ref = `refs/vitamir/remote/${branch}`;
  await git(["fetch", "--no-tags", "--quiet", remoteUrl, `+refs/heads/${branch}:${ref}`], opts);
  return git(["rev-parse", ref], opts);
}

async function mergeTree(base: string, ours: string, theirs: string, opts: GitOptions) {
  try {
    return (await git(["merge-tree", "--write-tree", `--merge-base=${base}`, ours, theirs], opts)).split("\n")[0];
  } catch {
    throw new GitConflictError();
  }
}

/** Cherry-picks `commit` onto `onto` without touching the working tree. Returns the new SHA. */
export async function pickOnto(commit: string, onto: string, message: string, opts: GitOptions) {
  const tree = await mergeTree(`${commit}^`, onto, commit, opts);
  return git(["commit-tree", tree, "-p", onto, "-m", message], { ...opts, env: { ...botEnv(), ...opts.env } });
}

/** Applies the inverse of `commit` onto `onto` without touching the working tree. */
export async function revertOnto(commit: string, onto: string, message: string, opts: GitOptions) {
  const tree = await mergeTree(commit, onto, `${commit}^`, opts);
  return git(["commit-tree", tree, "-p", onto, "-m", message], { ...opts, env: { ...botEnv(), ...opts.env } });
}

export async function pushCommit(remoteUrl: string, sha: string, branch: string, opts: GitOptions & { force?: boolean }) {
  await git(["push", "--quiet", remoteUrl, `${opts.force ? "+" : ""}${sha}:refs/heads/${branch}`], opts);
}

export async function deleteRemoteBranch(remoteUrl: string, branch: string, opts: GitOptions) {
  await git(["push", "--quiet", remoteUrl, `:refs/heads/${branch}`], opts).catch(() => undefined);
}

/** Reverts a local commit on the current branch (the live site goes back immediately). */
export async function revertLocal(commit: string, message: string, opts: GitOptions) {
  await git(["revert", "--no-commit", commit], opts);
  await git(["commit", "--no-verify", "-m", message], { ...opts, env: { ...botEnv(), ...opts.env } });
  return git(["rev-parse", "HEAD"], opts);
}
