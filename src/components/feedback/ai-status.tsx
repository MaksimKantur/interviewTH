"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./client";

type Account = { signedIn: boolean; plan: string | null; email: string | null };

/**
 * Shows whose Claude account the AI uses — the Claude Code login on the computer running the
 * site — and explains how to sign in when there is none.
 */
export function AiStatus() {
  const [account, setAccount] = useState<Account | null>(null);
  const [checking, setChecking] = useState(false);

  const fetchAccount = useCallback(
    (refresh: boolean) =>
      api<Account>(`/api/ai${refresh ? "?refresh" : ""}`)
        .then(setAccount)
        .catch(() => setAccount(null)),
    [],
  );
  useEffect(() => {
    void fetchAccount(false);
  }, [fetchAccount]);
  const load = (refresh: boolean) => {
    setChecking(true);
    fetchAccount(refresh).finally(() => setChecking(false));
  };

  if (!account) return null;

  if (!account.signedIn) {
    return (
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900" data-testid="ai-signin">
        <p className="font-medium">Claude isn&rsquo;t signed in on this computer.</p>
        <p className="mt-0.5">
          Open a terminal, run <code className="rounded bg-amber-100 px-1">claude</code>, type{" "}
          <code className="rounded bg-amber-100 px-1">/login</code> and sign in. The AI uses that account — no keys needed.
        </p>
        <button onClick={() => load(true)} disabled={checking} className="mt-1 underline disabled:opacity-50">
          {checking ? "Checking…" : "I’ve signed in — check again"}
        </button>
      </div>
    );
  }

  return (
    <span className="truncate" title={account.email ?? undefined}>
      AI: {account.plan}
      {account.email ? ` · ${account.email}` : ""}
    </span>
  );
}
