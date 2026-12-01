// Builds an isolated copy of the project for the e2e tests: same files as your working tree,
// but its own git repository. The editor really edits and commits ("Keep it"), so this keeps
// your checkout and history untouched. node_modules are hard-linked (instant, no extra space).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const sandboxDir = () =>
  process.env.VITAMIR_E2E_DIR || path.join(os.homedir(), ".cache", "vitamir-e2e", "sandbox");

export function buildSandbox(root = process.cwd()) {
  const box = sandboxDir();
  fs.rmSync(box, { recursive: true, force: true });
  fs.mkdirSync(box, { recursive: true });

  // Tracked + untracked-but-not-ignored files: exactly what you'd commit.
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter((f) => f && fs.existsSync(path.join(root, f)));
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(box, f)), { recursive: true });
    fs.copyFileSync(path.join(root, f), path.join(box, f));
  }

  const nm = path.join(root, "node_modules");
  try {
    execFileSync("cp", ["-al", nm, path.join(box, "node_modules")]);
  } catch {
    try {
      execFileSync("cp", ["-a", "--reflink=auto", nm, path.join(box, "node_modules")]);
    } catch {
      fs.symlinkSync(nm, path.join(box, "node_modules"), "dir");
    }
  }

  const git = (...args) => execFileSync("git", args, { cwd: box, stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("-c", "user.name=e2e", "-c", "user.email=e2e@example.com", "commit", "-q", "-m", "sandbox");
  return box;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(`e2e sandbox: ${buildSandbox()}`);
}
