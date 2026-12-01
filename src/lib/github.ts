import "server-only";
import { Octokit } from "@octokit/rest";
import { originRepo } from "./git";
import { resolveToken } from "./github-auth";
import type { Draft } from "./feedback-types";
import { largeIssueBody, SUBTASKS_PLACEHOLDER, type IssueInput } from "./issue-format";

export class GitHubNotConnectedError extends Error {
  constructor() {
    super("Connect GitHub first (button at the top of the editor).");
  }
}

export const LABELS = {
  vitamir: { name: "vitamir", color: "8250df", description: "Requested with Vitamir Editor" },
  small: { name: "size: small", color: "0e8a16", description: "Small change" },
  large: { name: "size: large", color: "d93f0b", description: "Large task" },
  epic: { name: "epic", color: "5319e7", description: "Large task with subtasks" },
  subtask: { name: "subtask", color: "c5def5", description: "Part of a large task" },
  developer: { name: "needs-developer", color: "b60205", description: "Touches a protected area — needs a developer" },
} as const;

export type Repo = { owner: string; repo: string };

export async function getRepo(): Promise<Repo> {
  if (process.env.GITHUB_OWNER && process.env.GITHUB_REPO) {
    return { owner: process.env.GITHUB_OWNER, repo: process.env.GITHUB_REPO };
  }
  const r = await originRepo(process.cwd());
  if (!r) throw new Error("This project has no GitHub `origin` remote.");
  return r;
}

export async function client() {
  const auth = await resolveToken();
  if (!auth) throw new GitHubNotConnectedError();
  return { octokit: new Octokit({ auth: auth.token }), token: auth.token, repo: await getRepo() };
}

let labelsEnsured = false;
async function ensureLabels() {
  if (labelsEnsured) return;
  const { octokit, repo } = await client();
  await Promise.all(
    Object.values(LABELS).map((label) =>
      octokit.rest.issues.createLabel({ ...repo, ...label }).catch((err: { status?: number }) => {
        if (err.status !== 422) throw err; // 422 — already exists
      }),
    ),
  );
  labelsEnsured = true;
}

export async function defaultBranch() {
  const { octokit, repo } = await client();
  const { data } = await octokit.rest.repos.get(repo);
  return data.default_branch;
}

const ASSETS_BRANCH = "vitamir-assets";

/** Stores a screenshot in the repo (branch vitamir-assets) and returns a URL GitHub can render. */
export async function uploadScreenshot(dataUrl: string | null) {
  if (!dataUrl) return null;
  const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const { octokit, repo } = await client();
  try {
    await octokit.rest.git.getRef({ ...repo, ref: `heads/${ASSETS_BRANCH}` });
  } catch {
    const base = await defaultBranch();
    const { data: ref } = await octokit.rest.git.getRef({ ...repo, ref: `heads/${base}` });
    await octokit.rest.git.createRef({ ...repo, ref: `refs/heads/${ASSETS_BRANCH}`, sha: ref.object.sha });
  }
  const filePath = `screenshots/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
  await octokit.rest.repos.createOrUpdateFileContents({
    ...repo,
    path: filePath,
    branch: ASSETS_BRANCH,
    message: "Add screenshot for an editor request",
    content: m[2],
  });
  return `https://github.com/${repo.owner}/${repo.repo}/blob/${ASSETS_BRANCH}/${filePath}?raw=true`;
}

export async function createIssue(p: { title: string; body: string; labels: string[] }) {
  await ensureLabels();
  const { octokit, repo } = await client();
  const { data } = await octokit.rest.issues.create({ ...repo, ...p });
  return { number: data.number, url: data.html_url, id: data.id };
}

export async function createLargeTask(input: IssueInput) {
  const draft: Draft = input.draft;
  const body = largeIssueBody(input);
  const epic = await createIssue({ title: draft.title, body, labels: [LABELS.vitamir.name, LABELS.large.name, LABELS.epic.name] });
  const { octokit, repo } = await client();

  const subs: number[] = [];
  for (const task of draft.subtasks) {
    const sub = await createIssue({
      title: task.title,
      body: `Part of large task #${epic.number}.\n\n${task.description}`,
      labels: [LABELS.large.name, LABELS.subtask.name],
    });
    subs.push(sub.number);
    // Sub-issues aren't available on every plan — the checklist in the epic is the fallback.
    await octokit.rest.issues.addSubIssue({ ...repo, issue_number: epic.number, sub_issue_id: sub.id }).catch(() => undefined);
  }
  if (subs.length > 0) {
    await octokit.rest.issues.update({
      ...repo,
      issue_number: epic.number,
      body: body.replace(SUBTASKS_PLACEHOLDER, subs.map((n) => `- [ ] #${n}`).join("\n")),
    });
  }
  return epic;
}

export async function openPullRequest(p: { head: string; base: string; title: string; body: string }) {
  const { octokit, repo } = await client();
  const { data } = await octokit.rest.pulls.create({ ...repo, ...p });
  await octokit.rest.issues.addLabels({ ...repo, issue_number: data.number, labels: [LABELS.vitamir.name] }).catch(() => undefined);
  return { number: data.number, url: data.html_url };
}

export async function comment(issueNumber: number, body: string) {
  const { octokit, repo } = await client();
  await octokit.rest.issues.createComment({ ...repo, issue_number: issueNumber, body });
}

export async function closeIssue(issueNumber: number, reason: "completed" | "not_planned") {
  const { octokit, repo } = await client();
  await octokit.rest.issues.update({ ...repo, issue_number: issueNumber, state: "closed", state_reason: reason });
}

export async function getPull(number: number) {
  const { octokit, repo } = await client();
  const { data } = await octokit.rest.pulls.get({ ...repo, pull_number: number });
  return { state: data.state, merged: data.merged, base: data.base.ref, head: data.head.ref };
}

export async function closePull(number: number) {
  const { octokit, repo } = await client();
  await octokit.rest.pulls.update({ ...repo, pull_number: number, state: "closed" });
}

export async function getIssue(number: number) {
  const { octokit, repo } = await client();
  const { data } = await octokit.rest.issues.get({ ...repo, issue_number: number });
  return {
    state: data.state,
    stateReason: data.state_reason ?? null,
    subIssues: data.sub_issues_summary ? { done: data.sub_issues_summary.completed, total: data.sub_issues_summary.total } : null,
  };
}
