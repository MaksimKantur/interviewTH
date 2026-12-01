// The whole small-change lifecycle against a throwaway git repo, with the fake agent and no GitHub.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Draft } from "@/lib/feedback-types";

let changes: typeof import("@/lib/changes");
let repo: string;
const prevCwd = process.cwd();
const HEADER = "src/components/site-header.tsx";
const ORIGINAL = '<Link className="rounded-full bg-brand px-4 py-2">Subscribe</Link>\n';
const sh = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const header = () => fs.readFileSync(path.join(repo, HEADER), "utf8");

const draft: Draft = { size: "small", sizeReason: "", title: "Make the button green", description: "x", acceptanceCriteria: [], subtasks: [] };
const input = { draft, context: { url: "/", title: "Home", viewport: "1x1", element: null }, screenshot: null, conversation: [] };

async function until(id: string, ...statuses: string[]) {
  for (let i = 0; i < 100; i++) {
    const r = (await changes.listRequests()).find((x) => x.id === id)!;
    if (statuses.includes(r.status)) return r;
    await new Promise((res) => setTimeout(res, 50));
  }
  throw new Error(`timed out waiting for ${statuses.join("/")}`);
}

beforeAll(async () => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "vitamir-changes-"));
  fs.mkdirSync(path.join(repo, "src/components"), { recursive: true });
  fs.writeFileSync(path.join(repo, HEADER), ORIGINAL);
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  sh("-c", "user.name=Dev", "-c", "user.email=d@x", "commit", "-q", "--allow-empty", "-m", "empty");
  sh("add", ".");
  sh("-c", "user.name=Dev", "-c", "user.email=d@x", "commit", "-q", "-m", "init");
  process.chdir(repo);
  process.env.VITAMIR_DATA_DIR = path.join(repo, ".data");
  process.env.VITAMIR_FAKE_AGENT = "1";
  process.env.VITAMIR_DISABLE_GITHUB = "1";
  changes = await import("@/lib/changes");
});
afterAll(() => process.chdir(prevCwd));

describe("small change lifecycle without GitHub", () => {
  it("Keep saves locally, frees the editor, and explains that GitHub isn't connected", async () => {
    const { id } = await changes.submit(input, "Maria");
    await until(id, "preview");
    expect(header()).toContain("bg-emerald-500"); // live in the working tree

    const kept = await changes.keep(id);
    expect(kept.status).toBe("unpublished");
    expect(kept.error).toMatch(/isn.t connected/);
    expect(sh("log", "-1", "--format=%an|%s")).toBe("Vitamir Editor|Make the button green");
    expect(sh("status", "--porcelain", "--", HEADER)).toBe(""); // committed, nothing left dangling

    // The editor is free: the next change starts right away instead of waiting.
    const next = await changes.submit({ ...input, draft: { ...draft, title: "Second change" } }, "Maria");
    await until(next.id, "preview");
    await changes.discard(next.id);
    expect(header()).toContain("bg-emerald-500"); // undoing the 2nd change keeps the 1st
  });

  it("can't publish twice at once, and publishing again fails the same friendly way", async () => {
    const r = (await changes.listRequests()).find((x) => x.status === "unpublished")!;
    const again = await changes.publish(r.id);
    expect(again.status).toBe("unpublished");
    expect(again.error).toMatch(/Connect GitHub/);
  });

  it("rolls back a change that never reached GitHub", async () => {
    const r = (await changes.listRequests()).find((x) => x.status === "unpublished")!;
    await changes.rollback(r.id, "Maria");
    expect(header()).toBe(ORIGINAL);
    expect((await changes.listRequests()).find((x) => x.id === r.id)!.status).toBe("reverted");
    expect(sh("log", "-1", "--format=%an|%s")).toBe('Vitamir Editor|Revert "Make the button green"');
  });

  it("refuses Keep when there is nothing on preview", async () => {
    const r = (await changes.listRequests())[0];
    await expect(changes.keep(r.id)).rejects.toThrow(/right now/);
  });
});
