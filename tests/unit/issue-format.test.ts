import { describe, expect, it } from "vitest";
import { commitMessage, largeIssueBody, prBody, quote, slugify, smallIssueBody, SUBTASKS_PLACEHOLDER } from "@/lib/issue-format";
import type { IssueInput } from "@/lib/issue-format";

const input: IssueInput = {
  author: "Maria",
  screenshotUrl: "https://example.com/s.jpg",
  conversation: [
    { role: "user", content: "make it `green` <b>now</b>" },
    { role: "assistant", content: "Sure" },
  ],
  context: {
    url: "/",
    title: "Home",
    viewport: "1280×800",
    element: { selector: "header > a", text: "Subscribe", html: "<a>Subscribe</a>", editHint: "src/components/site-header.tsx#header" },
  },
  draft: {
    size: "small",
    sizeReason: "x",
    title: "Make the button green",
    description: "Change the color.",
    acceptanceCriteria: ["Button is green", "Hover visible"],
    subtasks: [],
  },
};

describe("issue format", () => {
  it("escapes markup in user text", () => {
    expect(quote("a `b` <script>")).toBe("a ˋbˋ &lt;script>");
  });
  it("builds a small issue with checklist, location, screenshot and conversation", () => {
    const body = smallIssueBody(input);
    expect(body).toContain("Requested by **Maria**");
    expect(body).toContain("- [ ] Button is green");
    expect(body).toContain("`src/components/site-header.tsx#header`");
    expect(body).toContain("![screenshot](https://example.com/s.jpg)");
    expect(body).toContain("make it ˋgreenˋ &lt;b>now&lt;/b>");
    expect(body).not.toContain("<b>now");
  });
  it("leaves a placeholder for subtask links in large issues", () => {
    expect(largeIssueBody(input)).toContain(SUBTASKS_PLACEHOLDER);
  });
  it("links the PR to its issue", () => {
    expect(prBody({ issueNumber: 7, author: "Maria", summary: "Did it", files: ["a.ts"] })).toMatch(/^Closes #7/);
  });
  it("attributes commits to the requester and Claude", () => {
    const msg = commitMessage({ title: "Make it green", author: "Maria", issueNumber: 7 });
    expect(msg.split("\n")[0]).toBe("Make it green");
    expect(msg).toContain("Requested by Maria via Vitamir Editor.");
    expect(msg).toContain("Refs #7");
    expect(msg.trim().endsWith("Co-Authored-By: Claude <noreply@anthropic.com>")).toBe(true);
  });
  it("makes branch-safe slugs", () => {
    expect(slugify('Change text "Ваши" to "Your vitamins!"')).toBe("change-text-to-your-vitamins");
    expect(slugify("Ваши витамины")).toBe("change");
    expect(slugify("a".repeat(100)).length).toBeLessThanOrEqual(40);
  });
});
