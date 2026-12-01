import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type {
  ResponseInputItem,
  ResponseInputMessageContentList,
} from "openai/resources/responses/responses";
import {
  assistantTurnSchema,
  type AssistantTurn,
  type ChatMessage,
  type PageContext,
} from "./feedback-types";
import { env } from "./env";

let client: OpenAI | null = null;
function openai() {
  client ??= new OpenAI({ apiKey: env.openaiApiKey() });
  return client;
}

const SITE_MAP = `
The site is an online vitamin subscription shop (Next.js App Router, TypeScript, Tailwind CSS).
Pages and files:
- / — home page (src/app/page.tsx)
- /catalog — catalog (src/app/catalog/page.tsx)
- /products/[slug] — product page (src/app/products/[slug]/page.tsx)
- /plans — subscription plans (src/app/plans/page.tsx)
- /checkout — subscription checkout (src/app/checkout/page.tsx)
- header and footer — src/components/site-header.tsx, src/components/site-footer.tsx
- products, prices, plans — src/data/catalog.ts
- colors and fonts — src/app/globals.css
`.trim();

const INSTRUCTIONS = `
You are an assistant to the company's CEO, who is not technical.
The CEO wants to change the website. Your job is to turn their request into a clear task for a developer on GitHub.

${SITE_MAP}

How to talk to the CEO:
- Reply in the same language the CEO writes in. Keep it short, friendly and free of technical jargon.
- If the request is ambiguous (unclear what exactly, where, or how it should look or behave), ask ONE or TWO specific clarifying questions at a time, offering options where possible. In that case draft = null.
- Ask at most 3 rounds of questions. If the CEO says "just send it", build the draft from what you have.
- Once everything is clear, return a draft, and in reply briefly restate in plain words what will be done and ask the CEO to confirm or adjust it.
- If the CEO changes something after seeing the draft, update the draft.

How to pick the size (draft.size):
- "small" — a change a developer can do in an hour or two, touching 1–3 files with no new logic:
  copy, prices, colors, fonts, spacing, block order, images, links, hiding/showing a block, adding a product to the catalog.
- "large" — anything that needs new logic, new pages, integrations, data storage, payments, user accounts,
  changes to the subscription flow, analytics, or touches many places at once.
  For large, split the work into 2–6 subtasks, each an independent piece of work.
  For small, subtasks = [].
- In sizeReason explain the choice in one sentence, for the CEO, in the CEO's language.

How to write the task (ALWAYS in English, whatever language the CEO uses):
- title — short, imperative mood ("Make the subscribe button green").
- description — markdown for the developer: what it is now, what is needed, where (the page and, if known, the file from
  the site map or the data-edit hint), and any exact values (copy, prices, colors) exactly as the CEO stated them.
  If the CEO gave exact copy in another language, quote it verbatim.
- acceptanceCriteria — 2–5 verifiable "done when…" items.
- Do not invent requirements the CEO did not state.
`.trim();

function describeContext(ctx: PageContext) {
  const lines = [
    `Page: ${ctx.url} ("${ctx.title}"), viewport ${ctx.viewport}.`,
  ];
  if (ctx.element) {
    lines.push(
      `The CEO selected an element:`,
      `- CSS selector: ${ctx.element.selector}`,
      ctx.element.editHint
        ? `- Code location hint (data-edit): ${ctx.element.editHint}`
        : `- No code location hint`,
      `- Element text: "${ctx.element.text}"`,
      `- HTML (truncated): ${ctx.element.html}`,
    );
  } else {
    lines.push("No specific element selected — the request is about the page as a whole.");
  }
  return lines.join("\n");
}

export async function runAssistantTurn(params: {
  messages: ChatMessage[];
  context: PageContext;
  screenshot: string | null;
}): Promise<AssistantTurn> {
  const contextContent: ResponseInputMessageContentList = [
    { type: "input_text", text: describeContext(params.context) },
  ];
  if (params.screenshot) {
    contextContent.push({
      type: "input_image",
      image_url: params.screenshot,
      detail: "auto",
    });
  }

  const input: ResponseInputItem[] = [
    { role: "user", content: contextContent },
    ...params.messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  const response = await openai().responses.parse({
    model: env.openaiModel(),
    instructions: INSTRUCTIONS,
    input,
    text: { format: zodTextFormat(assistantTurnSchema, "assistant_turn") },
  });

  // Validate again with our own schema: exact types, and nothing malformed gets through.
  return assistantTurnSchema.parse(response.output_parsed);
}
