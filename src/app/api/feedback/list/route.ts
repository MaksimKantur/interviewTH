import type { NextRequest } from "next/server";
import { isAdminRequest, unauthorized } from "@/lib/auth";
import { listRequests } from "@/lib/github";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return unauthorized();
  try {
    return Response.json(
      { requests: await listRequests() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[feedback/list]", err);
    return Response.json({ error: "Couldn't load requests from GitHub" }, { status: 502 });
  }
}
