import { withSession } from "@/lib/auth";
import { sendMessage } from "@/lib/chats";
import { chatRequestSchema } from "@/lib/feedback-types";

export const maxDuration = 300;

export const POST = withSession(async (req, session) => {
  const parsed = chatRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  return Response.json({ chat: await sendMessage({ ...parsed.data, author: session.name }) });
});
