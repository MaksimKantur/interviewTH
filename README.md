# Vitamir Editor

A demo vitamin subscription site with a built-in **editor that lets non-technical people change the
site themselves**: describe the change (or point at it, or just retype the text), watch it appear live,
then keep it — it lands on GitHub as a pull request for a developer to merge.

The AI is **Claude, via the Claude Agent SDK**, running on your machine through your existing Claude
Code login. No API keys, no tokens to create.

## Show it to someone (3 commands)

They need Node 22+, git and [Claude Code](https://claude.com/claude-code) signed in (`claude` → `/login`).
The AI runs on **their own Claude account**, picked up automatically. No keys, no tokens.

```bash
git clone https://github.com/MaksimKantur/interviewTH && cd interviewTH
npm install
npm run dev   # then open http://localhost:3000/admin, type a name, sign in
```

The editor shows which Claude account is in use ("AI: Claude Pro · …"). If Claude isn't signed in,
it says so and explains how to fix it.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

1. Make sure Claude Code is signed in on this machine (`claude`, then `/login` if needed).
2. Open <http://localhost:3000/admin>, type your name, sign in.
3. Click **Suggest a change** in the bottom-right corner.

To publish changes, click **Connect GitHub** in the editor, enter the code it shows on github.com and
click Authorize. That's it. (If `gh` is installed and signed in, or `GITHUB_TOKEN` is set, that's used
and no button is needed.)

## What it can do

| | |
| --- | --- |
| **Change by describing** | "Make this button orange". The AI reads the real code, asks a clarifying question if needed, and shows a plan. |
| **Live preview** | Small changes are made right away in the running site, so you see the result on the page. Then **Keep it / Undo / Adjust**. |
| **Edit text in place** | **Aa**: click any text on the page, type the new wording, save. No conversation needed. |
| **Point at the page** | Pick an element. Its location, text and a screenshot go along with the request. |
| **Voice input** | 🎤 next to every text box (the browser's built-in speech recognition). |
| **Conversation history** | 🕘 **History** lists your past conversations. Open any of them to read it or carry on where you left off (Claude resumes the same session, so it remembers the context). Each request links back to its conversation. Stored in `.data/chats.json`, separately for each person. |
| **Ask about the site** | **Ask** mode: "where does this price come from?". The AI reads the code and explains in plain words, changing nothing. |
| **Phone check** | 📱 shows the current page at phone size. |
| **Large tasks** | Anything beyond a small change becomes a GitHub epic issue with sub-issues for the developers. |
| **History and roll back** | **Requests** lists everything with its status. **Roll back** undoes a published change, locally and on GitHub (closes the PR, or opens a revert PR if it was already merged). |
| **Refine with comments** | Comment on a published change and the AI updates it (new live preview, then a new commit on the same PR). Comments on other requests go to the GitHub issue. |
| **Protected zones** | The AI can never edit payments/checkout, sign-in, the API, or the editor itself (see `vitamir.config.ts`). Such requests go to the developers. |

The chat replies in the language you write in. Issues, PRs and commits are always in English.

## How a small change flows

```
describe / point / retype ──► Claude drafts a plan ──► "Do it"
     ──► Claude edits files in this checkout (dev server hot-reloads: you see it live)
     ──► type check + lint (Claude fixes what it broke, or everything is restored)
     ──► Keep it ──► local commit by "Vitamir Editor" (the editor is free for the next change right away)
               ──► GitHub issue + branch vitamir/<n>-<slug> built on top of origin/main + PR "Closes #n"
               ──► if GitHub isn't reachable: "Not on GitHub yet" + the reason, with "Send to GitHub" in Requests
     ──► Undo   ──► every touched file restored byte-for-byte
```

- One live change at a time. Others wait in a queue.
- Commits are authored by **Vitamir Editor**, with the requester's name in the message and `Co-Authored-By: Claude`.
- PR branches are built with `git merge-tree` + `commit-tree` on top of the latest `origin/main`,
  so the checkout the dev server runs from is never switched or stashed, and your own uncommitted work is left alone.
- Kept changes stay committed on your current local branch, so the site keeps showing them.

## Safety

- Every tool call the agent makes goes through a `PreToolUse` hook (`src/lib/agent/sdk.ts`). It can't
  read outside the project or touch `.env*` / `.data/`. It can only write `src/**` and `public/**` minus
  the protected zones. It has no shell. Each file is snapshotted before its first write.
- After editing, the project is type-checked and linted. If it's still broken after two fix rounds, all changes are undone.
- Without `ADMIN_PASSWORD` anyone who can open `/admin` can sign in (fine for a local demo). Set it before sharing.
- The GitHub token from "Connect GitHub" is stored in `.data/github.json` (git-ignored, mode 600) and
  passed to `git` through an env-var HTTP header, never on the command line.
- The local Claude Code login is meant for your own use. For a deployment other people use, set `ANTHROPIC_API_KEY`.

## One-time setup for the repository owner

"Connect GitHub" needs a GitHub OAuth App (its Client ID is public and lives in `vitamir.config.ts`):

1. GitHub → Settings → Developer settings → **OAuth Apps** → New OAuth App.
2. Name `Vitamir Editor`, Homepage and Callback URL `http://localhost:3000`.
3. Tick **Enable Device Flow**, save, and copy the **Client ID** into `githubOAuthClientId` in `vitamir.config.ts`.

## Project map

| What | Where |
| --- | --- |
| Editor widget (chat, live preview, text editing, requests, GitHub connect) | `src/components/feedback/` |
| Claude Agent SDK wrapper and the safety hook | `src/lib/agent/sdk.ts` |
| Conversation / Q&A agent (read-only tools) | `src/lib/agent/chat.ts` |
| Editing agent + verification | `src/lib/agent/editor.ts` |
| Undo snapshots | `src/lib/agent/snapshots.ts` |
| Request lifecycle (queue, keep, undo, adjust, roll back, comments) | `src/lib/changes.ts` |
| Conversation history | `src/lib/chats.ts` |
| Claude account status and friendly errors | `src/lib/agent/account.ts`, `src/lib/agent/claude-errors.ts` |
| Git plumbing (bot commits, PR branches without checkout) | `src/lib/git.ts` |
| GitHub API and Device Flow sign-in | `src/lib/github.ts`, `src/lib/github-auth.ts` |
| Editable / protected / secret paths | `vitamir.config.ts`, `src/lib/paths.ts` |
| Products, prices, plans | `src/data/catalog.ts` |

Mark big page blocks with `data-edit="path/to/file.tsx#block"` so the AI finds the right code faster.

## Tests

```bash
npm test            # unit: path rules, sessions, snapshots, issue text, safety hook, git plumbing on temp repos
npm run test:e2e    # browser: full editor flow against a real dev server with a fake agent
```

The e2e suite runs its own dev server (port 3210) next to yours, with `VITAMIR_FAKE_AGENT=1`
(deterministic, no Claude usage) and GitHub disabled. Because the editor really edits files and commits,
it runs in an isolated copy of the project with its own git repo (`~/.cache/vitamir-e2e/sandbox`,
`node_modules` hard-linked; see `tests/e2e/sandbox.mjs`). Your checkout and history are never touched. If Playwright's browser isn't installed, run
`npx playwright install chromium`, or point `PW_CHROMIUM_PATH` at an existing Chromium.
