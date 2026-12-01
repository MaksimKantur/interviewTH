import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. See .env.example and the README.`,
    );
  }
  return value;
}

export const env = {
  adminPassword: () => required("ADMIN_PASSWORD"),
  sessionSecret: () => required("ADMIN_SESSION_SECRET"),
  githubToken: () => required("GITHUB_TOKEN"),
  githubOwner: () => required("GITHUB_OWNER"),
  githubRepo: () => required("GITHUB_REPO"),
  openaiApiKey: () => required("OPENAI_API_KEY"),
  openaiModel: () => process.env.OPENAI_MODEL || "gpt-5.5",
  /** Optional: without it, screenshots are simply not attached. */
  blobToken: () => process.env.BLOB_READ_WRITE_TOKEN || null,
};
