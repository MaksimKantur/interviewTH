"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AssistantTurn, ChatMessage, Draft, PageContext } from "@/lib/feedback-types";
import { captureScreenshot, describeElement, WIDGET_ATTR } from "./dom";
import { ElementPicker } from "./element-picker";
import { RequestsList } from "./requests-list";

type Mode = "closed" | "picking" | "open";
type Tab = "new" | "list";
type Submitted = { number: number; url: string; size: Draft["size"] };

const GREETING: ChatMessage = {
  role: "assistant",
  content:
    "Hi! Describe what you'd like to change on the site, in your own words. " +
    "You can click \"Point at the page\" first and select the exact spot.",
};

/**
 * "Suggest a change" widget. Shown only after the CEO signs in at /admin.
 * Gathers the request in a chat with the AI and creates a task on GitHub.
 */
export function FeedbackWidget() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [mode, setMode] = useState<Mode>("closed");
  const [tab, setTab] = useState<Tab>("new");

  const [context, setContext] = useState<PageContext | null>(null);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<null | "thinking" | "capturing" | "sending">(null);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetch("/api/admin/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { isAdmin: boolean }) => setIsAdmin(d.isAdmin))
      .catch(() => setIsAdmin(false));
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, draft, busy]);

  const reset = () => {
    setContext(null);
    setScreenshot(null);
    setMessages([]);
    setDraft(null);
    setInput("");
    setError(null);
    setSubmitted(null);
  };

  const onPick = useCallback(async (el: Element) => {
    setMode("open");
    setTab("new");
    setBusy("capturing");
    setContext(describeElement(el));
    setScreenshot(await captureScreenshot(el));
    setBusy(null);
    inputRef.current?.focus();
  }, []);

  const onCancelPick = useCallback(() => setMode("open"), []);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    const ctx = context ?? describeElement(null);
    if (!context) setContext(ctx);

    const next: ChatMessage[] = [...messages, { role: "user", content: trimmed }];
    setMessages(next);
    setInput("");
    setError(null);
    setBusy("thinking");
    try {
      const res = await fetch("/api/feedback/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, context: ctx, screenshot }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      const turn = data as AssistantTurn;
      setMessages([...next, { role: "assistant", content: turn.reply }]);
      setDraft(turn.draft);
    } catch (err) {
      setError((err as Error).message);
      setMessages(messages); // roll back, and put the text back in the input
      setInput(trimmed);
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (!draft || !context || busy) return;
    setBusy("sending");
    setError(null);
    try {
      const res = await fetch("/api/feedback/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft, context, screenshot, conversation: messages }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setSubmitted({ number: data.number, url: data.url, size: draft.size });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!isAdmin) return null;

  const widgetAttr = { [WIDGET_ATTR]: "" };

  if (mode === "picking") {
    return <ElementPicker onPick={onPick} onCancel={onCancelPick} />;
  }

  if (mode === "closed") {
    return (
      <button
        {...widgetAttr}
        onClick={() => setMode("open")}
        className="fixed bottom-5 right-5 z-[2147483640] flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-3 text-sm font-medium text-white shadow-xl hover:bg-zinc-800"
      >
        <span aria-hidden>✎</span> Suggest a change
      </button>
    );
  }

  return (
    <div
      {...widgetAttr}
      className="fixed inset-x-3 bottom-3 z-[2147483640] flex max-h-[85vh] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[420px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
        <div className="flex gap-1 rounded-full bg-zinc-100 p-1 text-sm">
          {(["new", "list"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-full px-3 py-1 ${tab === t ? "bg-white shadow-sm" : "text-zinc-500"}`}
            >
              {t === "new" ? "New change" : "My requests"}
            </button>
          ))}
        </div>
        <button onClick={() => setMode("closed")} className="rounded-full p-1 text-zinc-400 hover:text-zinc-700" aria-label="Minimize">
          ✕
        </button>
      </div>

      {tab === "list" ? (
        <div className="overflow-y-auto">
          <RequestsList />
        </div>
      ) : submitted ? (
        <SuccessView submitted={submitted} onNew={reset} onList={() => setTab("list")} />
      ) : (
        <>
          {/* Selected element */}
          <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-2 text-xs">
            {busy === "capturing" ? (
              <span className="text-zinc-500">Taking a screenshot…</span>
            ) : context?.element ? (
              <>
                {screenshot && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={screenshot} alt="Screenshot" className="h-10 w-16 rounded border border-zinc-200 object-cover" />
                )}
                <span className="min-w-0 flex-1 truncate text-zinc-600">
                  Selected: “{context.element.text || context.element.selector}”
                </span>
                <button onClick={() => setMode("picking")} className="shrink-0 text-sky-700 hover:underline">
                  Change
                </button>
                <button
                  onClick={() => { setContext(null); setScreenshot(null); }}
                  className="shrink-0 text-zinc-400 hover:text-zinc-700"
                  aria-label="Clear selection"
                >
                  ✕
                </button>
              </>
            ) : (
              <button onClick={() => setMode("picking")} className="flex items-center gap-1.5 text-sky-700 hover:underline">
                <span aria-hidden>⌖</span> Point at the page
              </button>
            )}
          </div>

          {/* Conversation */}
          <div ref={scrollRef} className="flex min-h-48 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
            {[GREETING, ...messages].map((m, i) => (
              <div
                key={i}
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                  m.role === "user" ? "self-end bg-zinc-900 text-white" : "self-start bg-zinc-100"
                }`}
              >
                {m.content}
              </div>
            ))}
            {busy === "thinking" && <div className="self-start rounded-2xl bg-zinc-100 px-3 py-2 text-sm text-zinc-500">Thinking…</div>}
            {draft && <DraftCard draft={draft} onChange={setDraft} />}
          </div>

          {error && <p className="px-4 pb-2 text-sm text-rose-700">{error}</p>}

          {/* Input */}
          <div className="border-t border-zinc-100 p-3">
            {draft && (
              <button
                onClick={submit}
                disabled={!!busy}
                className="mb-2 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {busy === "sending" ? "Sending…" : "Looks good — send to developers"}
              </button>
            )}
            <form
              onSubmit={(e) => { e.preventDefault(); send(input); }}
              className="flex items-end gap-2"
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); }
                }}
                rows={2}
                placeholder={draft ? "Anything to adjust in the task?" : "e.g. make the \"Subscribe\" button green"}
                className="flex-1 resize-none rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
              <button
                type="submit"
                disabled={!input.trim() || !!busy}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-40"
              >
                ➤
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}

