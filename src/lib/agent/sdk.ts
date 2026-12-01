import "server-only";
// Thin wrapper around the Claude Agent SDK. Uses whatever Claude Code login exists on this
// machine (`claude` → /login), so no API key is needed. ANTHROPIC_API_KEY works too if set.
import { query, type HookCallbackMatcher, type Options, type SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import path from "node:path";
import { z } from "zod";
import { checkRead, checkWrite } from "../paths";
import { ClaudeError, friendlyClaudeError } from "./claude-errors";
import type { FileSnapshots } from "./snapshots";

export const READ_TOOLS = ["Read", "Glob", "Grep"];
export const WRITE_TOOLS = ["Edit", "Write"];
/** Harness tool the SDK uses to return `outputFormat` results — must never be blocked. */
const STRUCTURED_OUTPUT = "StructuredOutput";

const deny = (reason: string) => ({
  hookSpecificOutput: { hookEventName: "PreToolUse" as const, permissionDecision: "deny" as const, permissionDecisionReason: reason },
});

/**
 * Every tool call goes through this hook: reads stay inside the project and away from secrets,
 * writes only land in editable, non-protected files — and each file is snapshotted before its
 * first write so the change can be undone exactly.
 */
export function guardHooks(root: string, snapshots?: FileSnapshots): Partial<Record<"PreToolUse", HookCallbackMatcher[]>> {
  return {
    PreToolUse: [
      {
        hooks: [
          async (input) => {
            if (input.hook_event_name !== "PreToolUse") return {};
            if (input.tool_name === STRUCTURED_OUTPUT) return {};
            const toolInput = (input.tool_input ?? {}) as { file_path?: string; path?: string };
            const target = toolInput.file_path ?? toolInput.path;

            if (WRITE_TOOLS.includes(input.tool_name)) {
              if (!snapshots || !target) return deny("Editing is not available in this mode.");
              const verdict = checkWrite(root, target);
              if (!verdict.ok) return deny(verdict.reason);
              snapshots.record(verdict.repoPath);
              return {};
            }
            if (READ_TOOLS.includes(input.tool_name)) {
              if (!target) return {};
              const verdict = checkRead(root, target);
              return verdict.ok ? {} : deny(verdict.reason);
            }
            return deny(`The ${input.tool_name} tool is not available here.`);
          },
        ],
      },
    ],
  };
}

export type ImageInput = { mediaType: "image/jpeg" | "image/png" | "image/webp"; base64: string };

export function parseDataUrl(dataUrl: string | null): ImageInput | null {
  const m = dataUrl && /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  return m ? { mediaType: m[1] as ImageInput["mediaType"], base64: m[2] } : null;
}

async function* singleMessage(text: string, image: ImageInput | null): AsyncIterable<SDKUserMessage> {
  yield {
    type: "user",
    parent_tool_use_id: null,
    message: {
      role: "user",
      content: [
        ...(image ? [{ type: "image" as const, source: { type: "base64" as const, media_type: image.mediaType, data: image.base64 } }] : []),
        { type: "text" as const, text },
      ],
    },
  };
}

/** Human-readable progress line for a tool call, e.g. "Editing site-header.tsx". */
function describeTool(name: string, input: Record<string, unknown>) {
  const file = typeof input.file_path === "string" ? path.basename(input.file_path) : null;
  switch (name) {
    case "Read":
      return file ? `Reading ${file}` : "Reading the code";
    case "Edit":
    case "Write":
      return file ? `Editing ${file}` : "Editing";
    case "Glob":
    case "Grep":
      return "Searching the code";
    default:
      return null;
  }
}

/** JSON Schema for structured output. Claude Code rejects the draft-2020-12 `$schema` URI zod adds. */
export function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { $schema, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

export type RunResult<T> = { sessionId: string; output: T };

export async function runAgent<T>(p: {
  prompt: string;
  image?: ImageInput | null;
  systemPrompt: string;
  schema: z.ZodType<T>;
  tools: string[];
  root: string;
  snapshots?: FileSnapshots;
  resume?: string | null;
  model?: string;
  maxTurns?: number;
  onProgress?: (line: string) => void;
  signal?: AbortSignal;
}): Promise<RunResult<T>> {
  const abortController = new AbortController();
  p.signal?.addEventListener("abort", () => abortController.abort());

  const options: Options = {
    cwd: p.root,
    tools: p.tools,
    allowedTools: p.tools,
    permissionMode: "dontAsk",
    settingSources: [], // don't pick up the developer's own Claude settings or hooks
    systemPrompt: p.systemPrompt,
    hooks: guardHooks(p.root, p.snapshots),
    outputFormat: { type: "json_schema", schema: jsonSchema(p.schema) },
    maxTurns: p.maxTurns ?? 30,
    model: p.model,
    abortController,
    ...(p.resume ? { resume: p.resume } : {}),
  };

  let sessionId = p.resume ?? "";
  let apiError: string | null = null;
  try {
    const stream = query({ prompt: p.image ? singleMessage(p.prompt, p.image) : p.prompt, options });
    for await (const msg of stream) {
      if ("session_id" in msg && msg.session_id) sessionId = msg.session_id;
      if (msg.type === "assistant") {
        if (msg.error) apiError = msg.error;
        for (const block of msg.message.content) {
          if (block.type === "tool_use" && p.onProgress) {
            const line = describeTool(block.name, block.input as Record<string, unknown>);
            if (line) p.onProgress(line);
          }
        }
      }
      if (msg.type === "result") {
        if (msg.subtype !== "success") {
          throw new ClaudeError(`The AI couldn't finish (${msg.subtype.replace(/_/g, " ")}).`, msg.subtype);
        }
        if (msg.is_error) throw friendlyClaudeError(apiError, msg.result);
        const parsed = p.schema.safeParse(msg.structured_output);
        if (!parsed.success) {
          console.error("[vitamir] unexpected agent output", {
            issues: parsed.error.issues.slice(0, 5),
            structured: JSON.stringify(msg.structured_output)?.slice(0, 1000),
            result: msg.result?.slice(0, 500),
          });
          throw new ClaudeError("The AI answered in an unexpected format.");
        }
        return { sessionId, output: parsed.data };
      }
    }
  } catch (err) {
    if (err instanceof ClaudeError) throw err;
    throw friendlyClaudeError(apiError, (err as Error).message);
  }
  throw new Error("The AI stopped without answering.");
}
