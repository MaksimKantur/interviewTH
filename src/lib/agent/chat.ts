import "server-only";
// The conversation side: understands what the person wants (or answers a question about the
// site), reading the real code with read-only tools.
import { vitamirConfig } from "../../../vitamir.config";
import { assistantTurnSchema, type AssistantTurn, type PageContext } from "../feedback-types";
import { parseDataUrl, READ_TOOLS, runAgent } from "./sdk";
import { fakeChatTurn, isFakeAgent } from "./fake";

const COMMON = `
You are Vitamir Editor, an assistant that lets non-technical employees change the company website
(a vitamin subscription shop built with Next.js App Router, TypeScript and Tailwind CSS).
You can read the site's source code with the Read, Glob and Grep tools. Use them: look at the
actual code before answering, so your answers and drafts are grounded in what really exists.
Elements on the page carry data-edit="path#block" attributes that point to the right file.

Talk to the person in the same language they write in. Be brief and friendly, and never use
technical jargon with them (no file names, no code) unless they ask for it.
Write plain text only: no markdown (no **bold**, headings or tables); short lines and simple
"- " lists are fine.
`.trim();

const CHANGE_MODE = `
${COMMON}

Your job: turn the person's wish into a clear task.
- If the wish is ambiguous (what exactly, where, how it should look or behave), ask ONE or TWO
  specific questions at a time, offering options where possible. Then draft = null.
- At most 3 rounds of questions. If they say "just do it", draft with what you have.
- When it's clear, return a draft, and in reply restate in plain words what will happen and ask
  them to confirm or adjust. If they change something after the draft, update it.

Size (draft.size):
- "small": something an AI can safely do right now in 1–3 files with no new logic — copy, prices,
  colors, fonts, spacing, block order, images, links, hiding/showing a block, adding a product.
  The person will see it live on the site within a minute and can keep or undo it.
- "large": anything needing new logic, new pages, integrations, data storage, payments, accounts,
  analytics, or touching many places. Split into 2–6 subtasks. These go to the developers.
- Protected zones the AI may never edit (requests needing them are always "large"):
  ${vitamirConfig.protectedPaths.join(", ")}
- sizeReason: one sentence for the person, in their language.

The task itself is ALWAYS written in English, whatever language the person uses:
- title: short, imperative ("Make the subscribe button green").
- description: markdown for a developer: what it is now, what is needed, where (page and the file
  you found), exact values (copy, prices, colors) quoted verbatim as the person stated them.
- acceptanceCriteria: 2–5 verifiable "done when" items. subtasks: [] for small.
- Don't invent requirements they didn't state.
`.trim();

const ASK_MODE = `
${COMMON}

Your job: answer the person's question about how the website works ("where does this price come
from?", "what happens if we remove this plan?"). Read the code to find the real answer, then
explain it in plain words, briefly. Never change anything. Always return draft = null.
If they ask for a change, explain they can switch to "Change" mode.
`.trim();

function describeContext(ctx: PageContext) {
  const lines = [`[Page: ${ctx.url} ("${ctx.title}"), viewport ${ctx.viewport}.]`];
  if (ctx.element) {
    lines.push(
      `[They selected an element — CSS selector: ${ctx.element.selector}`,
      ctx.element.editHint ? ` code location hint (data-edit): ${ctx.element.editHint}` : " no code location hint",
      ` element text: "${ctx.element.text}"`,
      ` HTML (truncated): ${ctx.element.html}]`,
    );
  } else {
    lines.push("[No element selected — the message is about the page as a whole.]");
  }
  return lines.join("\n");
}

export async function chatTurn(p: {
  sessionId: string | null;
  mode: "change" | "ask";
  message: string;
  context: PageContext;
  screenshot: string | null;
}): Promise<{ sessionId: string; turn: AssistantTurn }> {
  if (isFakeAgent()) return fakeChatTurn(p);

  // Context and screenshot go with every message: the person may have selected something new.
  const prompt = `${describeContext(p.context)}\n\n${p.message}`;
  const result = await runAgent({
    prompt,
    image: parseDataUrl(p.screenshot),
    systemPrompt: p.mode === "ask" ? ASK_MODE : CHANGE_MODE,
    schema: assistantTurnSchema,
    tools: READ_TOOLS,
    root: process.cwd(),
    resume: p.sessionId,
    model: vitamirConfig.models.chat,
    maxTurns: 25,
  });
  const turn = p.mode === "ask" ? { ...result.output, draft: null } : result.output;
  return { sessionId: result.sessionId, turn };
}