function DraftCard({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">Task draft</p>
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
              {size === "small" ? "AI will prepare it" : "Goes to the roadmap"}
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
          <div>
            <p className="font-medium">Done when:</p>
            <ul className="list-disc pl-4">
              {draft.acceptanceCriteria.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
          {draft.size === "large" && draft.subtasks.length > 0 && (
            <div>
              <p className="font-medium">Subtasks:</p>
              <ol className="list-decimal pl-4">
                {draft.subtasks.map((s, i) => <li key={i}>{s.title}</li>)}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SuccessView({ submitted, onNew, onList }: { submitted: Submitted; onNew: () => void; onList: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</div>
      <p className="font-medium">Request #{submitted.number} sent</p>
      <p className="text-sm text-zinc-600">
        {submitted.size === "small"
          ? "The AI is already starting on the changes. A developer will review and publish them. Track the status in the \"My requests\" tab."
          : "The large task has been added to the roadmap and split into subtasks. The developers will pick it up."}
      </p>
      <div className="mt-2 flex gap-2 text-sm">
        <a href={submitted.url} target="_blank" rel="noreferrer" className="rounded-xl border border-zinc-200 px-3 py-2 hover:bg-zinc-50">
          Open on GitHub
        </a>
        <button onClick={onList} className="rounded-xl border border-zinc-200 px-3 py-2 hover:bg-zinc-50">
          My requests
        </button>
        <button onClick={onNew} className="rounded-xl bg-zinc-900 px-3 py-2 text-white">
          New change
        </button>
      </div>
    </div>
  );
}
