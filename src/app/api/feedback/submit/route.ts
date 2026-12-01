import type { NextRequest } from "next/server";
import { isAdminRequest, unauthorized } from "@/lib/auth";
import { createRequest } from "@/lib/github";
import { submitRequestSchema } from "@/lib/feedback-types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) return unauthorized();

  const parsed = submitRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { draft } = parsed.data;
  if (draft.size === "large" && draft.subtasks.length === 0) {
    // The CEO switched a small task to large — create one subtask from the description.
    draft.subtasks = [{ title: draft.title, description: draft.description }];
  }
  if (draft.size === "small") draft.subtasks = [];

  try {
    const result = await createRequest(parsed.data);
    return Response.json(result);
  } catch (err) {
    console.error("[feedback/submit]", err);
    return Response.json(
      { error: "Couldn't create the task on GitHub. Check the token settings." },
      { status: 502 },
    );
  }
}
