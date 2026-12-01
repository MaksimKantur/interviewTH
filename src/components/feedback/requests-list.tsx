"use client";

import { useCallback, useEffect, useState } from "react";
import type { RequestStatus, RequestSummary } from "@/lib/feedback-types";

const STATUS: Record<RequestStatus, { label: string; className: string }> = {
  accepted: { label: "Accepted", className: "bg-zinc-100 text-zinc-700" },
  ai_working: { label: "AI working", className: "bg-amber-100 text-amber-800" },
  review: { label: "In review", className: "bg-sky-100 text-sky-800" },
  planned: { label: "Planned", className: "bg-violet-100 text-violet-800" },
  in_progress: { label: "In progress", className: "bg-amber-100 text-amber-800" },
  done: { label: "Done", className: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Declined", className: "bg-rose-100 text-rose-800" },
};

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ok"; items: RequestSummary[] };

async function fetchRequests(): Promise<ListState> {
  try {
    const res = await fetch("/api/feedback/list", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to load");
    return { kind: "ok", items: data.requests };
  } catch (err) {
    return { kind: "error", message: (err as Error).message };
  }
}

export function RequestsList() {
  const [state, setState] = useState<ListState>({ kind: "loading" });

  const load = useCallback(() => {
    fetchRequests().then(setState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchRequests().then((s) => !cancelled && setState(s));
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") {
    return <p className="p-4 text-sm text-zinc-500">Loading requests…</p>;
  }
  if (state.kind === "error") {
    return (
      <div className="p-4 text-sm">
        <p className="text-rose-700">{state.message}</p>
        <button onClick={load} className="mt-2 underline">
          Retry
        </button>
      </div>
    );
  }
  if (state.items.length === 0) {
    return <p className="p-4 text-sm text-zinc-500">No requests yet. A great time to suggest the first one!</p>;
  }

  return (
    <div className="flex flex-col">
      <div className="flex justify-end px-4 pt-2">
        <button onClick={() => { setState({ kind: "loading" }); load(); }} className="text-xs text-zinc-500 hover:text-zinc-800">
          ↻ Refresh
        </button>
      </div>
      <ul className="divide-y divide-zinc-100">
        {state.items.map((r) => (
          <li key={r.number} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <a href={r.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-zinc-900 hover:underline">
                {r.title}
              </a>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${STATUS[r.status].className}`}>
                {STATUS[r.status].label}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
              <span>#{r.number}</span>
              <span>{r.size === "small" ? "Small change" : "Large task"}</span>
              <span>{new Date(r.createdAt).toLocaleDateString("en-US")}</span>
              {r.progress && (
                <span>
                  Subtasks: {r.progress.done} of {r.progress.total}
                </span>
              )}
              {r.pullRequestUrl && (
                <a href={r.pullRequestUrl} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                  AI changes →
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
