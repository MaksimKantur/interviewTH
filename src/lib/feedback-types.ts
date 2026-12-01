// Shared types and schemas for the editor (used in both the browser and the server).
import { z } from "zod";

/** What the person selected on the page. */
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
  title: z.string().min(1).max(200),
  /** Task description for the developer (markdown, English). */
  description: z.string(),
  acceptanceCriteria: z.array(z.string()),
  /** For large tasks, a breakdown into subtasks; empty for small ones. */
  subtasks: z.array(z.object({ title: z.string(), description: z.string() })),
});
export type Draft = z.infer<typeof draftSchema>;

/** The AI's reply to the latest message. */
export const assistantTurnSchema = z.object({
  /** Plain-language text in the person's language: a question, an answer, or a draft summary. */
  reply: z.string(),
  /** null while clarification is needed (and always in "ask" mode). */
  draft: draftSchema.nullable(),
});
export type AssistantTurn = z.infer<typeof assistantTurnSchema>;

const screenshotSchema = z.string().max(4_000_000).nullable();

export const chatRequestSchema = z.object({
  /** Saved conversation to continue; null starts a new one. */
  chatId: z.string().max(100).nullable(),
  mode: z.enum(["change", "ask"]),
  message: z.string().min(1).max(4000),
  context: pageContextSchema,
  screenshot: screenshotSchema,
});

export const submitRequestSchema = z.object({
  draft: draftSchema,
  context: pageContextSchema,
  screenshot: screenshotSchema,
  conversation: z.array(chatMessageSchema).max(60),
  /** The saved conversation this request came from, if any. */
  chatId: z.string().max(100).nullable().optional(),
});
export type SubmitRequest = z.infer<typeof submitRequestSchema>;

export type RequestStatus =
  | "queued" // waiting for the previous live change to finish
  | "working" // the agent is editing the site
  | "preview" // changes are live on this machine, waiting for Keep / Undo / Adjust
  | "publishing" // committing, pushing, opening the PR
  | "unpublished" // kept and committed locally, but not on GitHub yet (see `error`)
  | "published" // PR open, waiting for a developer to merge
  | "merged" // live for everyone
  | "discarded" // undone before publishing
  | "reverted" // rolled back after publishing
  | "failed"
  | "needs_developer" // touches a protected area
  | "planned" // large task
  | "in_progress" // large task, some subtasks done
  | "done" // large task finished
  | "closed"; // closed on GitHub without being done

/** What the browser sees about a request. */
export type RequestView = {
  id: string;
  kind: "small" | "large";
  title: string;
  author: string;
  createdAt: string;
  status: RequestStatus;
  summary: string | null;
  error: string | null;
  progress: string[];
  files: string[];
  issue: { number: number; url: string } | null;
  pr: { number: number; url: string; branch: string } | null;
  subtasks: { done: number; total: number } | null;
  comments: { at: string; author: string; text: string }[];
  chatId: string | null;
};

/** A saved conversation with the assistant. */
export type ChatView = {
  id: string;
  mode: "change" | "ask";
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  draft: Draft | null;
  context: PageContext | null;
  requestIds: string[];
};
export type ChatSummary = Pick<ChatView, "id" | "mode" | "title" | "updatedAt"> & { messageCount: number; sent: boolean };
