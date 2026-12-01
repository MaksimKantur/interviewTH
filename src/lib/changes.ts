import "server-only";
// Lifecycle of every request made through the editor.
//
//   small:  queued → working → preview ─┬─ Keep   → publishing → published → merged
//                         ↑             ├─ Undo   → discarded
//                         └─ Adjust ────┘
//           published/merged ── Roll back → reverted
//   large:  planned → in_progress → done        (GitHub issue + sub-issues)
//
// Only one live change at a time: it is applied to the working tree the dev server runs from,
// so the person sees it on the real site before deciding.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { runEdit } from "./agent/editor";
import { FileSnapshots } from "./agent/snapshots";
import type { Draft, RequestStatus, RequestView, SubmitRequest } from "./feedback-types";
import {
  commitFiles,
  deleteRemoteBranch,
  fetchBranch,
  httpsUrl,
  pickOnto,
  pushCommit,
  revertLocal,
  tokenEnv,
} from "./git";
import * as gh from "./github";
import { explainGitHubError } from "./github-errors";
import { commitMessage, prBody, slugify, smallIssueBody, type IssueInput } from "./issue-format";
import { linkRequest } from "./chats";
import { DATA_DIR, readJson, updateJson } from "./store";

const STORE = "requests.json";
const root = () => process.cwd();

type RequestRecord = RequestView & {
  draft: Draft;
  context: SubmitRequest["context"];
  conversation: SubmitRequest["conversation"];
  sessionId: string | null;
  /** Feedback for the next agent run (Adjust, or a comment on a published change). */
  pendingFeedback: string | null;
  /** Local commits that make up this change on the current branch. */
  localCommits: string[];
  /** A local commit that still has to reach GitHub (publishing failed half-way). */
  unpublishedCommit: string | null;
  /** The agent's English note for the PR description. */
  developerNote?: string | null;
  checkedAt?: number;
};

// ── persistence ──────────────────────────────────────────────────────────────

const all = () => readJson<RequestRecord[]>(STORE, []);
const find = (id: string) => all().find((r) => r.id === id);

async function patch(id: string, fn: (r: RequestRecord) => Partial<RequestRecord>) {
  let updated: RequestRecord | undefined;
  await updateJson<RequestRecord[]>(STORE, [], (list) =>
    list.map((r) => (r.id === id ? (updated = { ...r, ...fn(r) }) : r)),
  );
  return updated!;
}

const snapshotsFor = (id: string) => new FileSnapshots(root(), path.join(DATA_DIR, "snapshots", `${id}.json`));
const screenshotFile = (id: string) => path.join(DATA_DIR, "screenshots", `${id}.txt`);

function saveScreenshot(id: string, dataUrl: string | null) {
  if (!dataUrl) return;
  fs.mkdirSync(path.dirname(screenshotFile(id)), { recursive: true });
  fs.writeFileSync(screenshotFile(id), dataUrl);
}
function loadScreenshot(id: string) {
  try {
    return fs.readFileSync(screenshotFile(id), "utf8");
  } catch {
    return null;
  }
}

export function toView(r: RequestRecord): RequestView {
  const { id, kind, title, author, createdAt, status, summary, error, progress, files, issue, pr, subtasks, comments } = r;
  return { id, kind, title, author, createdAt, status, summary, error, progress, files, issue, pr, subtasks, comments, chatId: r.chatId ?? null };
}

// ── the live slot ────────────────────────────────────────────────────────────

/** Statuses that occupy the working tree. Publishing doesn't: it only uses git objects. */
const LIVE: RequestStatus[] = ["working", "preview"];
const g = globalThis as unknown as { __vitamirRunning?: string | null; __vitamirRecovered?: boolean };

/** After a server restart nothing is running any more: put interrupted changes back. */
async function recoverInterrupted() {
  if (g.__vitamirRecovered) return;
  g.__vitamirRecovered = true;
  for (const r of all()) {
    if (r.status === "working") {
      snapshotsFor(r.id).restore();
      snapshotsFor(r.id).clear();
      await patch(r.id, () => ({
        status: r.pr ? "published" : "failed",
        error: "The editor was restarted while this change was in progress. Nothing was kept.",
      }));
    } else if (r.status === "publishing") {
      // Already committed locally — it just didn't reach GitHub.
      await patch(r.id, () => ({ status: "unpublished", error: "The editor was restarted while sending this to GitHub." }));
    }
  }
}

