import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { env } from "./env";

export const SESSION_COOKIE = "ceo_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function sign(payload: string) {
  return createHmac("sha256", env.sessionSecret())
    .update(payload)
    .digest("base64url");
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkPassword(candidate: string) {
  // Compare HMACs so the password length doesn't leak through timing.
  return safeEqual(sign(`pw:${candidate}`), sign(`pw:${env.adminPassword()}`));
}

export function createSessionToken() {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `admin.${expiresAt}`;
  return `${payload}.${sign(payload)}`;
}

export function isValidSessionToken(token: string | undefined) {
  if (!token) return false;
  const lastDot = token.lastIndexOf(".");
  if (lastDot < 0) return false;
  const payload = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  if (!safeEqual(signature, sign(payload))) return false;
  const expiresAt = Number(payload.split(".")[1]);
  return Number.isFinite(expiresAt) && expiresAt > Date.now() / 1000;
}

export function isAdminRequest(req: NextRequest) {
  return isValidSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}

export function unauthorized() {
  return Response.json({ error: "Please sign in at /admin" }, { status: 401 });
}
