"use client";

import { useState } from "react";
import type { RequestView } from "@/lib/feedback-types";
import { api, ApiError, useVoiceInput } from "./client";
import { GitHubConnect } from "./github-connect";
import { MicButton } from "./mic-button";

/** The card for the change being made: progress → live preview → Keep / Undo / Adjust → GitHub. */
export function LiveChange({
  request,
  onChanged,
  onPhonePreview,
  onDone,
  onAdopt,
}: {
  request: RequestView;
  onChanged: () => void;
  onPhonePreview: () => void;
  onDone: () => void;
  /** Called before any action, so this tab keeps showing the result (the change may come from another tab). */
  onAdopt: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; needsGitHub: boolean } | null>(null);
  const [feedback, setFeedback] = useState("");
  const voice = useVoiceInput((t) => setFeedback((f) => (f ? `${f} ${t}` : t)));

  const act = async (action: string, body: unknown = {}) => {
    onAdopt();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/requests/${request.id}/${action}`, body);
      if (action === "adjust") setFeedback("");
    } catch (err) {
      setError({ message: (err as Error).message, needsGitHub: err instanceof ApiError && err.needsGitHub });
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const s = request.status;
  const another = (
    <button onClick={onDone} className="block w-full rounded-xl bg-zinc-900 py-2 text-white">
      Make another change
    </button>
  );

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-3 text-sm shadow-sm" data-testid="live-change">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{request.title}</p>

      {(s === "queued" || s === "working") && (
        <div className="mt-2">
          <p className="flex items-center gap-2 font-medium">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900" />
            {s === "queued" ? "Waiting for the previous change to finish…" : "Making the change…"}
          </p>
          <ul className="mt-2 space-y-0.5 text-xs text-zinc-500">
            {request.progress.map((line, i) => (
              <li key={i}>· {line}</li>
            ))}
          </ul>
        </div>
      )}

      {s === "preview" && (
        <div className="mt-2 space-y-3">
          <p className="font-medium text-emerald-800">✨ It&rsquo;s live on this page — take a look.</p>
          {request.summary && <p className="text-zinc-700">{request.summary}</p>}
          {request.error && <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-800">{request.error}</p>}
          <button onClick={onPhonePreview} className="text-xs text-sky-700 hover:underline">
            📱 Check how it looks on a phone
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => act("keep")}
              disabled={busy}
              className="rounded-xl bg-emerald-600 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Keep it"}
            </button>
            <button onClick={() => act("discard")} disabled={busy} className="rounded-xl border border-zinc-200 py-2 hover:bg-zinc-50 disabled:opacity-50">
              Undo
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (feedback.trim()) act("adjust", { text: feedback });
            }}
            className="flex items-end gap-2"
          >
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={1}
              placeholder="Not quite? Say what to adjust…"
              className="flex-1 resize-none rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
            />
            <MicButton voice={voice} />
            <button disabled={busy || !feedback.trim()} className="rounded-xl bg-zinc-900 px-3 py-2 text-white disabled:opacity-40">
              Adjust
            </button>
          </form>
        </div>
      )}

      {s === "publishing" && (
        <div className="mt-2 space-y-2">
          <p className="font-medium text-emerald-800">✓ Saved</p>
          <p className="flex items-center gap-2 text-zinc-600">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900" />
            Sending it to GitHub…
          </p>
          {another}
        </div>
      )}

      {s === "unpublished" && (
        <div className="mt-2 space-y-2">
          <p className="font-medium text-emerald-800">✓ Saved on this computer</p>
          <p className="text-zinc-600">It isn&rsquo;t on GitHub yet, so the developers can&rsquo;t see it.</p>
          {request.error && <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-800">{request.error}</p>}
          <GitHubConnect onConnected={() => act("publish")} />
          <button
            onClick={() => act("publish")}
            disabled={busy}
            className="block w-full rounded-xl border border-zinc-200 py-2 hover:bg-zinc-50 disabled:opacity-50"
          >
            {busy ? "Sending…" : "Try sending to GitHub again"}
          </button>
          {another}
          <p className="text-xs text-zinc-500">You can also send it later from “Requests”.</p>
        </div>
      )}

      {(s === "published" || s === "merged") && (
        <div className="mt-2 space-y-2">
          <p className="font-medium text-emerald-800">✓ Sent to GitHub</p>
          <p className="text-zinc-600">A developer will check it and put it live for everyone. You can follow it in “Requests”.</p>
          {request.pr && (
            <a href={request.pr.url} target="_blank" rel="noreferrer" className="text-xs text-sky-700 hover:underline">
              View on GitHub →
            </a>
          )}
          {request.error && <p className="text-xs text-amber-700">{request.error}</p>}
          {another}
        </div>
      )}

      {s === "needs_developer" && (
        <div className="mt-2 space-y-2">
          <p className="font-medium">This one needs a developer.</p>
          {request.summary && <p className="text-zinc-600">{request.summary}</p>}
          {request.issue ? (
            <a href={request.issue.url} target="_blank" rel="noreferrer" className="text-xs text-sky-700 hover:underline">
              Sent to the developers →
            </a>
          ) : (
            <button onClick={() => act("send")} disabled={busy} className="rounded-xl bg-zinc-900 px-3 py-2 text-white disabled:opacity-50">
              Send to developers
            </button>
          )}
          <button onClick={onDone} className="block text-xs text-zinc-500 hover:text-zinc-800">
            Start over
          </button>
        </div>
      )}

      {s === "failed" && (
        <div className="mt-2 space-y-2">
          <p className="font-medium text-rose-700">Something went wrong.</p>
          {request.error && <p className="text-xs text-zinc-600">{request.error}</p>}
          <button onClick={onDone} className="rounded-xl border border-zinc-200 px-3 py-2">
            Start over
          </button>
        </div>
      )}

      {s === "discarded" && (
        <div className="mt-2 space-y-2">
          <p className="font-medium">Undone — everything is back as it was.</p>
          {another}
        </div>
      )}

      {error && (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-rose-700">{error.message}</p>
          {error.needsGitHub && <GitHubConnect onConnected={() => setError(null)} />}
        </div>
      )}
    </div>
  );
}
