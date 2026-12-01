// Vitamir Editor configuration. Safe to commit: nothing in here is a secret.

export const vitamirConfig = {
  /**
   * Client ID of the GitHub OAuth App used by the "Connect GitHub" button (Device Flow).
   * Not a secret. Create one at GitHub → Settings → Developer settings → OAuth Apps,
   * and tick "Enable Device Flow". Can be overridden with GITHUB_OAUTH_CLIENT_ID.
   */
  githubOAuthClientId: process.env.GITHUB_OAUTH_CLIENT_ID ?? "Ov23li0nZOgniEHS8cri",

  /** Identity used for commits made by the editor. */
  bot: {
    name: "Vitamir Editor",
    email: "vitamir-editor@users.noreply.github.com",
  },

  /** Where the agent may write. Everything else is read-only for it. */
  editablePaths: ["src/**", "public/**"],

  /**
   * Protected zones: the agent can never write here (and the assistant routes such
   * requests to developers instead). Matched against repo-relative paths.
   */
  protectedPaths: [
    "src/components/feedback/**", // the editor widget itself
    "src/lib/**", // auth, GitHub, agent plumbing
    "src/app/api/**", // server endpoints
    "src/app/admin/**", // sign-in
    "src/app/checkout/**", // payments / checkout flow
  ],

  /** Never readable by the agent. */
  secretPaths: [".env*", ".data/**", "**/*.pem"],

  /** Optional model overrides; empty means the Claude Code default. */
  models: {
    chat: process.env.VITAMIR_CHAT_MODEL || undefined,
    edit: process.env.VITAMIR_EDIT_MODEL || undefined,
  },
} as const;
