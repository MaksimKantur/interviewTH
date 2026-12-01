import type { NextRequest } from "next/server";
import { isAdminRequest, unauthorized } from "@/lib/auth";
import { runAssistantTurn } from "@/lib/ai";
import { chatRequestSchema } from "@/lib/feedback-types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) return unauthorized();

  const parsed = chatRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  try {
    const turn = await runAssistantTurn(parsed.data);
    return Response.json(turn);
  } catch (err) {
    console.error("[feedback/chat]", err);
    return Response.json(
      { error: "The AI assistant is unavailable right now. Please try again in a minute." },
      { status: 502 },
    );
  }
}
