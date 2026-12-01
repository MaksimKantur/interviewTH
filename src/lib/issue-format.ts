// Text of GitHub issues, PRs and commits. Pure functions — unit tested.
import type { ChatMessage, Draft, PageContext } from "./feedback-types";

/** Keep user text from breaking the issue's markdown/HTML. */
export function quote(text: string) {
  return text.replace(/`/g, "ˋ").replace(/</g, "&lt;");
}

export function slugify(text: string, max = 40) {
  const slug = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
  return slug || "change";
}

const checklist = (items: string[]) => items.map((c) => `- [ ] ${c}`).join("\n");

export function contextSection(context: PageContext, screenshotUrl: string | null) {
  const lines = ["## Where", `- Page: ${context.url}`, `- Viewport: ${context.viewport}`];
  if (context.element) {
    lines.push(`- Element: \`${quote(context.element.selector)}\``);
    if (context.element.editHint) lines.push(`- Code location: \`${quote(context.element.editHint)}\``);
    if (context.element.text) lines.push(`- Element text: "${quote(context.element.text)}"`);
  }
  if (screenshotUrl) lines.push("", "## Screenshot", `![screenshot](${screenshotUrl})`);
  return lines.join("\n");
}

export function conversationSection(conversation: ChatMessage[]) {
  if (conversation.length === 0) return "";
  const body = conversation
    .map((m) => `**${m.role === "user" ? "Requester" : "AI"}:** ${quote(m.content)}`)
    .join("\n\n");
  return `<details><summary>Conversation with the AI assistant</summary>\n\n${body}\n\n</details>`;
}

export type IssueInput = {
  draft: Draft;
  context: PageContext;
  conversation: ChatMessage[];
  author: string;
  screenshotUrl: string | null;
};

export function smallIssueBody(i: IssueInput, note?: string) {
  return [
    `> 💬 Requested by **${quote(i.author)}** with Vitamir Editor.`,
    note ? `>\n> ${note}` : "",
    "",
    "## What to do",
    i.draft.description,
    "",
    "## Done when",
    checklist(i.draft.acceptanceCriteria),
    "",
    contextSection(i.context, i.screenshotUrl),
    "",
    conversationSection(i.conversation),
  ].join("\n");
}

export const SUBTASKS_PLACEHOLDER = "_Links will appear here once created._";

export function largeIssueBody(i: IssueInput) {
  return [
    `> 💬 Large task requested by **${quote(i.author)}** with Vitamir Editor.`,
    "",
    "## Description",
    i.draft.description,
    "",
    "## Done when",
    checklist(i.draft.acceptanceCriteria),
    "",
    "## Subtasks",
    SUBTASKS_PLACEHOLDER,
    "",
    contextSection(i.context, i.screenshotUrl),
    "",
    conversationSection(i.conversation),
  ].join("\n");
}

export function prBody(p: { issueNumber: number; author: string; summary: string; files: string[] }) {
  return [
    `Closes #${p.issueNumber}`,
    "",
    `Requested by **${quote(p.author)}**, implemented by Claude (Claude Agent SDK) and previewed live by the requester before publishing.`,
    "",
    "### What changed",
    p.summary,
    "",
    "### Files",
    ...p.files.map((f) => `- \`${f}\``),
  ].join("\n");
}

export function commitMessage(p: { title: string; author: string; issueNumber?: number }) {
  return [
    p.title,
    "",
    `Requested by ${p.author} via Vitamir Editor.`,
    p.issueNumber ? `Refs #${p.issueNumber}` : "",
    "",
    "Co-Authored-By: Claude <noreply@anthropic.com>",
  ]
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n");
}
