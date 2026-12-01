import { describe, expect, it } from "vitest";
import { explainGitHubError } from "@/lib/github-errors";

const repo = "MaksimKantur/interviewTH";

describe("explainGitHubError", () => {
  it("explains the 404 that a stale token / wrong repo gives (the bug that was reported)", () => {
    const err = Object.assign(new Error("Not Found - https://docs.github.com/rest/issues/labels#create-a-label"), { status: 404 });
    const out = explainGitHubError(err, repo);
    expect(out.needsGitHub).toBe(true);
    expect(out.message).toContain(repo);
    expect(out.message).not.toContain("docs.github.com");
  });
  it("asks to reconnect on bad credentials", () => {
    expect(explainGitHubError(Object.assign(new Error("Bad credentials"), { status: 401 }), repo).message).toMatch(/Connect GitHub again/);
  });
  it("explains missing write access, from the API or from git push", () => {
    expect(explainGitHubError(Object.assign(new Error("Resource not accessible"), { status: 403 }), repo).message).toMatch(/write access/);
    const push = Object.assign(new Error("Command failed: git push"), { stderr: "remote: Permission to x/y.git denied to bob.\nfatal: unable to access" });
    expect(explainGitHubError(push, repo).message).toMatch(/write access/);
  });
  it("handles 'not connected', offline and conflicts", () => {
    expect(explainGitHubError(new Error("Connect GitHub first (button at the top of the editor)."), repo)).toEqual({
      message: expect.stringMatching(/isn.t connected/),
      needsGitHub: true,
    });
    expect(explainGitHubError(Object.assign(new Error("getaddrinfo ENOTFOUND api.github.com"), { code: "ENOTFOUND" }), repo).message).toMatch(/internet/);
    expect(explainGitHubError(new Error("The change conflicts with newer changes on GitHub."), repo).needsGitHub).toBe(false);
  });
});
