import type { NextRequest } from "next/server";
import { getSession, passwordRequired } from "@/lib/auth";

// The widget asks here whether to show itself, so the pages themselves stay static.
export async function GET(req: NextRequest) {
  const session = getSession(req);
  return Response.json(
    { signedIn: !!session, name: session?.name ?? null, passwordRequired: passwordRequired() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
