// Shared types and schemas for the feedback widget (used in both the browser and the server).
import { z } from "zod";

/** What the CEO selected on the page. */
export const pageContextSchema = z.object({
  url: z.string().max(2000),
  title: z.string().max(300),
  viewport: z.string().max(40),
  element: z
    .object({
      selector: z.string().max(1000),
      text: z.string().max(500),
      html: z.string().max(3000),
      /** Hint from the data-edit attribute: which file/block this is in the code. */
      editHint: z.string().max(300).nullable(),
    })
    .nullable(),
});
export type PageContext = z.infer<typeof pageContextSchema>;

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(4000),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** Task draft the AI builds from the conversation. */
export const draftSchema = z.object({
  size: z.enum(["small", "large"]),
  sizeReason: z.string(),
  title: z.string(),
  /** Task description for the developer (markdown). */
  description: z.string(),
  acceptanceCriteria: z.array(z.string()),
  /** For large tasks, a breakdown into subtasks; empty for small ones. */
  subtasks: z.array(z.object({ title: z.string(), description: z.string() })),
});
export type Draft = z.infer<typeof draftSchema>;

/** The AI's reply to the CEO's latest message. */
export const assistantTurnSchema = z.object({
  /** Plain-language text for the CEO: a clarifying question or a draft summary. */
  reply: z.string(),
  /** null while clarification is needed; an object once the draft is ready to send. */
  draft: draftSchema.nullable(),
});
export type AssistantTurn = z.infer<typeof assistantTurnSchema>;

export const chatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1).max(40),
  context: pageContextSchema,
  /** Screenshot as data:image/jpeg;base64,... (optional). */
  screenshot: z.string().max(4_000_000).nullable(),
});

export const submitRequestSchema = z.object({
  draft: draftSchema,
  context: pageContextSchema,
  screenshot: z.string().max(4_000_000).nullable(),
  conversation: z.array(chatMessageSchema).max(40),
});
export type SubmitRequest = z.infer<typeof submitRequestSchema>;

export type RequestStatus =
  | "accepted" // accepted, waiting to be picked up
  | "ai_working" // AI is preparing changes
  | "review" // PR exists, waiting for developer review
  | "planned" // large task, planned
  | "in_progress" // large task, some subtasks done
  | "done"
  | "rejected";

export type RequestSummary = {
  number: number;
  title: string;
  url: string;
  size: "small" | "large";
  status: RequestStatus;
  createdAt: string;
  pullRequestUrl: string | null;
  progress: { done: number; total: number } | null;
};
