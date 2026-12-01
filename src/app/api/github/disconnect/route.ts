import { withSession } from "@/lib/auth";
import { disconnect } from "@/lib/github-auth";

export const POST = withSession(async () => {
  disconnect();
  return Response.json({ ok: true });
});
