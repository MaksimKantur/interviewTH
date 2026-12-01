import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// chats.ts reads its data dir at import time, and uses the fake agent instead of Claude.
let chats: typeof import("@/lib/chats");
const context = { url: "/", title: "Home", viewport: "1280×800", element: null };

beforeAll(async () => {
  process.env.VITAMIR_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "vitamir-chats-"));
  process.env.VITAMIR_FAKE_AGENT = "1";
  chats = await import("@/lib/chats");
});

describe("chat history", () => {
  it("saves both sides and continues the same conversation", async () => {
    const first = await chats.sendMessage({ chatId: null, author: "Maria", mode: "change", message: "Make the button green", context, screenshot: null });
    expect(first.title).toBe("Make the button green");
    expect(first.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(first.draft).toBeNull(); // fake agent asks a question first

    const second = await chats.sendMessage({ chatId: first.id, author: "maria ", mode: "change", message: "Brighter", context, screenshot: null });
    expect(second.id).toBe(first.id);
    expect(second.messages).toHaveLength(4);
    expect(second.draft?.title).toMatch(/green/i); // the agent session was resumed, not restarted
  });

  it("shows each person only their own conversations", async () => {
    await chats.sendMessage({ chatId: null, author: "Alex", mode: "ask", message: "Where do prices come from?", context, screenshot: null });
    expect(chats.listChats("Alex").map((c) => c.title)).toEqual(["Where do prices come from?"]);
    expect(chats.listChats("Maria").every((c) => c.title !== "Where do prices come from?")).toBe(true);

    const alexChat = chats.listChats("Alex")[0];
    expect(() => chats.getChat(alexChat.id, "Maria")).toThrow(/not found/);
    await expect(chats.sendMessage({ chatId: alexChat.id, author: "Maria", mode: "ask", message: "hi", context, screenshot: null })).rejects.toThrow(/not found/);
    await expect(chats.deleteChat(alexChat.id, "Maria")).rejects.toThrow(/not found/);
  });

  it("marks conversations that became requests, and deletes", async () => {
    const chat = await chats.sendMessage({ chatId: null, author: "Sam", mode: "change", message: "x", context, screenshot: null });
    await chats.linkRequest(chat.id, "Sam", "req-1", {
      size: "small", sizeReason: "", title: "t", description: "", acceptanceCriteria: [], subtasks: [],
    });
    expect(chats.listChats("Sam")[0].sent).toBe(true);
    await chats.deleteChat(chat.id, "Sam");
    expect(chats.listChats("Sam")).toEqual([]);
  });

  it("makes short one-line titles", () => {
    expect(chats.titleFrom("  a\n\nb  ")).toBe("a b");
    expect(chats.titleFrom("y".repeat(100))).toHaveLength(60);
  });
});
