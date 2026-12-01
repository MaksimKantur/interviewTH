import { withSession } from "@/lib/auth";
import { claudeAccount } from "@/lib/agent/account";

export const GET = withSession(async (req) =>
  Response.json(await claudeAccount(req.nextUrl.searchParams.has("refresh")), { headers: { "Cache-Control": "no-store" } }),
);
