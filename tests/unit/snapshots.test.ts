import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { FileSnapshots } from "@/lib/agent/snapshots";

let root: string;
const write = (p: string, c: string) => {
  fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
  fs.writeFileSync(path.join(root, p), c);
};
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "vitamir-snap-"));
  write("src/a.ts", "original a");
});

describe("FileSnapshots", () => {
  it("restores edited files and removes created ones", () => {
    const snaps = new FileSnapshots(root, path.join(root, ".data/s.json"));
    snaps.record("src/a.ts");
    write("src/a.ts", "changed a");
    snaps.record("src/new.ts");
    write("src/new.ts", "brand new");
    expect(snaps.changedFiles()).toEqual(["src/a.ts", "src/new.ts"]);

    snaps.restore();
    expect(read("src/a.ts")).toBe("original a");
    expect(fs.existsSync(path.join(root, "src/new.ts"))).toBe(false);
  });

  it("keeps the first original across several edits", () => {
    const snaps = new FileSnapshots(root, path.join(root, ".data/s.json"));
    snaps.record("src/a.ts");
    write("src/a.ts", "v2");
    snaps.record("src/a.ts"); // second write: must not overwrite the original
    write("src/a.ts", "v3");
    snaps.restore();
    expect(read("src/a.ts")).toBe("original a");
  });

  it("survives a server restart (persisted to disk)", () => {
    const store = path.join(root, ".data/s.json");
    new FileSnapshots(root, store).record("src/a.ts");
    write("src/a.ts", "changed");
    new FileSnapshots(root, store).restore();
    expect(read("src/a.ts")).toBe("original a");
  });

  it("does not report files changed back to the original", () => {
    const snaps = new FileSnapshots(root, path.join(root, ".data/s.json"));
    snaps.record("src/a.ts");
    write("src/a.ts", "original a");
    expect(snaps.changedFiles()).toEqual([]);
  });
});
