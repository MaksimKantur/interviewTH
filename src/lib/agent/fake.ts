import "server-only";
// Deterministic stand-in for Claude, used by the end-to-end tests (VITAMIR_FAKE_AGENT=1).
import fs from "node:fs";
import path from "node:path";
import type { AssistantTurn, Draft, PageContext } from "../feedback-types";
import type { FileSnapshots } from "./snapshots";
import type { EditResult } from "./editor";

export const isFakeAgent = () => process.env.VITAMIR_FAKE_AGENT === "1";

export async function fakeChatTurn(p: {
  sessionId: string | null;
  mode: "change" | "ask";
  message: string;
}): Promise<{ sessionId: string; turn: AssistantTurn }> {
  const sessionId = p.sessionId ?? `fake-${Date.now()}`;
  if (p.mode === "ask") {
    return { sessionId, turn: { reply: "Prices come from src/data/catalog.ts (fake answer).", draft: null } };
  }
  if (!p.sessionId) {
    return { sessionId, turn: { reply: "Which shade of green: like the logo, or brighter?", draft: null } };
  }
  const large = /account|login|payment/i.test(p.message);
  const draft: Draft = large
    ? {
        size: "large",
        sizeReason: "It needs new logic and storage.",
        title: "Add a subscriber account area",
        description: "Fake large task.",
        acceptanceCriteria: ["Subscribers can sign in"],
        subtasks: [{ title: "Add auth", description: "Fake subtask" }],
      }
    : {
        size: "small",
        sizeReason: "It's a color change on one button.",
        title: "Make the Subscribe button bright green",
        description: "In the header, make the Subscribe button bright green.",
        acceptanceCriteria: ["The header button is bright green"],
        subtasks: [],
      };
  return { sessionId, turn: { reply: "Got it — here's the plan. Shall I go ahead?", draft } };
}

const TEXT_EDIT = /Replace the text "([\s\S]+?)" with "([\s\S]*?)"/;

function* walk(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(abs);
    else if (/\.(tsx?|css)$/.test(entry.name)) yield abs;
  }
}

export async function fakeEdit(p: {
  root: string;
  draft: Draft;
  context: PageContext;
  feedback: string | null;
  sessionId: string | null;
  snapshots: FileSnapshots;
  onProgress: (line: string) => void;
}): Promise<{ sessionId: string; result: EditResult }> {
  const sessionId = p.sessionId ?? `fake-edit-${Date.now()}`;
  await new Promise((r) => setTimeout(r, 300));
  p.onProgress("Reading the code");

  const edit = (rel: string, from: string, to: string) => {
    const abs = path.join(p.root, rel);
    const src = fs.readFileSync(abs, "utf8");
    if (!src.includes(from)) return false;
    p.snapshots.record(rel);
    p.onProgress(`Editing ${path.basename(rel)}`);
    fs.writeFileSync(abs, src.replace(from, to));
    return true;
  };

  const text = TEXT_EDIT.exec(p.draft.description);
  if (text) {
    for (const abs of walk(path.join(p.root, "src"))) {
      const rel = path.relative(p.root, abs).split(path.sep).join("/");
      if (rel.startsWith("src/components/feedback/") || rel.startsWith("src/lib/")) continue;
      if (edit(rel, text[1], text[2])) break;
    }
  } else {
    const color = p.feedback ? "bg-lime-500" : "bg-emerald-500";
    if (!edit("src/components/site-header.tsx", "rounded-full bg-brand px-4", `rounded-full ${color} px-4`)) {
      edit("src/components/site-header.tsx", "rounded-full bg-emerald-500 px-4", `rounded-full ${color} px-4`);
    }
  }

  return {
    sessionId,
    result: { status: "done", summary: "Done — take a look at the page.", developerNote: "Fake edit for tests." },
  };
}
