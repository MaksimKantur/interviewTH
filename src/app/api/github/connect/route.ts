import { withSession } from "@/lib/auth";
import { startDeviceFlow } from "@/lib/github-auth";

export const POST = withSession(async (req) => {
  const body = (await req.json().catch(() => ({}))) as { fresh?: boolean };
  return Response.json(await startDeviceFlow({ fresh: !!body.fresh }));
});
