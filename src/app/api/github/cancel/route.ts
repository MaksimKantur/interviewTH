import { withSession } from "@/lib/auth";
import { cancelDeviceFlow } from "@/lib/github-auth";

export const POST = withSession(async () => {
  cancelDeviceFlow();
  return Response.json({ ok: true });
});
