import { z } from "zod";
import { withSession } from "@/lib/auth";
import { addComment, adjust, discard, keep, publish, rollback, sendToDevelopers } from "@/lib/changes";
import { GitHubNotConnectedError } from "@/lib/github";

export const maxDuration = 300;

const textSchema = z.object({ text: z.string().trim().min(1).max(4000) });

export const POST = withSession<RouteContext<"/api/requests/[id]/[action]">>(async (req, session, ctx) => {
  const { id, action } = await ctx.params;
  const text = async () => {
    const parsed = textSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new Error("Please write something first");
    return parsed.data.text;
  };

  try {
    switch (action) {
      case "keep":
        return Response.json({ request: await keep(id) });
      case "publish":
        return Response.json({ request: await publish(id) });
      case "discard":
        await discard(id);
        return Response.json({ ok: true });
      case "adjust":
        await adjust(id, await text());
        return Response.json({ ok: true });
      case "rollback":
        await rollback(id, session.name);
        return Response.json({ ok: true });
      case "send":
        await sendToDevelopers(id);
        return Response.json({ ok: true });
      case "comment":
        return Response.json(await addComment(id, await text(), session.name));
      default:
        return Response.json({ error: "Unknown action" }, { status: 404 });
    }
  } catch (err) {
    if (err instanceof GitHubNotConnectedError) {
      return Response.json({ error: err.message, needsGitHub: true }, { status: 409 });
    }
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
});