function pump() {
  if (g.__vitamirRunning) return;
  const list = all();
  if (list.some((r) => LIVE.includes(r.status))) return;
  const next = list.filter((r) => r.status === "queued").sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!next) return;
  g.__vitamirRunning = next.id;
  void runChange(next.id).finally(() => {
    g.__vitamirRunning = null;
    pump();
  });
}

async function runChange(id: string) {
  const record = await patch(id, () => ({ status: "working", progress: [], error: null }));
  const snapshots = snapshotsFor(id);
  const wasPublished = !!record.pr;
  try {
    const { sessionId, result } = await runEdit({
      draft: record.draft,
      context: record.context,
      feedback: record.pendingFeedback,
      sessionId: record.sessionId,
      snapshots,
      onProgress: (line) => void patch(id, (r) => ({ progress: [...r.progress, line].slice(-8) })),
    });

    if (result.status === "done") {
      await patch(id, () => ({
        status: "preview",
        sessionId,
        summary: result.summary,
        pendingFeedback: null,
        files: snapshots.changedFiles(),
        developerNote: result.developerNote,
      }));
      return;
    }

    snapshots.restore();
    snapshots.clear();
    await patch(id, () => ({ sessionId, pendingFeedback: null, summary: result.summary }));
    if (wasPublished) {
      await patch(id, () => ({ status: "published", error: `Not changed: ${result.summary}` }));
    } else {
      await patch(id, () => ({ status: "needs_developer" }));
      await sendToDevelopers(id, result.developerNote).catch(() => undefined); // works once GitHub is connected
    }
  } catch (err) {
    snapshots.restore();
    snapshots.clear();
    await patch(id, () => ({
      status: wasPublished ? "published" : "failed",
      pendingFeedback: null,
      error: (err as Error).message,
    }));
  }
}

// ── public API ───────────────────────────────────────────────────────────────

export async function listRequests(): Promise<RequestView[]> {
  await recoverInterrupted();
  await refreshFromGitHub().catch(() => undefined);
  return all()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toView);
}

export async function submit(input: SubmitRequest, author: string) {
  await recoverInterrupted();
  const id = randomUUID();
  const base: RequestRecord = {
    id,
    kind: input.draft.size,
    title: input.draft.title,
    author,
    createdAt: new Date().toISOString(),
    status: "queued",
    summary: null,
    error: null,
    progress: [],
    files: [],
    issue: null,
    pr: null,
    subtasks: null,
    comments: [],
    chatId: input.chatId ?? null,
    draft: input.draft,
    context: input.context,
    conversation: input.conversation,
    sessionId: null,
    pendingFeedback: null,
    localCommits: [],
    unpublishedCommit: null,
  };
  saveScreenshot(id, input.screenshot);
  if (input.chatId) await linkRequest(input.chatId, author, id, input.draft).catch(() => undefined);

  if (input.draft.size === "large") {
    if (input.draft.subtasks.length === 0) {
      input.draft.subtasks = [{ title: input.draft.title, description: input.draft.description }];
    }
    const epic = await gh.createLargeTask(await issueInput(base));
    await updateJson<RequestRecord[]>(STORE, [], (list) => [
      ...list,
      { ...base, status: "planned", issue: { number: epic.number, url: epic.url } },
    ]);
    return toView(find(id)!);
  }

  await updateJson<RequestRecord[]>(STORE, [], (list) => [...list, base]);
  pump();
  return toView(find(id)!);
}

async function issueInput(r: RequestRecord): Promise<IssueInput> {
  return {
    draft: r.draft,
    context: r.context,
    conversation: r.conversation,
    author: r.author,
    screenshotUrl: await gh.uploadScreenshot(loadScreenshot(r.id)).catch(() => null),
  };
}

function assertStatus(r: RequestRecord | undefined, ...allowed: RequestStatus[]): asserts r is RequestRecord {
  if (!r) throw new Error("Request not found");
  if (!allowed.includes(r.status)) throw new Error(`This request is ${r.status.replace("_", " ")} right now.`);
}

