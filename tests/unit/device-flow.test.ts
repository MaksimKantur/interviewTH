// "Connect GitHub" (OAuth Device Flow). Reproduces the reported bug: after a `slow_down` the
// old code kept polling every 5 s, so GitHub answered slow_down forever — even after Authorize.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let auth: typeof import("@/lib/github-auth");
let tokenCalls = 0;
let tokenReplies: Record<string, unknown>[] = [];

beforeAll(async () => {
  process.env.VITAMIR_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "vitamir-device-"));
  auth = await import("@/lib/github-auth");
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  tokenCalls = 0;
  tokenReplies = [];
  auth.cancelDeviceFlow();
  vi.stubGlobal("fetch", async (url: string) => {
    const json = (body: unknown) => ({ json: async () => body });
    if (url.endsWith("/login/device/code")) {
      return json({ device_code: "dev", user_code: "ABCD-1234", verification_uri: "https://github.com/login/device", interval: 5, expires_in: 900 });
    }
    if (url.endsWith("/login/oauth/access_token")) {
      tokenCalls++;
      return json(tokenReplies.shift() ?? { error: "authorization_pending" });
    }
    if (url.endsWith("/user")) return json({ login: "maksim" });
    throw new Error(`unexpected fetch ${url}`);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const advance = (s: number) => vi.setSystemTime(Date.now() + s * 1000);

describe("device flow", () => {
  it("never polls GitHub faster than allowed, and backs off on slow_down", async () => {
    await auth.startDeviceFlow();
    expect(await auth.pollDeviceFlow()).toEqual({ status: "pending" });
    expect(tokenCalls).toBe(0); // too early: GitHub isn't even asked

    advance(5.1);
    tokenReplies.push({ error: "slow_down", interval: 10 });
    await auth.pollDeviceFlow();
    expect(tokenCalls).toBe(1);

    advance(6); // the old code polled here again and got slow_down forever
    await auth.pollDeviceFlow();
    expect(tokenCalls).toBe(1);

    advance(5); // now past the new 10 s interval; the person has clicked Authorize meanwhile
    tokenReplies.push({ access_token: "gho_secret" });
    expect(await auth.pollDeviceFlow()).toEqual({ status: "connected", login: "maksim" });
    expect(tokenCalls).toBe(2);
    expect(await auth.resolveToken()).toEqual({ token: "gho_secret", source: "device-flow" });
    auth.disconnect();
  });

  it("asks GitHub only once when several tabs poll at the same moment", async () => {
    await auth.startDeviceFlow();
    advance(6);
    const results = await Promise.all([auth.pollDeviceFlow(), auth.pollDeviceFlow(), auth.pollDeviceFlow()]);
    expect(results.every((r) => r.status === "pending")).toBe(true);
    expect(tokenCalls).toBe(1);
  });

  it("keeps the code on screen instead of silently replacing it", async () => {
    const a = await auth.startDeviceFlow();
    expect(await auth.startDeviceFlow()).toEqual(a);
    expect(auth.pendingDeviceFlow()).toEqual(a);
    auth.cancelDeviceFlow();
    expect(auth.pendingDeviceFlow()).toBeNull();
  });

  it("explains cancel and expiry", async () => {
    await auth.startDeviceFlow();
    advance(6);
    tokenReplies.push({ error: "access_denied" });
    expect(await auth.pollDeviceFlow()).toEqual({ status: "failed", error: "Sign-in was cancelled on GitHub." });

    await auth.startDeviceFlow();
    advance(901);
    expect(await auth.pollDeviceFlow()).toMatchObject({ status: "failed", error: expect.stringMatching(/expired/) });
  });
});
