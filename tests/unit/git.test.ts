// Runs the real git plumbing against throwaway repositories (a "local checkout" and a bare "GitHub").
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  commitFiles,
  fetchBranch,
  git,
  GitConflictError,
  parseGitHubRemote,
  pickOnto,
  pushCommit,
  revertLocal,
  revertOnto,
} from "@/lib/git";

let work: string;
let remote: string;
const sh = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const write = (p: string, c: string) => fs.writeFileSync(path.join(work, p), c);
const read = (p: string) => fs.readFileSync(path.join(work, p), "utf8");
const show = (ref: string, p: string) => sh(work, "show", `${ref}:${p}`);

beforeEach(() => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "vitamir-git-"));
  remote = path.join(base, "remote.git");
  work = path.join(base, "work");
  sh(base, "init", "--bare", "-b", "main", remote);
  sh(base, "init", "-b", "main", work);
  sh(work, "config", "user.name", "Dev");
  sh(work, "config", "user.email", "dev@example.com");
  write("header.tsx", "color: blue\n");
  write("footer.tsx", "© 2026\n");
  sh(work, "add", ".");
  sh(work, "commit", "-m", "init");
  sh(work, "push", "-q", remote, "main");
});

describe("parseGitHubRemote", () => {
  it.each([
    ["git@github.com:MaksimKantur/interviewTH.git", "MaksimKantur", "interviewTH"],
    ["https://github.com/MaksimKantur/interviewTH", "MaksimKantur", "interviewTH"],
    ["https://github.com/o/r.git", "o", "r"],
    ["ssh://git@github.com/o/my.repo.git", "o", "my.repo"],
    ["https://user:tok@github.com/o/r.git", "o", "r"],
  ])("parses %s", (url, owner, repo) => {
    expect(parseGitHubRemote(url)).toEqual({ owner, repo });
  });
  it("ignores other hosts", () => {
    expect(parseGitHubRemote("git@gitlab.com:o/r.git")).toBeNull();
  });
});

describe("commitFiles", () => {
  it("commits only the given files, as the bot", async () => {
    write("header.tsx", "color: green\n");
    write("footer.tsx", "© 2027 (developer WIP)\n");
    const sha = await commitFiles(["header.tsx"], "Make it green", { cwd: work });

    expect(sh(work, "log", "-1", "--format=%an <%ae>", sha)).toBe("Vitamir Editor <vitamir-editor@users.noreply.github.com>");
    expect(sh(work, "show", "--name-only", "--format=", sha)).toBe("header.tsx");
    expect(read("footer.tsx")).toContain("developer WIP"); // untouched and still uncommitted
    expect(sh(work, "status", "--porcelain")).toBe("M footer.tsx");
  });
});

describe("PR branches without checkout", () => {
  it("cherry-picks a local commit onto the remote branch and pushes it", async () => {
    // Someone else pushed to main in the meantime.
    const other = path.join(path.dirname(work), "other");
    sh(path.dirname(work), "clone", "-q", remote, other);
    fs.writeFileSync(path.join(other, "footer.tsx"), "© 2026 Vitamir\n");
    sh(other, "-c", "user.name=X", "-c", "user.email=x@x", "commit", "-qam", "footer");
    sh(other, "push", "-q", "origin", "main");

    write("header.tsx", "color: green\n");
    const local = await commitFiles(["header.tsx"], "Make it green", { cwd: work });
    const head = await fetchBranch(remote, "main", { cwd: work });
    const picked = await pickOnto(local, head, "Make it green", { cwd: work });
    await pushCommit(remote, picked, "vitamir/1-green", { cwd: work });

    const branch = await fetchBranch(remote, "vitamir/1-green", { cwd: work });
    expect(show(branch, "header.tsx")).toBe("color: green");
    expect(show(branch, "footer.tsx")).toBe("© 2026 Vitamir"); // based on the newest main
    expect(sh(work, "rev-parse", `${branch}^`)).toBe(head);
    expect(sh(work, "branch", "--show-current")).toBe("main"); // working tree never switched
  });

  it("reports conflicts instead of producing a broken branch", async () => {
    const other = path.join(path.dirname(work), "other");
    sh(path.dirname(work), "clone", "-q", remote, other);
    fs.writeFileSync(path.join(other, "header.tsx"), "color: red\n");
    sh(other, "-c", "user.name=X", "-c", "user.email=x@x", "commit", "-qam", "red");
    sh(other, "push", "-q", "origin", "main");

    write("header.tsx", "color: green\n");
    const local = await commitFiles(["header.tsx"], "green", { cwd: work });
    const head = await fetchBranch(remote, "main", { cwd: work });
    await expect(pickOnto(local, head, "green", { cwd: work })).rejects.toBeInstanceOf(GitConflictError);
  });

  it("builds a revert of a merged change on top of the remote branch", async () => {
    write("header.tsx", "color: green\n");
    const local = await commitFiles(["header.tsx"], "green", { cwd: work });
    sh(work, "push", "-q", remote, "main");
    const head = await fetchBranch(remote, "main", { cwd: work });
    const reverted = await revertOnto(local, head, "Revert green", { cwd: work });
    expect(show(reverted, "header.tsx")).toBe("color: blue");
  });
});

describe("revertLocal", () => {
  it("rolls the working tree back with a new bot commit", async () => {
    write("header.tsx", "color: green\n");
    const local = await commitFiles(["header.tsx"], "green", { cwd: work });
    const rev = await revertLocal(local, 'Revert "green"', { cwd: work });
    expect(read("header.tsx")).toBe("color: blue\n");
    expect(sh(work, "log", "-1", "--format=%an", rev)).toBe("Vitamir Editor");
    expect(await git(["rev-parse", "HEAD"], { cwd: work })).toBe(rev);
  });
});
