import "server-only";
// Tiny JSON-file store in .data/ (git-ignored). Good enough for a single-instance editor.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = process.env.VITAMIR_DATA_DIR || path.join(process.cwd(), ".data");

function file(name: string) {
  return path.join(DATA_DIR, name);
}

export function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(name: string, value: unknown, mode = 0o600) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${file(name)}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode });
  fs.renameSync(tmp, file(name)); // atomic replace
}

/** Serializes read-modify-write cycles within this process. */
const locks = new Map<string, Promise<unknown>>();
export async function updateJson<T>(name: string, fallback: T, fn: (value: T) => T | Promise<T>): Promise<T> {
  const prev = locks.get(name) ?? Promise.resolve();
  const next = prev.then(async () => {
    const updated = await fn(readJson(name, fallback));
    writeJson(name, updated);
    return updated;
  });
  locks.set(name, next.catch(() => undefined));
  return next;
}

/** Secret used to sign session cookies: env var, or generated once and kept in .data/. */
export function sessionSecret(): string {
  if (process.env.ADMIN_SESSION_SECRET) return process.env.ADMIN_SESSION_SECRET;
  const stored = readJson<{ secret?: string }>("session-secret.json", {});
  if (stored.secret) return stored.secret;
  const secret = randomBytes(32).toString("base64url");
  writeJson("session-secret.json", { secret });
  return secret;
}
