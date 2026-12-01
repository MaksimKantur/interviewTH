# Vitamir: vitamin subscription site + change-request widget for the CEO

The site itself is a demo. The point is the **tool that lets a non-technical CEO suggest changes right on the
site**, which then become tasks on GitHub.

## How it works

```
CEO on the site ──► "Suggest a change" ──► clicks an element ──► types in the chat
                                                                     │
                                   The AI asks clarifying questions, builds a draft,
                                   and picks the size (the CEO can switch it)
                                                                     │
                     ┌───────────────────────────────────────────────┴─────────────┐
                Small change                                                  Large task
     issue [from-ceo, size: small, ai-small]                    epic issue [from-ceo, size: large, epic]
                     │                                            + 2–6 subtasks (sub-issues)
     GitHub Action → Codex makes the change                                  │
                     │                                              goes to the developers' roadmap
     PR "AI: …" (Closes #N) → a developer reviews and merges
```

Each issue automatically includes the page, the selected element's CSS selector and text, a file hint
(the `data-edit` attribute), a screenshot with the element outlined, and the full conversation with the AI.

The chat replies in whatever language the CEO writes in; issues are always written in English.

In the **"My requests"** tab the CEO sees statuses: *Accepted → AI working → In review → Done*
(for large tasks: *Planned → In progress (N of M subtasks) → Done*).

## Where things live

| What | Where |
| --- | --- |
| Widget (button, element picker, chat, draft, request list) | `src/components/feedback/` |
| AI assistant prompt and logic | `src/lib/ai.ts` |
| Creating issues / sub-issues, statuses, screenshots | `src/lib/github.ts` |
| CEO sign-in (password → signed httpOnly cookie) | `src/lib/auth.ts`, `src/app/admin/` |
| API | `src/app/api/admin/*`, `src/app/api/feedback/{chat,submit,list}` |
| Auto-PR for small changes | `.github/workflows/ai-small-change.yml` |
| Products, prices, plans | `src/data/catalog.ts` |

To help the AI find the right code, mark major page blocks with
`data-edit="path/to/file.tsx#block-name"`. Add new pages to `SITE_MAP` in `src/lib/ai.ts`.

## Setup (one time, ~15 minutes)

1. **Repository.** Create a GitHub repository and push this code to it.
2. **Token for the site.** GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token:
   - Repository access: *Only select repositories* → your repository;
   - Permissions: **Issues — Read and write**, **Pull requests — Read-only**.
3. **Secrets for the GitHub Action** (Settings → Secrets and variables → Actions):
   - Secret `OPENAI_API_KEY`;
   - (optional) Variable `CODEX_MODEL` — the model for Codex; otherwise its default is used.
4. **Allow the Action to open PRs:** Settings → Actions → General → Workflow permissions →
   check *Allow GitHub Actions to create and approve pull requests*.
5. **Vercel.** Import the repository into Vercel, connect a **Blob** store under Storage (this adds
   `BLOB_READ_WRITE_TOKEN`), and fill in the remaining variables from `.env.example`.
   Vercel will build a preview deployment for every PR, so the developer and the CEO can see a change before it's merged.
6. Open `/admin` on the site and enter `ADMIN_PASSWORD` — a "Suggest a change" button appears on every page.

## Local development

```bash
cp .env.example .env.local   # then fill it in
npm install
npm run dev                  # http://localhost:3000, sign in at /admin
```

## Security notes

- The widget and all `/api/feedback/*` routes require a cookie signed with `ADMIN_SESSION_SECRET`.
  To sign everyone out, rotate the secret.
- The GitHub token lives only on the server and is scoped to a single repository.
- Screenshots in Blob are public but have unguessable URLs (otherwise GitHub can't render them in the issue).
  If the repository is public, anyone can see those links.
- The Action only runs on the `ai-small` label, which only users with write access can apply.
  Codex runs in a sandbox (`permission-profile: ":workspace"`), and the workflow reverts any changes it makes to `.github/` and `package*.json`.
  **A human always merges.**
- To rerun the AI on a request, remove and re-add the `ai-small` label.
