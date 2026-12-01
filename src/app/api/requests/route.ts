import { withSession } from "@/lib/auth";
import { listRequests, submit } from "@/lib/changes";
import { submitRequestSchema } from "@/lib/feedback-types";
import { GitHubNotConnectedError } from "@/lib/github";

export const maxDuration = 120;

export const GET = withSession(async () =>
  Response.json({ requests: await listRequests() }, { headers: { "Cache-Control": "no-store" } }),
);

export const POST = withSession(async (req, session) => {
  const parsed = submitRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  try {
    return Response.json({ request: await submit(parsed.data, session.name) });
  } catch (err) {
    if (err instanceof GitHubNotConnectedError) {
      return Response.json({ error: err.message, needsGitHub: true }, { status: 409 });
    }
    throw err;
  }
});
