// Turns Claude Code / Agent SDK failures into messages a non-technical person can act on.

export const SIGN_IN_HELP =
  "Claude isn't signed in on this computer. Open a terminal, run `claude`, type /login, sign in, then try again.";

const BY_CODE: Record<string, string> = {
  authentication_failed: SIGN_IN_HELP,
  oauth_org_not_allowed: "This Claude account's organization doesn't allow this. Sign in to Claude with another account (`claude` → /login).",
  account_on_hold: "This Claude account is on hold. Check it at claude.ai.",
  verification_required: "Claude needs you to verify your account. Open claude.ai and follow the instructions.",
  billing_error: "There's a billing problem with this Claude account. Check it at claude.ai.",
  rate_limit: "This Claude account has reached its usage limit. Try again later.",
  overloaded: "Claude is very busy right now. Please try again in a minute.",
  server_error: "Claude had a hiccup. Please try again in a minute.",
};

export class ClaudeError extends Error {
  constructor(
    message: string,
    readonly code: string | null = null,
  ) {
    super(message);
  }
}

/** Best human message for an SDK error code and/or raw error text. */
export function friendlyClaudeError(code: string | null | undefined, raw?: string): ClaudeError {
  if (code && BY_CODE[code]) return new ClaudeError(BY_CODE[code], code);
  const text = raw ?? "";
  if (/not logged in|please run \/login|invalid api key|authentication/i.test(text)) {
    return new ClaudeError(SIGN_IN_HELP, "authentication_failed");
  }
  if (/usage limit|rate limit|limit reached/i.test(text)) return new ClaudeError(BY_CODE.rate_limit, "rate_limit");
  if (/overloaded/i.test(text)) return new ClaudeError(BY_CODE.overloaded, "overloaded");
  if (/ENOENT|spawn/i.test(text)) {
    return new ClaudeError("Couldn't start Claude Code. Try `npm install` again.", "spawn_failed");
  }
  return new ClaudeError(text ? `The AI ran into a problem: ${text.slice(0, 200)}` : "The AI ran into a problem.", code ?? null);
}

export type ClaudeAccount = {
  signedIn: boolean;
  /** e.g. "Claude Pro", "API key", "Amazon Bedrock" */
  plan: string | null;
  email: string | null;
};

/** Interprets the SDK's accountInfo(). */
export function describeAccount(info: {
  email?: string;
  subscriptionType?: string;
  tokenSource?: string;
  apiKeySource?: string;
  apiProvider?: string;
}): ClaudeAccount {
  if (info.apiProvider && info.apiProvider !== "firstParty") {
    return { signedIn: true, plan: info.apiProvider, email: null };
  }
  if (info.apiKeySource && info.apiKeySource !== "none") {
    return { signedIn: true, plan: "API key", email: info.email ?? null };
  }
  const signedIn = !!info.email || (!!info.tokenSource && info.tokenSource !== "none");
  return { signedIn, plan: signedIn ? (info.subscriptionType ?? "Claude account") : null, email: info.email ?? null };
}
