import "server-only";
import { Octokit } from "@octokit/rest";
import { put } from "@vercel/blob";
import { env } from "./env";
import type {
  RequestStatus,
  RequestSummary,
  SubmitRequest,
} from "./feedback-types";

/** Labels applied to requests. ai-small triggers the AI GitHub Action. */
export const LABELS = {
  fromCeo: { name: "from-ceo", color: "8250df", description: "Request from the CEO via the on-site widget" },
  small: { name: "size: small", color: "0e8a16", description: "Small change" },
  large: { name: "size: large", color: "d93f0b", description: "Large task" },
  epic: { name: "epic", color: "5319e7", description: "Large task with subtasks" },
  subtask: { name: "subtask", color: "c5def5", description: "Part of a large task" },
  aiSmall: { name: "ai-small", color: "1d76db", description: "AI will prepare a PR" },
  aiWorking: { name: "ai-in-progress", color: "fbca04", description: "AI is preparing changes" },
} as const;

let octokitInstance: Octokit | null = null;
function gh() {
  octokitInstance ??= new Octokit({ auth: env.githubToken() });
  return octokitInstance;
}
const repo = () => ({ owner: env.githubOwner(), repo: env.githubRepo() });

let labelsEnsured = false;
async function ensureLabels() {
  if (labelsEnsured) return;
  await Promise.all(
    Object.values(LABELS).map((label) =>
      gh()
        .rest.issues.createLabel({ ...repo(), ...label })
        .catch((err: { status?: number }) => {
          if (err.status !== 422) throw err; // 422 — label already exists
        }),
    ),
  );
  labelsEnsured = true;
}

async function uploadScreenshot(dataUrl: string | null) {
  if (!dataUrl || !env.blobToken()) return null;
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const [, contentType, base64] = match;
  const ext = contentType.split("/")[1];
  const blob = await put(`feedback/screenshot.${ext}`, Buffer.from(base64, "base64"), {
    access: "public", // public but with an unguessable URL — otherwise GitHub can't render the image
    contentType,
    addRandomSuffix: true,
    token: env.blobToken()!,
  });
  return blob.url;
}

/** Keep user text from breaking the issue's markdown/HTML. */
function quote(text: string) {
  return text.replace(/`/g, "ˋ").replace(/</g, "&lt;");
}

function contextSection(req: SubmitRequest, screenshotUrl: string | null) {
  const { context } = req;
  const lines = ["## Where", `- Page: ${context.url}`, `- Viewport: ${context.viewport}`];
  if (context.element) {
    lines.push(`- Element: \`${quote(context.element.selector)}\``);
    if (context.element.editHint) lines.push(`- Code location: \`${quote(context.element.editHint)}\``);
    if (context.element.text) lines.push(`- Element text: "${quote(context.element.text)}"`);
  }
  if (screenshotUrl) lines.push("", "## Screenshot", `![screenshot](${screenshotUrl})`);
  return lines.join("\n");
}

function conversationSection(req: SubmitRequest) {
  if (req.conversation.length === 0) return "";
  const body = req.conversation
    .map((m) => `**${m.role === "user" ? "CEO" : "AI"}:** ${quote(m.content)}`)
    .join("\n\n");
  return `<details><summary>CEO conversation with the AI assistant</summary>\n\n${body}\n\n</details>`;
}

function checklist(items: string[]) {
  return items.map((c) => `- [ ] ${c}`).join("\n");
}

