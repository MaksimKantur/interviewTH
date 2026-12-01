"use client";

import { useState } from "react";
import type { RequestStatus, RequestView } from "@/lib/feedback-types";
import { api, ApiError } from "./client";
import { GitHubConnect } from "./github-connect";

const STATUS: Record<RequestStatus, { label: string; className: string }> = {
  queued: { label: "Waiting", className: "bg-zinc-100 text-zinc-700" },
  working: { label: "AI working", className: "bg-amber-100 text-amber-800" },
  preview: { label: "On preview", className: "bg-sky-100 text-sky-800" },
  publishing: { label: "Sending to GitHub", className: "bg-amber-100 text-amber-800" },
  unpublished: { label: "Not on GitHub yet", className: "bg-amber-100 text-amber-800" },
  published: { label: "In review", className: "bg-sky-100 text-sky-800" },
  merged: { label: "Live", className: "bg-emerald-100 text-emerald-800" },
  discarded: { label: "Undone", className: "bg-zinc-100 text-zinc-500" },
  reverted: { label: "Rolled back", className: "bg-zinc-100 text-zinc-500" },
  failed: { label: "Failed", className: "bg-rose-100 text-rose-800" },
  needs_developer: { label: "Needs developer", className: "bg-violet-100 text-violet-800" },
  planned: { label: "Planned", className: "bg-violet-100 text-violet-800" },
  in_progress: { label: "In progress", className: "bg-amber-100 text-amber-800" },
  done: { label: "Done", className: "bg-emerald-100 text-emerald-800" },
  closed: { label: "Closed", className: "bg-zinc-100 text-zinc-500" },
};

/** "Requests": everything ever asked, with history, roll back and comments. */
export function RequestsList({
  requests,
  error,
  onChanged,
  onOpenChat,
}: {
  requests: RequestView[] | null;
  error: string | null;
  onChanged: () => void;
  onOpenChat: (chatId: string) => void;
}) {
  if (error) return <p className="p-4 text-sm text-rose-700">{error}</p>;
  if (!requests) return <p className="p-4 text-sm text-zinc-500">Loading…</p>;
  if (requests.length === 0) {
    return <p className="p-4 text-sm text-zinc-500">Nothing here yet. Your changes and requests will show up here.</p>;
  }
  return (
    <ul className="divide-y divide-zinc-100" data-testid="requests-list">
      {requests.map((r) => (
        <RequestItem key={r.id} r={r} onChanged={onChanged} onOpenChat={onOpenChat} />
      ))}
    </ul>
  );
}

function RequestItem({ r, onChanged, onOpenChat }: { r: RequestView; onChanged: () => void; onOpenChat: (chatId: string) => void }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; needsGitHub: boolean } | null>(null);
  const [confirmRollback, setConfirmRollback] = useState(false);

  const act = async (action: string, body: unknown = {}) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/requests/${r.id}/${action}`, body);
      if (action === "comment") setComment("");
      setConfirmRollback(false);
    } catch (err) {
      setError({ message: (err as Error).message, needsGitHub: err instanceof ApiError && err.needsGitHub });
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const canRollback = r.status === "published" || r.status === "merged" || r.status === "unpublished";
  const canComment = !!r.issue || r.status === "published";

  return (
    <li className="px-4 py-3">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-start justify-between gap-3 text-left">
        <span className="text-sm font-medium text-zinc-900">{r.title}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${STATUS[r.status].className}`}>{STATUS[r.status].label}</span>
      </button>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
        <span>{r.kind === "small" ? "Small change" : "Large task"}</span>
        <span>by {r.author}</span>
        <span>{new Date(r.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
        {r.subtasks && (
          <span>
            Subtasks: {r.subtasks.done} of {r.subtasks.total}
          </span>
        )}
        {r.pr && (
          <a href={r.pr.url} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
            PR #{r.pr.number}
          </a>
        )}
        {r.issue && (
          <a href={r.issue.url} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
            Issue #{r.issue.number}
          </a>
        )}
      </div>

      {open && (
        <div className="mt-2 space-y-2 text-sm">
          {r.summary && <p className="text-zinc-700">{r.summary}</p>}
          {r.error && <p className="text-xs text-amber-700">{r.error}</p>}
          {r.status === "unpublished" && <GitHubConnect onConnected={() => act("publish")} />}
          {r.chatId && (
            <button onClick={() => onOpenChat(r.chatId!)} className="text-xs text-sky-700 hover:underline">
              💬 Open the conversation
            </button>
          )}
          {r.files.length > 0 && <p className="text-xs text-zinc-400">Changed: {r.files.join(", ")}</p>}
          {r.comments.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-zinc-50 p-2 text-xs">
              {r.comments.map((c, i) => (
                <li key={i}>
                  <b>{c.author}:</b> {c.text}
                </li>
              ))}
            </ul>
          )}

          {canComment && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (comment.trim()) act("comment", { text: comment });
              }}
              className="flex gap-2"
            >
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={r.status === "published" ? "Ask for a tweak — the AI will update it" : "Add a comment for the developers"}
                className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-sm outline-none focus:border-zinc-400"
              />
              <button disabled={busy || !comment.trim()} className="rounded-xl bg-zinc-900 px-3 text-white disabled:opacity-40">
                Send
              </button>
            </form>
          )}

          <div className="flex flex-wrap gap-2">
            {canRollback &&
              (confirmRollback ? (
                <>
                  <button onClick={() => act("rollback")} disabled={busy} className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs text-white disabled:opacity-50">
                    Yes, put it back as it was
                  </button>
                  <button onClick={() => setConfirmRollback(false)} className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs">
                    Cancel
                  </button>
                </>
              ) : (
                <button onClick={() => setConfirmRollback(true)} className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs hover:bg-zinc-50">
                  ↩ Roll back
                </button>
              ))}
            {r.status === "unpublished" && (
              <button onClick={() => act("publish")} disabled={busy} className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs text-white disabled:opacity-50">
                {busy ? "Sending…" : "Send to GitHub"}
              </button>
            )}
            {r.status === "needs_developer" && !r.issue && (
              <button onClick={() => act("send")} disabled={busy} className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs text-white disabled:opacity-50">
                Send to developers
              </button>
            )}
          </div>
          {error && (
            <div className="space-y-1">
              <p className="text-xs text-rose-700">{error.message}</p>
              {error.needsGitHub && <GitHubConnect />}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
