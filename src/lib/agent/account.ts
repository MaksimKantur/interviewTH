import "server-only";
// Which Claude account the agent will use — read from the local Claude Code login.
// accountInfo() doesn't send a prompt, so this costs no tokens.
import { query } from "@anthropic-ai/claude-agent-sdk";
import { describeAccount, type ClaudeAccount } from "./claude-errors";
import { isFakeAgent } from "./fake";

let cache: { value: ClaudeAccount; at: number } | null = null;

async function* idle(): AsyncIterable<never> {
  await new Promise(() => {});
}

export async function claudeAccount(force = false): Promise<ClaudeAccount> {
  if (isFakeAgent()) return { signedIn: true, plan: "Fake agent (tests)", email: null };
  if (!force && cache && Date.now() - cache.at < 60_000) return cache.value;

  const q = query({ prompt: idle(), options: { cwd: process.cwd(), tools: [], settingSources: [], persistSession: false } });
  try {
    const value = describeAccount(await q.accountInfo());
    cache = { value, at: Date.now() };
    return value;
  } catch {
    return { signedIn: false, plan: null, email: null };
  } finally {
    q.close();
  }
}
