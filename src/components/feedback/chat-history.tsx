"use client";

import { useEffect, useState } from "react";
import type { ChatSummary } from "@/lib/feedback-types";
import { api } from "./client";

/** The person's past conversations; pick one to read or continue it. */
export function ChatHistory({ onOpen, onClose }: { onOpen: (id: string) => void; onClose: () => void }) {
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ chats: ChatSummary[] }>("/api/chats")
      .then((d) => setChats(d.chats))
      .catch((err: Error) => setError(err.message));
  }, []);

  const remove = async (id: string) => {
    setChats((list) => list?.filter((c) => c.id !== id) ?? null);
    await fetch(`/api/chats/${id}`, { method: "DELETE" }).catch(() => undefined);
  };

  return (
    <div className="flex min-h-48 flex-1 flex-col overflow-y-auto" data-testid="chat-history">
      <div className="flex items-center justify-between px-4 py-2 text-xs text-zinc-500">
        <span>Your conversations</span>
        <button onClick={onClose} className="hover:text-zinc-800">
          ← Back
        </button>
      </div>
      {error && <p className="px-4 text-sm text-rose-700">{error}</p>}
      {!chats && !error && <p className="px-4 text-sm text-zinc-500">Loading…</p>}
      {chats?.length === 0 && <p className="px-4 text-sm text-zinc-500">No conversations yet.</p>}
      <ul className="divide-y divide-zinc-100">
        {chats?.map((c) => (
          <li key={c.id} className="group flex items-start gap-2 px-4 py-2.5 hover:bg-zinc-50">
            <button onClick={() => onOpen(c.id)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm text-zinc-900">{c.title}</span>
              <span className="text-xs text-zinc-500">
                {c.mode === "ask" ? "Question" : "Change"} · {c.messageCount} messages ·{" "}
                {new Date(c.updatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                {c.sent && " · sent"}
              </span>
            </button>
            <button
              onClick={() => remove(c.id)}
              aria-label="Delete conversation"
              className="text-zinc-300 opacity-0 group-hover:opacity-100 hover:text-rose-600"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