export async function createRequest(req: SubmitRequest) {
  await ensureLabels();
  const screenshotUrl = await uploadScreenshot(req.screenshot);
  const { draft } = req;

  if (draft.size === "small") {
    const body = [
      "> 💬 Request from the CEO, written up by the on-site AI assistant.",
      "",
      "## What to do",
      draft.description,
      "",
      "## Done when",
      checklist(draft.acceptanceCriteria),
      "",
      contextSection(req, screenshotUrl),
      "",
      conversationSection(req),
    ].join("\n");

    const { data: issue } = await gh().rest.issues.create({
      ...repo(),
      title: draft.title,
      body,
      labels: [LABELS.fromCeo.name, LABELS.small.name, LABELS.aiSmall.name],
    });
    return { number: issue.number, url: issue.html_url, subIssues: [] as number[] };
  }

  // Large task: an epic plus subtasks linked as sub-issues.
  const epicBody = [
    "> 💬 Large task from the CEO, written up by the on-site AI assistant.",
    "",
    "## Description",
    draft.description,
    "",
    "## Done when",
    checklist(draft.acceptanceCriteria),
    "",
    "## Subtasks",
    "_Links will appear here once created._",
    "",
    contextSection(req, screenshotUrl),
    "",
    conversationSection(req),
  ].join("\n");

  const { data: epic } = await gh().rest.issues.create({
    ...repo(),
    title: draft.title,
    body: epicBody,
    labels: [LABELS.fromCeo.name, LABELS.large.name, LABELS.epic.name],
  });

  const subIssues: { number: number; title: string }[] = [];
  for (const task of draft.subtasks) {
    const { data: sub } = await gh().rest.issues.create({
      ...repo(),
      title: task.title,
      body: `Part of large task #${epic.number}.\n\n${task.description}`,
      labels: [LABELS.large.name, LABELS.subtask.name],
    });
    subIssues.push({ number: sub.number, title: sub.title });
    // Sub-issues aren't available on every plan/repo — if this fails, the epic's checklist is enough.
    await gh()
      .rest.issues.addSubIssue({ ...repo(), issue_number: epic.number, sub_issue_id: sub.id })
      .catch(() => undefined);
  }

  if (subIssues.length > 0) {
    await gh().rest.issues.update({
      ...repo(),
      issue_number: epic.number,
      body: epicBody.replace(
        "_Links will appear here once created._",
        subIssues.map((s) => `- [ ] #${s.number}`).join("\n"),
      ),
    });
  }

  return { number: epic.number, url: epic.html_url, subIssues: subIssues.map((s) => s.number) };
}

export async function listRequests(): Promise<RequestSummary[]> {
  const [{ data: issues }, { data: pulls }] = await Promise.all([
    gh().rest.issues.listForRepo({
      ...repo(),
      labels: LABELS.fromCeo.name,
      state: "all",
      sort: "created",
      direction: "desc",
      per_page: 50,
    }),
    gh().rest.pulls.list({ ...repo(), state: "all", per_page: 100, sort: "created", direction: "desc" }),
  ]);

  // PRs created by the GitHub Action live on branch ai/issue-<number>.
  const prByIssue = new Map<number, (typeof pulls)[number]>();
  for (const pr of pulls) {
    const m = /^ai\/issue-(\d+)$/.exec(pr.head.ref);
    if (m && !prByIssue.has(Number(m[1]))) prByIssue.set(Number(m[1]), pr);
  }

  return issues
    .filter((issue) => !issue.pull_request)
    .map((issue) => {
      const labels = issue.labels.map((l) => (typeof l === "string" ? l : l.name));
      const size = labels.includes(LABELS.large.name) ? "large" : "small";
      const pr = prByIssue.get(issue.number) ?? null;
      const summary = issue.sub_issues_summary;

      let status: RequestStatus;
      if (issue.state === "closed") {
        status = issue.state_reason === "not_planned" ? "rejected" : "done";
      } else if (size === "large") {
        status = summary && summary.completed > 0 ? "in_progress" : "planned";
      } else if (pr?.merged_at) {
        status = "done";
      } else if (pr && pr.state === "open") {
        status = "review";
      } else if (labels.includes(LABELS.aiWorking.name)) {
        status = "ai_working";
      } else {
        status = "accepted";
      }

      return {
        number: issue.number,
        title: issue.title,
        url: issue.html_url,
        size,
        status,
        createdAt: issue.created_at,
        pullRequestUrl: pr?.html_url ?? null,
        progress: summary && summary.total > 0 ? { done: summary.completed, total: summary.total } : null,
      } satisfies RequestSummary;
    });
}
