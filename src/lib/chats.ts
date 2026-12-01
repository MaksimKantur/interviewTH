import "server-only";
// Saved conversations, one list per person (by sign-in name), kept in .data/chats.json.
// The Claude session id is stored too, so an old conversation can be continued with full context.
import { randomUUID } from "node:crypto";
import { chatTurn } from "./agent/chat";
import type { ChatSummary, ChatView, Draft, PageContext } from "./feedback-types";
import { readJson, updateJson } from "./store";

const STORE = "chats.json";

type ChatRecord = ChatView & { author: string; sessionId: string | null };

const sameAuthor = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const all = () => readJson<ChatRecord[]>(STORE, []);

function toView({ author: _a, sessionId: _s, ...view }: ChatRecord): ChatView {
  void _a;
  void _s;
  return view;
}

export function titleFrom(message: string) {
  const oneLine = message.replace(/\s+/g, " ").trim();
  return oneLine.length > 60 ? `${oneLine.slice(0, 59)}…` : oneLine;
}

export function listChats(author: string): ChatSummary[] {
  return all()
    .filter((c) => sameAuthor(c.author, author))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((c) => ({
      id: c.id,
      mode: c.mode,
      title: c.title,
      updatedAt: c.updatedAt,
      messageCount: c.messages.length,
      sent: c.requestIds.length > 0,
    }));
}

function own(id: string, author: string) {
  const chat = all().find((c) => c.id === id);
  if (!chat || !sameAuthor(chat.author, author)) throw new Error("Conversation not found");
  return chat;
}

export function getChat(id: string, author: string): ChatView {
  return toView(own(id, author));
}

export async function deleteChat(id: string, author: string) {
  own(id, author);
  await updateJson<ChatRecord[]>(STORE, [], (list) => list.filter((c) => c.id !== id));
}

/** Sends a message in a conversation (creating it if needed) and saves both sides. */
export async function sendMessage(p: {
  chatId: string | null;
  author: string;
  mode: "change" | "ask";
  message: string;
  context: PageContext;
  screenshot: string | null;
}): Promise<ChatView> {
  const existing = p.chatId ? own(p.chatId, p.author) : null;
  const now = new Date().toISOString();
  const chat: ChatRecord = existing ?? {
    id: randomUUID(),
    author: p.author,
    mode: p.mode,
    title: titleFrom(p.message),
    createdAt: now,
    updatedAt: now,
    messages: [],
    draft: null,
    context: null,
    requestIds: [],
    sessionId: null,
  };

  const { sessionId, turn } = await chatTurn({
    sessionId: chat.sessionId,
    mode: chat.mode,
    message: p.message,
    context: p.context,
    screenshot: p.screenshot,
  });

  const saved: ChatRecord = {
    ...chat,
    sessionId,
    context: p.context,
    draft: turn.draft,
    updatedAt: new Date().toISOString(),
    messages: [...chat.messages, { role: "user", content: p.message }, { role: "assistant", content: turn.reply }],
  };
  await updateJson<ChatRecord[]>(STORE, [], (list) =>
    existing ? list.map((c) => (c.id === saved.id ? saved : c)) : [...list, saved],
  );
  return toView(saved);
}

/** Remembers which request a conversation turned into (and the final draft as sent). */
export async function linkRequest(chatId: string, author: string, requestId: string, draft: Draft) {
  own(chatId, author);
  await updateJson<ChatRecord[]>(STORE, [], (list) =>
    list.map((c) => (c.id === chatId ? { ...c, draft, requestIds: [...c.requestIds, requestId] } : c)),
  );
}
