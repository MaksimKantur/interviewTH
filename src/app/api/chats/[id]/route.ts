import { withSession } from "@/lib/auth";
import { deleteChat, getChat } from "@/lib/chats";

type Ctx = RouteContext<"/api/chats/[id]">;

export const GET = withSession<Ctx>(async (_req, session, ctx) => {
  const { id } = await ctx.params;
  return Response.json({ chat: getChat(id, session.name) }, { headers: { "Cache-Control": "no-store" } });
});

export const DELETE = withSession<Ctx>(async (_req, session, ctx) => {
  const { id } = await ctx.params;
  await deleteChat(id, session.name);
  return Response.json({ ok: true });
});
