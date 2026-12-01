import { withSession } from "@/lib/auth";
import { clientId, pendingDeviceFlow, resolveToken, storedLogin } from "@/lib/github-auth";
import { getRepo } from "@/lib/github";

export const GET = withSession(async () => {
  const auth = await resolveToken();
  const repo = await getRepo().catch(() => null);
  return Response.json(
    {
      connected: !!auth,
      source: auth?.source ?? null,
      login: auth?.source === "device-flow" ? storedLogin() : null,
      repo: repo ? `${repo.owner}/${repo.repo}` : null,
      canConnect: !!clientId(),
      pending: auth ? null : pendingDeviceFlow(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});
