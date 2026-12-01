import { describe, expect, it } from "vitest";
import { checkRead, checkWrite, toRepoPath } from "@/lib/paths";

const root = "/repo";

describe("toRepoPath", () => {
  it("normalizes paths inside the repo", () => {
    expect(toRepoPath(root, "/repo/src/app/page.tsx")).toBe("src/app/page.tsx");
    expect(toRepoPath(root, "src/../src/a.ts")).toBe("src/a.ts");
    expect(toRepoPath(root, "/repo")).toBe("");
  });
  it("rejects paths outside the repo", () => {
    expect(toRepoPath(root, "/etc/passwd")).toBeNull();
    expect(toRepoPath(root, "../other/file")).toBeNull();
    expect(toRepoPath(root, "/repo/../repo2/x")).toBeNull();
  });
  it("does not confuse files starting with dots with parent paths", () => {
    expect(toRepoPath(root, "/repo/..hidden")).toBe("..hidden");
  });
});

describe("checkWrite", () => {
  it("allows editable site files", () => {
    expect(checkWrite(root, "/repo/src/components/site-header.tsx")).toEqual({ ok: true, repoPath: "src/components/site-header.tsx" });
    expect(checkWrite(root, "/repo/src/data/catalog.ts").ok).toBe(true);
    expect(checkWrite(root, "/repo/public/logo.svg").ok).toBe(true);
  });
  it.each([
    "src/components/feedback/feedback-widget.tsx",
    "src/lib/auth.ts",
    "src/app/api/requests/route.ts",
    "src/app/admin/page.tsx",
    "src/app/checkout/checkout-form.tsx",
  ])("blocks protected zone %s", (p) => {
    const v = checkWrite(root, `/repo/${p}`);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/protected/);
  });
  it.each(["package.json", ".github/workflows/x.yml", "vitamir.config.ts", ".env.local", "next.config.ts"])("blocks %s", (p) => {
    expect(checkWrite(root, `/repo/${p}`).ok).toBe(false);
  });
  it("blocks writes outside the repo", () => {
    expect(checkWrite(root, "/tmp/evil.ts").ok).toBe(false);
  });
});

describe("checkRead", () => {
  it("allows reading code", () => {
    expect(checkRead(root, "/repo/src/lib/auth.ts").ok).toBe(true);
    expect(checkRead(root, "/repo").ok).toBe(true);
  });
  it.each([".env", ".env.local", ".data/github.json", "certs/key.pem"])("blocks secret %s", (p) => {
    expect(checkRead(root, `/repo/${p}`).ok).toBe(false);
  });
  it("blocks reading outside the repo", () => {
    expect(checkRead(root, "/home/someone/.ssh/id_rsa").ok).toBe(false);
  });
});
