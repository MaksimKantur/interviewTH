// Page helpers: element picking, selectors, screenshots.
import type { PageContext } from "@/lib/feedback-types";

export const WIDGET_ATTR = "data-feedback-widget";

export function isWidgetElement(el: Element | null) {
  return !!el?.closest(`[${WIDGET_ATTR}]`);
}

/** A short but precise enough CSS selector for an element. */
export function buildSelector(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node !== document.body && parts.length < 6) {
    if (node.id) {
      parts.unshift(`#${CSS.escape(node.id)}`);
      break;
    }
    const editId = node.getAttribute("data-edit");
    if (editId) {
      parts.unshift(`[data-edit="${editId}"]`);
      break;
    }
    let part = node.tagName.toLowerCase();
    const parent: Element | null = node.parentElement;
    if (parent) {
      const sameTag = Array.from(parent.children).filter((c) => c.tagName === node!.tagName);
      if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    node = parent;
  }
  return parts.join(" > ");
}

export function describeElement(el: Element | null): PageContext {
  const base = {
    url: window.location.pathname + window.location.search,
    title: document.title,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
  };
  if (!el) return { ...base, element: null };

  const hintEl = el.closest("[data-edit]");
  const text = (el as HTMLElement).innerText?.replace(/\s+/g, " ").trim() ?? "";
  return {
    ...base,
    element: {
      selector: buildSelector(el),
      text: text.slice(0, 500),
      html: el.outerHTML.replace(/\s+/g, " ").slice(0, 3000),
      editHint: hintEl?.getAttribute("data-edit") ?? null,
    },
  };
}

/**
 * Screenshot of the visible part of the page with the element outlined.
 * Returns a data URL (JPEG), or null if the capture failed.
 */
export async function captureScreenshot(highlight: Element | null): Promise<string | null> {
  try {
    const { default: html2canvas } = await import("html2canvas-pro");
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    const canvas = await html2canvas(document.body, {
      x: window.scrollX,
      y: window.scrollY,
      width: window.innerWidth,
      height: window.innerHeight,
      windowWidth: document.documentElement.clientWidth,
      windowHeight: window.innerHeight,
      scale,
      logging: false,
      useCORS: true,
      ignoreElements: (node) => node.hasAttribute?.(WIDGET_ATTR),
    });

    if (highlight) {
      const rect = highlight.getBoundingClientRect();
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 4 * scale;
        ctx.strokeRect(
          (rect.left - 4) * scale,
          (rect.top - 4) * scale,
          (rect.width + 8) * scale,
          (rect.height + 8) * scale,
        );
      }
    }
    return canvas.toDataURL("image/jpeg", 0.75);
  } catch (err) {
    console.warn("Screenshot failed", err);
    return null;
  }
}
