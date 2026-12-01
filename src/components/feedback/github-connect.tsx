"use client";

import { useCallback, useEffect, useState } from "react";
import { api, usePolling } from "./client";

type Code = { userCode: string; verificationUri: string };
type Status = {
  connected: boolean;
  source: string | null;
  login: string | null;
  repo: string | null;
  canConnect: boolean;
  pending: Code | null;
};

/** Small status chip + the "Connect GitHub" device-flow dialog. */
export function GitHubConnect({ compact = false, onConnected }: { compact?: boolean; onConnected?: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [flow, setFlow] = useState<Code | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    api<Status>("/api/github")
      .then((s) => {
        setStatus(s);
        if (s.pending) setFlow(s.pending); // a code is already waiting: show the same one again
      })
      .catch(() => setStatus(null));
  }, []);
  useEffect(load, [load]);

  // The server decides when to actually ask GitHub (it honours GitHub's rate rules),
  // so polling it often is fine and makes the "connected" moment feel instant.
  usePolling(
    async () => {
      const res = await api<{ status: string; error?: string }>("/api/github/poll", {}).catch(() => null);
      if (res?.status === "connected") {
        setFlow(null);
        load();
        onConnected?.();
      } else if (res?.status === "failed") {
        setFlow(null);
        setError(res.error ?? "Sign-in failed");
      }
    },
    3000,
    !!flow,
  );

  const start = async (fresh = false) => {
    setError(null);
    try {
      setFlow(await api<Code>("/api/github/connect", { fresh }));
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const cancel = async () => {
    setFlow(null);
    await api("/api/github/cancel", {}).catch(() => undefined);
  };

  if (!status) return null;

  if (status.connected) {
    return (
      <span className="truncate text-xs text-emerald-700" title={`Using ${status.source}`}>
        ● GitHub{status.login ? ` · ${status.login}` : ""}
        {!compact && status.repo ? ` → ${status.repo}` : ""}
      </span>
    );
  }

  if (flow) {
    return (
      <div className="w-full max-w-xs rounded-xl bg-zinc-900 p-3 text-xs text-white" data-testid="github-device-flow">
        <p>
          1. Open{" "}
          <a href={flow.verificationUri} target="_blank" rel="noreferrer" className="underline">
            {flow.verificationUri.replace("https://", "")}
          </a>
        </p>
        <p className="mt-1">
          2. Enter{" "}
          <button
            onClick={() => {
              void navigator.clipboard?.writeText(flow.userCode);
              setCopied(true);
            }}
            title="Copy"
            className="select-all rounded bg-white/10 px-1 font-mono text-sm tracking-widest hover:bg-white/20"
          >
            {flow.userCode}
          </button>
          {copied ? " (copied)" : ""}, then Continue → Authorize
        </p>
        <p className="mt-2 flex items-center gap-2 text-white/60">
          <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          Waiting for GitHub…
        </p>
        <div className="mt-2 flex gap-3 text-white/70">
          <button onClick={() => start(true)} className="underline hover:text-white">
            Get a new code
          </button>
          <button onClick={cancel} className="underline hover:text-white">
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        onClick={() => start()}
        disabled={!status.canConnect}
        title={status.canConnect ? undefined : "Set githubOAuthClientId in vitamir.config.ts"}
        className="rounded-full bg-zinc-900 px-3 py-1 text-xs text-white hover:bg-zinc-700 disabled:opacity-40"
      >
        Connect GitHub
      </button>
      {!status.canConnect && !compact && (
        <span className="text-xs text-zinc-500">A developer needs to set the GitHub app ID in vitamir.config.ts.</span>
      )}
      {error && <span className="text-xs text-rose-700">{error}</span>}
    </div>
  );
}
