"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Session = { signedIn: boolean; name: string | null; passwordRequired: boolean };

export function AdminLogin() {
  const [session, setSession] = useState<Session | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/admin/session", { cache: "no-store" })
      .then((r) => r.json())
      .then(setSession)
      .catch(() => setSession({ signedIn: false, name: null, passwordRequired: false }));
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, password: password || undefined }),
    });
    setPending(false);
    if (res.ok) {
      // Full reload so the widget in the layout picks up the new session.
      window.location.assign(new URL("/", window.location.origin));
    } else {
      setError((await res.json().catch(() => null))?.error ?? "Sign-in failed");
    }
  };

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.reload();
  };

  if (!session) return <div className="mt-8 h-32 animate-pulse rounded-2xl bg-card" />;

  if (session.signedIn) {
    return (
      <div className="mt-8 rounded-2xl bg-card p-6 ring-1 ring-black/5">
        <p>
          You’re signed in as <b>{session.name}</b>. Open any page and click “Suggest a change” in the bottom-right corner.
        </p>
        <div className="mt-4 flex gap-3">
          <Link href="/" className="rounded-full bg-brand px-5 py-2 text-white hover:bg-brand-dark">Go to home page</Link>
          <button onClick={logout} className="rounded-full px-5 py-2 ring-1 ring-black/15">Sign out</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={login} className="mt-8 space-y-3">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Your name"
        className="w-full rounded-xl bg-card px-4 py-3 ring-1 ring-black/10 outline-none focus:ring-brand"
      />
      {session.passwordRequired && (
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Team password"
          className="w-full rounded-xl bg-card px-4 py-3 ring-1 ring-black/10 outline-none focus:ring-brand"
        />
      )}
      {error && <p className="text-sm text-rose-700">{error}</p>}
      <button disabled={pending || !name.trim()} className="w-full rounded-xl bg-brand py-3 font-medium text-white hover:bg-brand-dark disabled:opacity-50">
        {pending ? "Signing in…" : "Sign in"}
      </button>
      {!session.passwordRequired && (
        <p className="text-xs text-muted">Demo mode: no password needed. Set ADMIN_PASSWORD to require one.</p>
      )}
    </form>
  );
}
