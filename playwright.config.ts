import { defineConfig } from "@playwright/test";
import os from "node:os";
import path from "node:path";

// End-to-end tests of the editor against a real `next dev` server with a fake agent
// (VITAMIR_FAKE_AGENT=1: fast, free, deterministic) and GitHub disabled. The server runs in an
// isolated copy of the project with its own git repo (tests/e2e/sandbox.mjs), because the
// editor really edits files and commits.
const PORT = 3210;
const box = process.env.VITAMIR_E2E_DIR || path.join(os.homedir(), ".cache", "vitamir-e2e", "sandbox");
process.env.VITAMIR_E2E_DIR = box; // the tests read files from here

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  workers: 1,
  use: {
    baseURL: `http://localhost:${PORT}`,
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: `node tests/e2e/sandbox.mjs && cd "${box}" && npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      VITAMIR_E2E_DIR: box,
      VITAMIR_FAKE_AGENT: "1",
      VITAMIR_DISABLE_GITHUB: "1",
      ADMIN_PASSWORD: "",
    },
  },
});
