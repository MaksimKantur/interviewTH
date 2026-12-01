"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChatView, Draft, RequestView } from "@/lib/feedback-types";
import { AiStatus } from "./ai-status";
import { ChatPanel, chatFromView, emptyChat, type ChatState } from "./chat-panel";
import { api, ApiError, usePolling, useSessionState } from "./client";
import { captureScreenshot, describeElement, WIDGET_ATTR } from "./dom";
import { ElementPicker } from "./element-picker";
import { GitHubConnect } from "./github-connect";
import { LiveChange } from "./live-change";
import { RequestsList } from "./requests-list";
import { TextEditor } from "./text-editor";

type Mode = "closed" | "open" | "picking" | "text";
type Tab = "chat" | "requests";

// Changes that occupy the page. Publishing/unpublished ones are only shown in the tab that kept them.
const LIVE = ["queued", "working", "preview"];
const truncate = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Vitamir Editor. Shown only to signed-in team members (/admin). Lets them change the site by
 * describing what they want, editing text in place, or asking questions about how it works.
 */
export function FeedbackWidget() {
  const [name, setName] = useState<string | null>(null);
  const [inFrame, setInFrame] = useState(false);
  const [mode, setMode] = useSessionState<Mode>("vitamir.mode", "closed");
  const [tab, setTab] = useSessionState<Tab>("vitamir.tab", "chat");
  const [chat, setChatState] = useSessionState<ChatState>("vitamir.chat", emptyChat());
  const [activeId, setActiveId] = useSessionState<string | null>("vitamir.active", null);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ text: string; url?: string; needsGitHub?: boolean } | null>(null);
  const [requests, setRequests] = useState<RequestView[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [phone, setPhone] = useState(false);

  const setChat = useCallback((fn: (c: ChatState) => ChatState) => setChatState(fn), [setChatState]);

  useEffect(() => {
    // The phone preview loads the site in an iframe — don't show a second editor inside it.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- environment detection after mount
    setInFrame(window.self !== window.top);
    api<{ signedIn: boolean; name: string | null }>("/api/admin/session")
      .then((s) => setName(s.signedIn ? s.name : null))
      .catch(() => setName(null));
  }, []);

  const loadRequests = useCallback(() => {
    api<{ requests: RequestView[] }>("/api/requests")
      .then((d) => {
        setRequests(d.requests);
        setListError(null);
      })
      .catch((err: Error) => setListError(err.message));
  }, []);

  useEffect(() => {
    if (name) loadRequests();
  }, [name, loadRequests]);

  // Whatever is live on this machine right now (it may have been started in another tab).
  const live = requests?.find((r) => r.id === activeId) ?? requests?.find((r) => LIVE.includes(r.status)) ?? null;
  const isBusy = !!live && LIVE.includes(live.status);
  usePolling(loadRequests, isBusy ? 1500 : 15000, !!name && mode !== "closed");
  usePolling(loadRequests, 3000, !!name && mode === "closed" && isBusy);

  const onPick = useCallback(
    async (el: Element) => {
      setMode("open");
      setTab("chat");
      setCapturing(true);
      setChat((c) => ({ ...c, context: describeElement(el) }));
      setScreenshot(await captureScreenshot(el));
      setCapturing(false);
    },
    [setMode, setTab, setChat],
  );
  const onCancelPick = useCallback(() => setMode("open"), [setMode]);

  const submitDraft = async (draft: Draft, context = chat.context ?? describeElement(null), shot = screenshot, conversation = chat.messages) => {
    setSubmitting(true);
    setNotice(null);
    try {
      const chatId = conversation.length > 0 ? chat.chatId : null;
      const { request } = await api<{ request: RequestView }>("/api/requests", { draft, context, screenshot: shot, conversation, chatId });
      if (request.kind === "small") {
        setActiveId(request.id);
      } else {
        setNotice({ text: `Sent to the developers as issue #${request.issue?.number}.`, url: request.issue?.url });
      }
      setChatState(emptyChat(chat.mode));
      setScreenshot(null);
      loadRequests();
    } catch (err) {
      setNotice({ text: (err as Error).message, needsGitHub: err instanceof ApiError && err.needsGitHub });
    } finally {
      setSubmitting(false);
    }
  };

  const onTextSave = useCallback(
    async (el: HTMLElement, before: string, after: string) => {
      setMode("open");
      setTab("chat");
      const context = describeElement(el);
      const shot = await captureScreenshot(el);
      const draft: Draft = {
        size: "small",
        sizeReason: "A text change.",
        title: `Change text "${truncate(before)}" to "${truncate(after)}"`,
        description: `On page ${context.url}, Replace the text "${before}" with "${after}". Change only this text, keep everything else as it is.`,
        acceptanceCriteria: [`The page shows "${after}" where it used to say "${before}"`],
        subtasks: [],
      };
      void submitDraft(draft, context, shot, []);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- submitDraft reads fresh state each call
    [setMode, setTab],
  );

  if (!name || inFrame) return null;
  const widgetAttr = { [WIDGET_ATTR]: "" };

  if (mode === "picking") return <ElementPicker onPick={onPick} onCancel={onCancelPick} />;

  const showLive = live && (LIVE.includes(live.status) || live.id === activeId);

  return (
    <>
      {mode === "text" && <TextEditor onSave={onTextSave} onExit={() => setMode("open")} />}
      {phone && <PhonePreview onClose={() => setPhone(false)} />}

      {mode !== "open" ? (
        mode === "closed" && (
          <button
            {...widgetAttr}
            onClick={() => setMode("open")}
            className="fixed bottom-5 right-5 z-[2147483640] flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-3 text-sm font-medium text-white shadow-xl hover:bg-zinc-800"
          >
            <span aria-hidden>✎</span> {isBusy ? "Change in progress…" : "Suggest a change"}
          </button>
        )
      ) : (
        <div
          {...widgetAttr}
          className="fixed inset-x-3 bottom-3 z-[2147483640] flex max-h-[85vh] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[420px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5">
            <div className="flex gap-1 rounded-full bg-zinc-100 p-1 text-sm">
              {(["chat", "requests"] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 ${tab === t ? "bg-white shadow-sm" : "text-zinc-500"}`}>
                  {t === "chat" ? "Editor" : "Requests"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setMode("text")} title="Edit text right on the page" className="rounded-full px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-100">
                Aa
              </button>
              <button onClick={() => setPhone(true)} title="See the page on a phone" className="rounded-full px-2 py-1 text-sm hover:bg-zinc-100">
                📱
              </button>
              <button onClick={() => setMode("closed")} className="rounded-full px-2 py-1 text-zinc-400 hover:text-zinc-700" aria-label="Minimize">
                ✕
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-1.5 text-xs text-zinc-500">
            <span className="truncate">Signed in as {name}</span>
            <GitHubConnect compact onConnected={loadRequests} />
          </div>
          <AiStatusRow />

          {tab === "requests" ? (
            <div className="overflow-y-auto">
              <RequestsList
                requests={requests}
                error={listError}
                onChanged={loadRequests}
                onOpenChat={async (id) => {
                  const { chat: saved } = await api<{ chat: ChatView }>(`/api/chats/${id}`);
                  setChatState(chatFromView(saved));
                  setActiveId(null);
                  setTab("chat");
                }}
              />
            </div>
          ) : showLive ? (
            <div className="overflow-y-auto p-3">
              <LiveChange
                request={live}
                onChanged={loadRequests}
                onPhonePreview={() => setPhone(true)}
                onAdopt={() => setActiveId(live.id)}
                onDone={() => {
                  setActiveId(null);
                  loadRequests();
                }}
              />
            </div>
          ) : (
            <>
              {notice && (
                <div className="space-y-1 border-b border-zinc-100 bg-zinc-50 px-4 py-2 text-xs">
                  <p>
                    {notice.text}{" "}
                    {notice.url && (
                      <a href={notice.url} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                        Open →
                      </a>
                    )}
                  </p>
                  {notice.needsGitHub && <GitHubConnect onConnected={() => setNotice(null)} />}
                </div>
              )}
              <ChatPanel
                chat={chat}
                setChat={setChat}
                screenshot={screenshot}
                capturing={capturing}
                describeCurrent={() => describeElement(null)}
                onPick={() => setMode("picking")}
                onClearSelection={() => {
                  setChat((c) => ({ ...c, context: null }));
                  setScreenshot(null);
                }}
                onSubmit={(draft) => submitDraft(draft)}
                submitting={submitting}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}

function PhonePreview({ onClose }: { onClose: () => void }) {
  const [src] = useState(() => window.location.pathname + window.location.search);
  return (
    <div {...{ [WIDGET_ATTR]: "" }} className="fixed inset-0 z-[2147483641] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
        <div className="overflow-hidden rounded-[2.5rem] border-[10px] border-zinc-900 bg-white shadow-2xl">
          <iframe src={src} title="Phone preview" className="block h-[min(780px,75vh)] w-[390px] max-w-[85vw]" />
        </div>
        <button onClick={onClose} className="rounded-full bg-white px-4 py-2 text-sm shadow">
          Close phone view
        </button>
      </div>
    </div>
  );
}

/** "AI: Claude Pro · you@example.com", or sign-in instructions when Claude isn't logged in. */
function AiStatusRow() {
  return (
    <div className="text-xs text-zinc-500 [&>span]:block [&>span]:border-b [&>span]:border-zinc-100 [&>span]:px-4 [&>span]:py-1.5">
      <AiStatus />
    </div>
  );
}
