import "server-only";
// GitHub access without anyone creating a token by hand:
//   1. GITHUB_TOKEN env var (if you have one, e.g. on a server)
//   2. the token from "Connect GitHub" (OAuth Device Flow), kept in .data/github.json
//   3. the GitHub CLI's login (`gh auth token`), if gh is installed and signed in
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { vitamirConfig } from "../../vitamir.config";
import { readJson, writeJson } from "./store";

const exec = promisify(execFile);
const STORE = "github.json";

type Stored = { token?: string; login?: string };
export type TokenSource = "env" | "device-flow" | "gh-cli";

let ghCliCache: { token: string | null; at: number } | null = null;
async function ghCliToken() {
  if (ghCliCache && Date.now() - ghCliCache.at < 60_000) return ghCliCache.token;
  const token = await exec("gh", ["auth", "token"], { timeout: 5000 })
    .then((r) => r.stdout.trim() || null)
    .catch(() => null);
  ghCliCache = { token, at: Date.now() };
  return token;
}

export async function resolveToken(): Promise<{ token: string; source: TokenSource } | null> {
  if (process.env.VITAMIR_DISABLE_GITHUB === "1") return null; // tests
  if (process.env.GITHUB_TOKEN) return { token: process.env.GITHUB_TOKEN, source: "env" };
  const stored = readJson<Stored>(STORE, {});
  if (stored.token) return { token: stored.token, source: "device-flow" };
  const gh = await ghCliToken();
  return gh ? { token: gh, source: "gh-cli" } : null;
}

export function clientId() {
  return vitamirConfig.githubOAuthClientId;
}

// ── Device Flow ──────────────────────────────────────────────────────────────
// RFC 8628: poll no faster than `interval`, and add 5 s every time GitHub says "slow_down".
// The server enforces this itself, however many tabs are polling — otherwise GitHub keeps
// answering slow_down forever, even after the person has clicked Authorize.

type Pending = {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  interval: number; // seconds
  expiresAt: number;
  nextPollAt: number;
  inFlight?: Promise<PollResult> | null;
};
const g = globalThis as unknown as { __vitamirDeviceFlow?: Pending | null };

async function postForm(url: string, body: Record<string, string>) {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  return (await res.json()) as Record<string, string | number | undefined>;
}

export type DeviceCode = { userCode: string; verificationUri: string };

/** The code currently waiting for approval, if any (so a reloaded page shows the same code). */
export function pendingDeviceFlow(): DeviceCode | null {
  const p = g.__vitamirDeviceFlow;
  if (!p?.userCode || Date.now() > p.expiresAt) return null;
  return { userCode: p.userCode, verificationUri: p.verificationUri };
}

export function cancelDeviceFlow() {
  g.__vitamirDeviceFlow = null;
}

export async function startDeviceFlow({ fresh = false } = {}): Promise<DeviceCode> {
  if (!clientId()) {
    throw new Error("GitHub OAuth App is not configured: set githubOAuthClientId in vitamir.config.ts.");
  }
  // Reuse the code already on screen instead of silently replacing it.
  const existing = pendingDeviceFlow();
  if (existing && !fresh) return existing;

  const data = await postForm("https://github.com/login/device/code", { client_id: clientId(), scope: "repo" });
  if (!data.device_code) throw new Error(String(data.error_description ?? data.error ?? "GitHub refused the request"));
  const interval = Number(data.interval ?? 5);
  g.__vitamirDeviceFlow = {
    deviceCode: String(data.device_code),
    userCode: String(data.user_code),
    verificationUri: String(data.verification_uri),
    interval,
    expiresAt: Date.now() + Number(data.expires_in ?? 900) * 1000,
    nextPollAt: Date.now() + interval * 1000,
  };
  return pendingDeviceFlow()!;
}

export type PollResult =
  | { status: "pending" }
  | { status: "connected"; login: string }
  | { status: "failed"; error: string };

export async function pollDeviceFlow(): Promise<PollResult> {
  const p = g.__vitamirDeviceFlow;
  if (!p) return { status: "failed", error: "No sign-in in progress." };
  if (Date.now() > p.expiresAt) {
    g.__vitamirDeviceFlow = null;
    return { status: "failed", error: "The code expired. Please get a new one." };
  }
  if (p.inFlight) return p.inFlight;
  if (Date.now() < (p.nextPollAt ?? 0)) return { status: "pending" };

  p.inFlight = (async (): Promise<PollResult> => {
    const data = await postForm("https://github.com/login/oauth/access_token", {
      client_id: clientId(),
      device_code: p.deviceCode,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    });
    if (data.error === "authorization_pending" || data.error === "slow_down") {
      if (data.error === "slow_down") p.interval = Number(data.interval) || p.interval + 5;
      p.nextPollAt = Date.now() + p.interval * 1000 + 500;
      return { status: "pending" };
    }
    g.__vitamirDeviceFlow = null;
    if (!data.access_token) {
      const error =
        data.error === "access_denied"
          ? "Sign-in was cancelled on GitHub."
          : data.error === "expired_token"
            ? "The code expired. Please get a new one."
            : String(data.error_description ?? data.error ?? "Sign-in failed");
      return { status: "failed", error };
    }
    const token = String(data.access_token);
    const user = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    }).then((r) => r.json() as Promise<{ login?: string }>);
    writeJson(STORE, { token, login: user.login } satisfies Stored);
    return { status: "connected", login: user.login ?? "unknown" };
  })();
  try {
    return await p.inFlight;
  } finally {
    p.inFlight = null;
  }
}

export function disconnect() {
  writeJson(STORE, {});
}

export function storedLogin() {
  return readJson<Stored>(STORE, {}).login ?? null;
}
