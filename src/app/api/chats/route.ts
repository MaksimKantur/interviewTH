import { withSession } from "@/lib/auth";
import { listChats } from "@/lib/chats";

export const GET = withSession(async (_req, session) =>
  Response.json({ chats: listChats(session.name) }, { headers: { "Cache-Control": "no-store" } }),
);
