// Remembers the original content of every file the agent touches, so a live change can be
// undone exactly — even in a working tree that has other uncommitted edits.
import fs from "node:fs";
import path from "node:path";

type Entry = { existed: boolean; content: string | null }; // content is base64

export class FileSnapshots {
  private entries: Record<string, Entry>;

  constructor(
    private readonly root: string,
    private readonly storeFile: string,
  ) {
    try {
      this.entries = JSON.parse(fs.readFileSync(storeFile, "utf8"));
    } catch {
      this.entries = {};
    }
  }

  /** Call before the first write to `repoPath`. Later calls are no-ops. */
  record(repoPath: string) {
    if (repoPath in this.entries) return;
    const abs = path.join(this.root, repoPath);
    const existed = fs.existsSync(abs);
    this.entries[repoPath] = {
      existed,
      content: existed ? fs.readFileSync(abs).toString("base64") : null,
    };
    this.save();
  }

  /** Files the agent has touched, repo-relative. */
  files() {
    return Object.keys(this.entries).sort();
  }

  /** Files whose content actually differs from the original. */
  changedFiles() {
    return this.files().filter((p) => {
      const abs = path.join(this.root, p);
      const e = this.entries[p];
      const exists = fs.existsSync(abs);
      if (!e.existed) return exists;
      return !exists || fs.readFileSync(abs).toString("base64") !== e.content;
    });
  }

  /** Puts every touched file back exactly as it was. */
  restore() {
    for (const [p, e] of Object.entries(this.entries)) {
      const abs = path.join(this.root, p);
      if (e.existed) {
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, Buffer.from(e.content!, "base64"));
      } else {
        fs.rmSync(abs, { force: true });
      }
    }
  }

  /** Forget everything (after the change is committed or undone). */
  clear() {
    this.entries = {};
    fs.rmSync(this.storeFile, { force: true });
  }

  private save() {
    fs.mkdirSync(path.dirname(this.storeFile), { recursive: true });
    fs.writeFileSync(this.storeFile, JSON.stringify(this.entries));
  }
}
