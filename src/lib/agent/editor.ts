import "server-only";
// The editing side: makes a small change in the working tree (the dev server hot-reloads it, so
// the person sees it live), then checks the result compiles before handing it back.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { vitamirConfig } from "../../../vitamir.config";
import type { Draft, PageContext } from "../feedback-types";
import { fakeEdit, isFakeAgent } from "./fake";
import { READ_TOOLS, runAgent, WRITE_TOOLS } from "./sdk";
import type { FileSnapshots } from "./snapshots";

const exec = promisify(execFile);

export const editResultSchema = z.object({
  status: z.enum(["done", "needs_developer"]),
  /** For the person, in their language, plain words. */
  summary: z.string(),
  /** For the developer reviewing the PR, English. */
  developerNote: z.string(),
});
export type EditResult = z.infer<typeof editResultSchema>;

const SYSTEM = `
You are Vitamir Editor's coding agent. You make SMALL, safe changes to a Next.js 16 (App Router,
TypeScript, Tailwind CSS v4) website on behalf of a non-technical employee, who will watch the
change appear live on the site and then keep or undo it.

Rules:
- Make the smallest change that fully satisfies the task. Keep the existing style and conventions.
- You can only edit files matching ${vitamirConfig.editablePaths.join(", ")}.
- Protected zones (you will be blocked there): ${vitamirConfig.protectedPaths.join(", ")}.
  If the task can't be done without touching them, or turns out not to be small, change nothing
  and return status "needs_developer" explaining why.
- Elements carry data-edit="path#block" attributes — use them to find the right file.
- Never remove the <FeedbackWidget /> from the layout.
- summary: 1–2 sentences for the person, in the language of the original request, no jargon.
- developerNote: what you changed and why, in English, for the developer reviewing the PR.
`.trim();

function taskPrompt(draft: Draft, context: PageContext) {
  return [
    `Task: ${draft.title}`,
    "",
    draft.description,
    "",
    "Done when:",
    ...draft.acceptanceCriteria.map((c) => `- ${c}`),
    "",
    `Page: ${context.url}`,
    context.element?.editHint ? `Code location hint: ${context.element.editHint}` : "",
    context.element ? `Selected element: ${context.element.selector} — "${context.element.text}"` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Type-check and lint; returns problems as text, or null when everything is fine. */
export async function verify(root: string, files: string[]): Promise<string | null> {
  const problems: string[] = [];
  const layout = path.join(root, "src/app/layout.tsx");
  if (fs.existsSync(layout) && !fs.readFileSync(layout, "utf8").includes("<FeedbackWidget")) {
    problems.push("src/app/layout.tsx no longer renders <FeedbackWidget />. Put it back.");
  }
  const run = async (cmd: string, args: string[]) => {
    try {
      await exec(cmd, args, { cwd: root, timeout: 120_000, maxBuffer: 10 * 1024 * 1024 });
    } catch (err) {
      const e = err as { stdout?: string; stderr?: string };
      problems.push(`${[e.stdout, e.stderr].filter(Boolean).join("\n").slice(0, 4000)}`);
    }
  };
  await run("npx", ["tsc", "--noEmit"]);
  const lintable = files.filter((f) => /\.(tsx?|jsx?|mjs)$/.test(f));
  if (lintable.length) await run("npx", ["eslint", "--quiet", ...lintable]);
  return problems.length ? problems.join("\n\n") : null;
}

export async function runEdit(p: {
  draft: Draft;
  context: PageContext;
  feedback: string | null;
  sessionId: string | null;
  snapshots: FileSnapshots;
  onProgress: (line: string) => void;
}): Promise<{ sessionId: string; result: EditResult }> {
  const root = process.cwd();
  if (isFakeAgent()) return fakeEdit({ ...p, root });

  const base = {
    systemPrompt: SYSTEM,
    schema: editResultSchema,
    tools: [...READ_TOOLS, ...WRITE_TOOLS],
    root,
    snapshots: p.snapshots,
    model: vitamirConfig.models.edit,
    onProgress: p.onProgress,
  };

  let prompt = p.feedback
    ? `The person looked at the result and wants an adjustment:\n\n${p.feedback}\n\nUpdate the change accordingly.`
    : taskPrompt(p.draft, p.context);
  let sessionId = p.sessionId;

  // Up to two extra rounds to fix type/lint errors the agent introduced.
  for (let round = 0; round < 3; round++) {
    const { sessionId: sid, output } = await runAgent({ ...base, prompt, resume: sessionId });
    sessionId = sid;
    if (output.status !== "done") return { sessionId, result: output };

    const changed = p.snapshots.changedFiles();
    if (changed.length === 0) {
      return { sessionId, result: { ...output, status: "needs_developer", developerNote: `${output.developerNote}\n\n(No files were changed.)` } };
    }
    p.onProgress("Checking that the site still builds");
    const problems = await verify(root, changed);
    if (!problems) return { sessionId, result: output };
    p.onProgress("Fixing a problem it found");
    prompt = `Your change broke the type check or lint. Fix these problems (only in files you changed):\n\n${problems}`;
  }
  throw new Error("The AI couldn't make the change without breaking the site, so nothing was kept.");
}