/** "Adjust": run the agent again on the same change with the person's feedback. */
export async function adjust(id: string, feedback: string) {
  assertStatus(find(id), "preview");
  if (g.__vitamirRunning) throw new Error("The AI is still busy with this change.");
  // It keeps the live slot: claim it first so pump() can't start the same change twice.
  g.__vitamirRunning = id;
  await patch(id, () => ({ status: "queued", pendingFeedback: feedback }));
  void runChange(id).finally(() => {
    g.__vitamirRunning = null;
    pump();
  });
}

/** "Undo": put every touched file back. */
export async function discard(id: string) {
  const r = find(id);
  assertStatus(r, "preview", "queued");
  snapshotsFor(id).restore();
  snapshotsFor(id).clear();
  await patch(id, () => ({ status: r.pr ? "published" : "discarded", files: r.pr ? r.files : [] }));
  pump();
}

/**
 * "Keep": save the change as a local commit right away — that frees the editor for the next
 * change — then send it to GitHub. If GitHub fails, the change stays saved as "unpublished"
 * and can be sent later; nothing is lost and nothing is blocked.
 */
export async function keep(id: string): Promise<RequestView> {
  const r = find(id);
  assertStatus(r, "preview");
  const snapshots = snapshotsFor(id);
  const files = snapshots.changedFiles();
  if (files.length === 0) throw new Error("There are no changes to keep.");

  const commit = await commitFiles(files, commitMessage({ title: r.title, author: r.author, issueNumber: r.issue?.number }), {
    cwd: root(),
  });
  snapshots.clear();
  await patch(id, (cur) => ({
    status: "publishing",
    error: null,
    localCommits: [...cur.localCommits, commit],
    unpublishedCommit: commit,
    files: [...new Set([...cur.files, ...files])],
  }));
  pump(); // the live slot is free again

  return publish(id);
}

/** Sends a kept change to GitHub: issue (once), then a PR — or a new commit on its existing PR. */
export async function publish(id: string): Promise<RequestView> {
  const r = find(id);
  assertStatus(r, "publishing", "unpublished");
  const commit = r.unpublishedCommit;
  if (!commit) throw new Error("Nothing to send.");
  await patch(id, () => ({ status: "publishing", error: null }));

  let repoName: string | null = null;
  try {
    const { token, repo } = await gh.client();
    repoName = `${repo.owner}/${repo.repo}`;
    const opts = { cwd: root(), env: tokenEnv(token) };
    const url = httpsUrl(repo);

    let issue = r.issue;
    if (!issue) {
      issue = await gh.createIssue({
        title: r.title,
        body: smallIssueBody(await issueInput(r)),
        labels: [gh.LABELS.vitamir.name, gh.LABELS.small.name],
      });
      await patch(id, () => ({ issue: { number: issue!.number, url: issue!.url } }));
    }
    const message = commitMessage({ title: r.title, author: r.author, issueNumber: issue.number });

    if (r.pr) {
      // An adjustment to an already published change: add a commit to its PR.
      const head = await fetchBranch(url, r.pr.branch, opts);
      await pushCommit(url, await pickOnto(commit, head, message, opts), r.pr.branch, opts);
      await gh.comment(r.pr.number, `🔁 Updated at the request of **${r.author}**: ${r.summary ?? ""}`);
    } else {
      const base = await gh.defaultBranch();
      const baseSha = await fetchBranch(url, base, opts);
      const sha = await pickOnto(commit, baseSha, message, opts);
      const branch = `vitamir/${issue.number}-${slugify(r.title)}`;
      await pushCommit(url, sha, branch, { ...opts, force: true });
      const pr = await gh.openPullRequest({
        head: branch,
        base,
        title: r.title,
        body: prBody({ issueNumber: issue.number, author: r.author, summary: r.developerNote ?? r.summary ?? "", files: r.files }),
      });
      await patch(id, () => ({ pr: { ...pr, branch } }));
    }
    return toView(await patch(id, () => ({ status: "published", unpublishedCommit: null, error: null })));
  } catch (err) {
    if (!repoName) repoName = await gh.getRepo().then((x) => `${x.owner}/${x.repo}`).catch(() => null);
    const { message } = explainGitHubError(err, repoName);
    console.error("[vitamir] publish failed", err);
    return toView(await patch(id, () => ({ status: "unpublished", error: message })));
  }
}

