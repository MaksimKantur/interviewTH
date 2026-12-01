import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// The dev server runs in an isolated copy of the project (see tests/e2e/sandbox.mjs),
// so the editor can really edit files and commit without touching your checkout.
const BOX = process.env.VITAMIR_E2E_DIR!;
const HEADER = path.join(BOX, "src/components/site-header.tsx");
const PAGE = path.join(BOX, "src/app/page.tsx");
const read = (f: string) => fs.readFileSync(f, "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: BOX, encoding: "utf8" }).trim();

let originalHeader = "";
let originalPage = "";
test.beforeAll(() => {
  originalHeader = read(HEADER);
  originalPage = read(PAGE);
});

// Whole-class match: /bg-brand/ alone would also match "hover:bg-brand-dark".
const hasClass = (c: string) => new RegExp(`(^|\\s)${c}(\\s|$)`);
const subscribe = (page: Page) => page.locator("header").getByRole("link", { name: "Subscribe" });

async function signIn(page: Page) {
  await page.goto("/admin");
  await page.getByPlaceholder("Your name").fill("Maria");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
  await page.getByRole("button", { name: /Suggest a change|Change in progress/ }).click();
}

async function askForGreenButton(page: Page) {
  await page.getByRole("button", { name: "⌖ Point at the page" }).click();
  await subscribe(page).click();
  await expect(page.getByAltText("Screenshot")).toBeVisible({ timeout: 15_000 });
  const box = page.getByPlaceholder("e.g. make the Subscribe button green");
  await box.fill("Make this button green");
  await box.press("Enter");
  await expect(page.getByText("Which shade of green")).toBeVisible();
  await page.locator("textarea").first().fill("Brighter");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Plan", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Looks good — do it" }).click();
  await expect(page.getByText("It’s live on this page")).toBeVisible({ timeout: 30_000 });
}

test("no password needed in demo mode; editor hidden until signed in", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(1000);
  await expect(page.getByRole("button", { name: "Suggest a change" })).toHaveCount(0);
  await signIn(page);
  await expect(page.getByText("Signed in as Maria")).toBeVisible();
});

test("small change: live preview, then undo restores the file exactly", async ({ page }) => {
  await signIn(page);
  await askForGreenButton(page);
  await expect(subscribe(page)).toHaveClass(hasClass("bg-emerald-500"), { timeout: 30_000 }); // hot-reloaded

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone — everything is back")).toBeVisible();
  await expect(subscribe(page)).toHaveClass(hasClass("bg-brand"), { timeout: 30_000 });
  expect(read(HEADER)).toBe(originalHeader);
});

test("keep without GitHub: saved locally, editor free, can send later", async ({ page }) => {
  const commitsBefore = Number(git("rev-list", "--count", "HEAD"));
  await signIn(page);
  await askForGreenButton(page);

  await page.getByPlaceholder("Not quite? Say what to adjust…").fill("A bit more lime");
  await page.getByRole("button", { name: "Adjust" }).click();
  await expect(subscribe(page)).toHaveClass(hasClass("bg-lime-500"), { timeout: 30_000 });

  await page.getByRole("button", { name: "Keep it" }).click();
  const card = page.getByTestId("live-change");
  await expect(card.getByText("Saved on this computer")).toBeVisible();
  await expect(card.getByText(/GitHub isn.t connected yet/)).toBeVisible();
  await expect(card.getByRole("button", { name: "Connect GitHub" })).toBeVisible();

  // It's a real commit by the bot, and the change stays live on the site.
  expect(Number(git("rev-list", "--count", "HEAD"))).toBe(commitsBefore + 1);
  expect(git("log", "-1", "--format=%an|%s")).toBe("Vitamir Editor|Make the Subscribe button bright green");
  expect(git("status", "--porcelain", "--", "src/components/site-header.tsx")).toBe("");
  await expect(subscribe(page)).toHaveClass(hasClass("bg-lime-500"));

  // The reported bug: the editor must not stay stuck on this card.
  await card.getByRole("button", { name: "Make another change" }).click();
  await expect(page.getByPlaceholder("e.g. make the Subscribe button green")).toBeVisible();

  // It waits in Requests with a way to send it, and can be rolled back.
  await page.getByRole("button", { name: "Requests" }).click();
  const list = page.getByTestId("requests-list");
  await list.getByText("Not on GitHub yet").first().click();
  await expect(list.getByRole("button", { name: "Send to GitHub" })).toBeVisible();
  await list.getByRole("button", { name: "↩ Roll back" }).click();
  await list.getByRole("button", { name: "Yes, put it back as it was" }).click();
  await expect(list.getByText("Rolled back").first()).toBeVisible();
  await expect(subscribe(page)).toHaveClass(hasClass("bg-brand"), { timeout: 30_000 });
  expect(read(HEADER)).toBe(originalHeader);
});

test("edit text in place", async ({ page }) => {
  await signIn(page);
  await page.getByTitle("Edit text right on the page").click();
  await page.getByRole("heading", { name: "How it works" }).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("How Vitamir works");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("heading", { name: "How Vitamir works" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("It’s live on this page")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone — everything is back")).toBeVisible();
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible({ timeout: 30_000 });
  expect(read(PAGE)).toBe(originalPage);
});

test("ask mode answers without changing anything", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const box = page.getByPlaceholder("e.g. where does this price come from?");
  await box.fill("Where do prices come from?");
  await box.press("Enter");
  await expect(page.getByText("Prices come from src/data/catalog.ts")).toBeVisible();
  await expect(page.getByText("Plan", { exact: true })).toHaveCount(0);
});

test("history shows undone changes", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Requests" }).click();
  await expect(page.getByTestId("requests-list").getByText("Undone").first()).toBeVisible();
});

test("conversations are saved and can be continued later", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const box = page.getByPlaceholder("e.g. where does this price come from?");
  await box.fill("Where do prices come from? (history test)");
  await box.press("Enter");
  await expect(page.getByText("Prices come from src/data/catalog.ts")).toBeVisible();

  await page.getByRole("button", { name: "＋ New" }).click();
  await expect(page.getByText("(history test)")).toHaveCount(0);

  await page.getByRole("button", { name: "🕘 History" }).click();
  await page.getByTestId("chat-history").getByText("Where do prices come from? (history test)").click();
  await expect(page.getByText("Prices come from src/data/catalog.ts")).toBeVisible();

  // Continue the same conversation after a full reload.
  await page.reload();
  await expect(page.getByText("Where do prices come from? (history test)")).toBeVisible();
  await page.getByPlaceholder("e.g. where does this price come from?").fill("And discounts?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Prices come from src/data/catalog.ts")).toHaveCount(2);
});

test("shows which Claude account the AI uses", async ({ page }) => {
  await signIn(page);
  await expect(page.getByText("AI: Fake agent (tests)")).toBeVisible();
});
