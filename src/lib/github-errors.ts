// Explains GitHub / git push failures in plain words. Pure — unit tested.

export type ExplainedError = { message: string; needsGitHub: boolean };

export function explainGitHubError(err: unknown, repo: string | null): ExplainedError {
  const e = err as { status?: number; name?: string; message?: string; stderr?: string; code?: string };
  const text = `${e?.message ?? ""}\n${e?.stderr ?? ""}`;
  const where = repo ?? "the repository";

  if (e?.name === "GitHubNotConnectedError" || /Connect GitHub first/.test(text)) {
    return { message: "GitHub isn't connected yet. Click “Connect GitHub”, then send it.", needsGitHub: true };
  }
  if (e?.status === 401 || /Bad credentials|Authentication failed|invalid username or token/i.test(text)) {
    return { message: "The GitHub sign-in is no longer valid. Connect GitHub again, then send it.", needsGitHub: true };
  }
  if (e?.status === 404 || /Repository not found|Not Found/i.test(text)) {
    return {
      message: `Can't find ${where} on GitHub, or this GitHub account has no access to it. Check the git remote (or GITHUB_OWNER / GITHUB_REPO), or connect a GitHub account that can access it.`,
      needsGitHub: true,
    };
  }
  if (e?.status === 403 || /Permission to .* denied|403|Resource not accessible/i.test(text)) {
    return { message: `This GitHub account isn't allowed to change ${where} (it needs write access).`, needsGitHub: true };
  }
  if (/conflicts with newer changes/i.test(text)) {
    return { message: "It conflicts with newer changes on GitHub, so a developer needs to merge it by hand.", needsGitHub: false };
  }
  if (e?.code === "ENOTFOUND" || e?.code === "ECONNREFUSED" || /Could not resolve host|ENOTFOUND|fetch failed|network/i.test(text)) {
    return { message: "Can't reach GitHub. Check the internet connection and try again.", needsGitHub: false };
  }
  return { message: `GitHub said: ${(e?.message ?? String(err)).split("\n")[0].slice(0, 200)}`, needsGitHub: false };
}