/** "Roll back" from the history: undo locally, and on GitHub if it got there. */
export async function rollback(id: string, author: string) {
  const r = find(id);
  assertStatus(r, "published", "merged", "unpublished");
  if (all().some((x) => LIVE.includes(x.status))) {
    throw new Error("Finish the change that's on screen right now first (keep or undo it).");
  }
  const onGitHub = !!(r.pr || r.issue);
  const { token, repo } = onGitHub ? await gh.client() : { token: null, repo: null };
  const opts = { cwd: root(), env: tokenEnv(token) };

  const reverts: string[] = [];
  for (const commit of [...r.localCommits].reverse()) {
    reverts.push(await revertLocal(commit, `Revert "${r.title}"\n\nRolled back by ${author} via Vitamir Editor.`, opts));
  }

  if (r.pr && repo) {
    const pull = await gh.getPull(r.pr.number);
    if (pull.merged) {
      const url = httpsUrl(repo);
      let head = await fetchBranch(url, pull.base, opts);
      for (const rev of reverts) head = await pickOnto(rev, head, `Revert "${r.title}"`, opts);
      const branch = `vitamir/revert-${r.pr.number}`;
      await pushCommit(url, head, branch, { ...opts, force: true });
      const revertPr = await gh.openPullRequest({
        head: branch,
        base: pull.base,
        title: `Revert: ${r.title}`,
        body: `Reverts #${r.pr.number}. Requested by **${author}** with Vitamir Editor.`,
      });
      await patch(id, () => ({ summary: `Rollback PR: ${revertPr.url}` }));
    } else {
      await gh.closePull(r.pr.number).catch(() => undefined);
      await deleteRemoteBranch(httpsUrl(repo), r.pr.branch, opts);
    }
  }
  if (r.issue) {
    await gh.comment(r.issue.number, `↩️ Rolled back by **${author}**.`).catch(() => undefined);
    await gh.closeIssue(r.issue.number, "not_planned").catch(() => undefined);
  }
  await patch(id, () => ({ status: "reverted", unpublishedCommit: null, error: null }));
}

/** Files a GitHub issue for something the AI isn't allowed to do. */
export async function sendToDevelopers(id: string, note?: string) {
  const r = find(id);
  assertStatus(r, "needs_developer", "failed");
  if (r.issue) return;
  const input = await issueInput(r);
  const issue = await gh.createIssue({
    title: r.title,
    body: smallIssueBody(input, note ? `The AI didn't make this change: ${note}` : undefined),
    labels: [gh.LABELS.vitamir.name, gh.LABELS.developer.name],
  });
  await patch(id, () => ({ issue: { number: issue.number, url: issue.url }, status: "needs_developer" }));
}

/** A comment on a request: refines a published small change, or is posted to the GitHub issue. */
export async function addComment(id: string, text: string, author: string) {
  const r = find(id);
  if (!r) throw new Error("Request not found");
  const entry = { at: new Date().toISOString(), author, text };
  await patch(id, (cur) => ({ comments: [...cur.comments, entry] }));

  if (r.kind === "small" && r.status === "published") {
    await patch(id, () => ({ status: "queued", pendingFeedback: text }));
    pump();
    return { refining: true };
  }
  const target = r.issue?.number;
  if (target) await gh.comment(target, `💬 **${author}:** ${text}`);
  return { refining: false };
}

// ── keep statuses in sync with GitHub ───────────────────────────────────────

async function refreshFromGitHub() {
  const now = Date.now();
  const stale = all().filter(
    (r) => (r.status === "published" || r.kind === "large") && !["done", "closed", "reverted"].includes(r.status) && now - (r.checkedAt ?? 0) > 20_000,
  );
  await Promise.all(
    stale.slice(0, 15).map(async (r) => {
      if (r.kind === "small" && r.pr) {
        const pull = await gh.getPull(r.pr.number);
        const status: RequestStatus = pull.merged ? "merged" : pull.state === "closed" ? "closed" : "published";
        await patch(r.id, () => ({ status, checkedAt: now }));
      } else if (r.kind === "large" && r.issue) {
        const issue = await gh.getIssue(r.issue.number);
        const status: RequestStatus =
          issue.state === "closed" ? (issue.stateReason === "not_planned" ? "closed" : "done") : issue.subIssues && issue.subIssues.done > 0 ? "in_progress" : "planned";
        await patch(r.id, () => ({ status, subtasks: issue.subIssues, checkedAt: now }));
      }
    }),
  );
}
