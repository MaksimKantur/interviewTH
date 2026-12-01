import { describe, expect, it } from "vitest";
import { describeAccount, friendlyClaudeError, SIGN_IN_HELP } from "@/lib/agent/claude-errors";

describe("friendlyClaudeError", () => {
  it("explains how to sign in when Claude Code isn't logged in", () => {
    expect(friendlyClaudeError("authentication_failed").message).toBe(SIGN_IN_HELP);
    // What the SDK actually throws without a login (captured from a real run):
    expect(friendlyClaudeError(null, "Claude Code returned an error result: Not logged in · Please run /login").message).toBe(SIGN_IN_HELP);
  });
  it("maps usage limits and outages", () => {
    expect(friendlyClaudeError("rate_limit").message).toMatch(/usage limit/);
    expect(friendlyClaudeError(null, "Claude AI usage limit reached").code).toBe("rate_limit");
    expect(friendlyClaudeError("overloaded").message).toMatch(/busy/);
  });
  it("keeps unknown errors short", () => {
    expect(friendlyClaudeError(null, "x".repeat(1000)).message.length).toBeLessThan(260);
  });
});

describe("describeAccount", () => {
  it("recognises a subscription login (real accountInfo shape)", () => {
    expect(describeAccount({ email: "a@b.c", subscriptionType: "Claude Pro", apiProvider: "firstParty" })).toEqual({
      signedIn: true,
      plan: "Claude Pro",
      email: "a@b.c",
    });
  });
  it("recognises 'not signed in' (real accountInfo shape)", () => {
    expect(describeAccount({ tokenSource: "none", apiProvider: "firstParty" }).signedIn).toBe(false);
  });
  it("recognises API keys and cloud providers", () => {
    expect(describeAccount({ apiKeySource: "ANTHROPIC_API_KEY", apiProvider: "firstParty" }).plan).toBe("API key");
    expect(describeAccount({ apiProvider: "bedrock" })).toMatchObject({ signedIn: true, plan: "bedrock" });
  });
});
