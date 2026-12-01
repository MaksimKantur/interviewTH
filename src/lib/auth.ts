import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { sessionSecret } from "./store";

export const SESSION_COOKIE = "vitamir_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type Session = { name: string; exp: number };

function sign(payload: string, secret = sessionSecret()) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Zero-config by default: without ADMIN_PASSWORD anyone who opens /admin can sign in with
 * just a name — fine for a local demo. Set ADMIN_PASSWORD for anything shared.
 */
export function passwordRequired() {
  return !!process.env.ADMIN_PASSWORD;
}

export function checkPassword(candidate: string | undefined) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return true;
  // Compare HMACs so the password length doesn't leak through timing.
  return safeEqual(sign(`pw:${candidate ?? ""}`), sign(`pw:${expected}`));
}

export function createSessionToken(name: string, now = Date.now(), secret?: string) {
  const session: Session = { name, exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function readSessionToken(token: string | undefined, now = Date.now(), secret?: string): Session | null {
  if (!token) return null;
  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length > 0) return null;
  if (!safeEqual(signature, sign(payload, secret))) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (typeof session.name !== "string" || !(session.exp > now / 1000)) return null;
    return session;
  } catch {
    return null;
  }
}

export function getSession(req: NextRequest) {
  return readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}

export function unauthorized() {
  return Response.json({ error: "Please sign in at /admin" }, { status: 401 });
}

/** Wraps a route handler so it only runs for signed-in editors. */
export function withSession<Ctx>(
  handler: (req: NextRequest, session: Session, ctx: Ctx) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: Ctx) => {
    const session = getSession(req);
    if (!session) return unauthorized();
    try {
      return await handler(req, session, ctx);
    } catch (err) {
      console.error(`[${req.method} ${req.nextUrl.pathname}]`, err);
      return Response.json({ error: (err as Error).message || "Something went wrong" }, { status: 500 });
    }
  };
}
