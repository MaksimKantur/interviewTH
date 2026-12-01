"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage, ChatView, Draft, PageContext } from "@/lib/feedback-types";
import { ChatHistory } from "./chat-history";
import { api, useVoiceInput } from "./client";
import { MicButton } from "./mic-button";

export type ChatState = {
  mode: "change" | "ask";
  /** Saved conversation on the server (null until the first message). */
  chatId: string | null;
  messages: ChatMessage[];
  draft: Draft | null;
  context: PageContext | null;
};

export const chatFromView = (c: ChatView): ChatState => ({
  mode: c.mode,
  chatId: c.id,
  messages: c.messages,
  draft: c.draft,
  context: c.context,
});

export const emptyChat = (mode: ChatState["mode"] = "change"): ChatState => ({
  mode,
  chatId: null,
  messages: [],
  draft: null,
  context: null,
});

const GREETING: Record<ChatState["mode"], string> = {
  change: "Hi! What would you like to change on the site? Describe it in your own words — or point at the spot first.",
  ask: "Ask me anything about how the site works — I'll look at it and explain in plain words.",
};

const SUGGESTIONS = [
  "Change a price",
  "Rewrite this text",
  "Change a color",
  "Hide this block",
  "Add a new product",
];

export function ChatPanel({
  chat,
  setChat,
  screenshot,
  capturing,
  describeCurrent,
  onPick,
  onClearSelection,
  onSubmit,
  submitting,
}: {
  chat: ChatState;
  setChat: (fn: (c: ChatState) => ChatState) => void;
  screenshot: string | null;
  capturing: boolean;
  describeCurrent: () => PageContext;
  onPick: () => void;
  onClearSelection: () => void;
  onSubmit: (draft: Draft) => void;
  submitting: boolean;
}) {
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const voice = useVoiceInput((t) => setInput((v) => (v ? `${v} ${t}` : t)));

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [chat.messages, chat.draft, thinking]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || thinking) return;
    const context = chat.context ?? describeCurrent();
    setChat((c) => ({ ...c, context, messages: [...c.messages, { role: "user", content: message }] }));
    setInput("");
    setError(null);
    setThinking(true);
    try {
      const res = await api<{ chat: ChatView }>("/api/chat", {
        chatId: chat.chatId ?? null, // older saved state may not have it
        mode: chat.mode,
        message,
        context,
        screenshot,
      });
      setChat(() => chatFromView(res.chat));
    } catch (err) {
      setError((err as Error).message);
      setChat((c) => ({ ...c, messages: c.messages.slice(0, -1) }));
      setInput(message);
    } finally {
      setThinking(false);
    }
  };

  const openChat = async (id: string) => {
    setShowHistory(false);
    setError(null);
    try {
      const { chat: saved } = await api<{ chat: ChatView }>(`/api/chats/${id}`);
      setChat(() => chatFromView(saved));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const switchMode = (mode: ChatState["mode"]) => {
    if (mode !== chat.mode) setChat(() => ({ ...emptyChat(mode), context: chat.context }));
  };

  return (
    <>
      {/* Mode + selection */}
      <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-2 text-xs">
        <div className="flex rounded-full bg-zinc-100 p-0.5">
          {(["change", "ask"] as const).map((m) => (
            <button
              key={m}
              onClick={() => switchMode(m)}
              className={`rounded-full px-2.5 py-1 ${chat.mode === m ? "bg-white shadow-sm" : "text-zinc-500"}`}
            >
              {m === "change" ? "Change" : "Ask"}
            </button>
          ))}
        </div>
        <button onClick={() => setShowHistory((v) => !v)} title="Past conversations" className="text-zinc-500 hover:text-zinc-800">
          🕘 History
        </button>
        {chat.messages.length > 0 && (
          <button onClick={() => setChat(() => emptyChat(chat.mode))} title="Start a new conversation" className="text-zinc-500 hover:text-zinc-800">
            ＋ New
          </button>
        )}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {capturing ? (
            <span className="text-zinc-500">Taking a screenshot…</span>
          ) : chat.context?.element ? (
            <>
              {screenshot && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={screenshot} alt="Screenshot" className="h-8 w-12 rounded border border-zinc-200 object-cover" />
              )}
              <span className="min-w-0 truncate text-zinc-600">“{chat.context.element.text || chat.context.element.selector}”</span>
              <button onClick={onPick} className="shrink-0 text-sky-700 hover:underline">
                Change
              </button>
              <button onClick={onClearSelection} className="shrink-0 text-zinc-400 hover:text-zinc-700" aria-label="Clear selection">
                ✕
              </button>
            </>
          ) : (
            <button onClick={onPick} className="text-sky-700 hover:underline">
              ⌖ Point at the page
            </button>
          )}
        </div>
      </div>

      {showHistory ? (
        <ChatHistory onOpen={openChat} onClose={() => setShowHistory(false)} />
      ) : (
      <>
      {/* Conversation */}
      <div ref={scrollRef} className="flex min-h-48 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
        <div className="max-w-[85%] self-start rounded-2xl bg-zinc-100 px-3 py-2 text-sm">{GREETING[chat.mode]}</div>
        {chat.mode === "change" && chat.messages.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => setInput(`${s}: `)}
                className="rounded-full border border-zinc-200 px-2.5 py-1 text-xs text-zinc-600 hover:bg-zinc-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {chat.messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
              m.role === "user" ? "self-end bg-zinc-900 text-white" : "self-start bg-zinc-100"
            }`}
          >
            {m.content}
          </div>
        ))}
        {thinking && (
          <div className="self-start rounded-2xl bg-zinc-100 px-3 py-2 text-sm text-zinc-500">
            {chat.mode === "ask" ? "Looking it up…" : "Thinking…"}
          </div>
        )}
        {chat.draft && <DraftCard draft={chat.draft} onChange={(draft) => setChat((c) => ({ ...c, draft }))} />}
      </div>

      {error && <p className="px-4 pb-2 text-sm text-rose-700">{error}</p>}

      {/* Input */}
      <div className="border-t border-zinc-100 p-3">
        {chat.draft && (
          <button
            onClick={() => onSubmit(chat.draft!)}
            disabled={submitting || thinking}
            className="mb-2 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? "Sending…" : chat.draft.size === "small" ? "Looks good — do it" : "Looks good — send to developers"}
          </button>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={2}
            placeholder={
              chat.mode === "ask"
                ? "e.g. where does this price come from?"
                : chat.draft
                  ? "Anything to adjust?"
                  : "e.g. make the Subscribe button green"
            }
            className="flex-1 resize-none rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
          />
          <MicButton voice={voice} />
          <button type="submit" disabled={!input.trim() || thinking} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-40" aria-label="Send">
            ➤
          </button>
        </form>
      </div>
      </>
      )}
    </>
  );
}

function DraftCard({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">Plan</p>
      <p className="mt-1 font-medium">{draft.title}</p>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-white p-1 text-xs">
        {(["small", "large"] as const).map((size) => (
          <button
            key={size}
            onClick={() => onChange({ ...draft, size })}
            className={`rounded-lg px-2 py-1.5 text-left ${draft.size === size ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-50"}`}
          >
            <span className="block font-medium">{size === "small" ? "Small change" : "Large task"}</span>
            <span className={draft.size === size ? "text-zinc-300" : "text-zinc-400"}>
              {size === "small" ? "AI does it now, you preview" : "Goes to the developers"}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-zinc-500">{draft.sizeReason}</p>
      <button onClick={() => setExpanded((v) => !v)} className="mt-2 text-xs text-sky-700 hover:underline">
        {expanded ? "Hide details" : "Show what the developer will see"}
      </button>
      {expanded && (
        <div className="mt-2 space-y-2 text-xs text-zinc-700">
          <p className="whitespace-pre-wrap">{draft.description}</p>
          <ul className="list-disc pl-4">
            {draft.acceptanceCriteria.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
          {draft.size === "large" && draft.subtasks.length > 0 && (
            <ol className="list-decimal pl-4">
              {draft.subtasks.map((s, i) => (
                <li key={i}>{s.title}</li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
