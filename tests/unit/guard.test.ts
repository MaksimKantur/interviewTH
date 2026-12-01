// The PreToolUse hook is the safety net between the agent and the file system.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { guardHooks } from "@/lib/agent/sdk";
import { FileSnapshots } from "@/lib/agent/snapshots";

let root: string;
let snaps: FileSnapshots;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "vitamir-guard-"));
  fs.mkdirSync(path.join(root, "src/components"), { recursive: true });
  fs.writeFileSync(path.join(root, "src/components/site-header.tsx"), "header");
  snaps = new FileSnapshots(root, path.join(root, ".data/snap.json"));
});

async function decide(tool: string, input: Record<string, unknown>, withSnapshots = true) {
  const hook = guardHooks(root, withSnapshots ? snaps : undefined).PreToolUse![0].hooks[0];
  const out = (await hook(
    { hook_event_name: "PreToolUse", tool_name: tool, tool_input: input, tool_use_id: "t" } as never,
    "t",
    { signal: new AbortController().signal },
  )) as { hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string } };
  return out.hookSpecificOutput?.permissionDecision ?? "pass";
}

describe("guardHooks", () => {
  it("lets the agent edit site files and snapshots them first", async () => {
    expect(await decide("Edit", { file_path: path.join(root, "src/components/site-header.tsx") })).toBe("pass");
    expect(snaps.files()).toEqual(["src/components/site-header.tsx"]);
  });
  it("blocks edits in protected zones", async () => {
    expect(await decide("Write", { file_path: path.join(root, "src/lib/auth.ts") })).toBe("deny");
    expect(await decide("Edit", { file_path: path.join(root, "src/components/feedback/feedback-widget.tsx") })).toBe("deny");
    expect(snaps.files()).toEqual([]);
  });
  it("blocks all edits in read-only (chat) mode", async () => {
    expect(await decide("Edit", { file_path: path.join(root, "src/components/site-header.tsx") }, false)).toBe("deny");
  });
  it("blocks reading secrets and files outside the project", async () => {
    expect(await decide("Read", { file_path: path.join(root, ".env.local") })).toBe("deny");
    expect(await decide("Read", { file_path: "/etc/passwd" })).toBe("deny");
    expect(await decide("Grep", { pattern: "x", path: os.homedir() })).toBe("deny");
    expect(await decide("Read", { file_path: path.join(root, "src/components/site-header.tsx") })).toBe("pass");
  });
  it("blocks tools it doesn't know, like Bash", async () => {
    expect(await decide("Bash", { command: "rm -rf /" })).toBe("deny");
  });
  it("never blocks the SDK's own structured-output tool", async () => {
    expect(await decide("StructuredOutput", { reply: "hi", draft: null }, false)).toBe("pass");
  });
});

describe("jsonSchema", () => {
  it("drops the $schema URI that Claude Code's validator rejects", async () => {
    const { jsonSchema } = await import("@/lib/agent/sdk");
    const { assistantTurnSchema } = await import("@/lib/feedback-types");
    const { editResultSchema } = await import("@/lib/agent/editor");
    for (const s of [assistantTurnSchema, editResultSchema]) {
      const out = jsonSchema(s);
      expect(out).not.toHaveProperty("$schema");
      expect(out.type).toBe("object");
    }
  });
});
