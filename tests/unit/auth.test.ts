import { describe, expect, it } from "vitest";
import { createSessionToken, readSessionToken, SESSION_TTL_SECONDS } from "@/lib/auth";

const secret = "test-secret";

describe("session tokens", () => {
  it("round-trips the name", () => {
    const token = createSessionToken("Maria", Date.now(), secret);
    expect(readSessionToken(token, Date.now(), secret)?.name).toBe("Maria");
  });
  it("supports any characters in the name", () => {
    const token = createSessionToken("Мария «CEO».", Date.now(), secret);
    expect(readSessionToken(token, Date.now(), secret)?.name).toBe("Мария «CEO».");
  });
  it("rejects a token signed with another secret", () => {
    const token = createSessionToken("Maria", Date.now(), "other");
    expect(readSessionToken(token, Date.now(), secret)).toBeNull();
  });
  it("rejects a tampered payload", () => {
    const [, sig] = createSessionToken("Maria", Date.now(), secret).split(".");
    const forged = Buffer.from(JSON.stringify({ name: "Admin", exp: 9999999999 })).toString("base64url");
    expect(readSessionToken(`${forged}.${sig}`, Date.now(), secret)).toBeNull();
  });
  it("rejects expired tokens", () => {
    const issued = Date.now() - (SESSION_TTL_SECONDS + 10) * 1000;
    expect(readSessionToken(createSessionToken("Maria", issued, secret), Date.now(), secret)).toBeNull();
  });
  it("rejects garbage", () => {
    for (const t of [undefined, "", "abc", "a.b.c", "..."]) expect(readSessionToken(t, Date.now(), secret)).toBeNull();
  });
});
