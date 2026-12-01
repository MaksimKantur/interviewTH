import type { NextRequest } from "next/server";
import { isAdminRequest } from "@/lib/auth";

// The widget asks here whether to show itself, so the pages themselves stay static.
export async function GET(req: NextRequest) {
  return Response.json(
    { isAdmin: isAdminRequest(req) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
