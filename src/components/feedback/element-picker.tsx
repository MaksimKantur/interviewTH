"use client";

import { useEffect, useState } from "react";
import { isWidgetElement, WIDGET_ATTR } from "./dom";

type Box = { top: number; left: number; width: number; height: number; label: string };

/** "Point at an element" mode: highlights what's under the cursor; a click selects it. */
export function ElementPicker({
  onPick,
  onCancel,
}: {
  onPick: (el: Element) => void;
  onCancel: () => void;
}) {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    const target = (e: Event) => {
      const el = e.target as Element | null;
      return el && !isWidgetElement(el) && el !== document.body ? el : null;
    };

    const onMove = (e: MouseEvent) => {
      const el = target(e);
      if (!el) return setBox(null);
      const r = el.getBoundingClientRect();
      const hint = el.closest("[data-edit]")?.getAttribute("data-edit");
      setBox({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
        label: hint ? hint.split("#").pop()! : el.tagName.toLowerCase(),
      });
    };
    const onClick = (e: MouseEvent) => {
      const el = target(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      onPick(el);
    };
    // Block link navigation and button presses while picking.
    const swallow = (e: Event) => {
      if (target(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };

    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("mousedown", swallow, true);
    document.addEventListener("submit", swallow, true);
    document.addEventListener("keydown", onKey);
    document.body.style.cursor = "crosshair";
    return () => {
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("mousedown", swallow, true);
      document.removeEventListener("submit", swallow, true);
      document.removeEventListener("keydown", onKey);
      document.body.style.cursor = "";
    };
  }, [onPick, onCancel]);

  return (
    <div {...{ [WIDGET_ATTR]: "" }}>
      <div className="fixed inset-x-0 top-4 z-[2147483646] flex justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-zinc-900 px-4 py-2 text-sm text-white shadow-lg">
          <span>Click the thing you want to change</span>
          <button
            onClick={onCancel}
            className="rounded-full bg-white/15 px-3 py-1 hover:bg-white/25"
          >
            Cancel (Esc)
          </button>
        </div>
      </div>
      {box && (
        <div
          className="pointer-events-none fixed z-[2147483645] rounded-sm border-2 border-rose-600 bg-rose-500/10 transition-all duration-75"
          style={{ top: box.top - 2, left: box.left - 2, width: box.width + 4, height: box.height + 4 }}
        >
          <span
            className={`absolute left-0 whitespace-nowrap rounded bg-rose-600 px-1.5 py-0.5 text-xs text-white ${
              box.top < 28 ? "-bottom-6" : "-top-6"
            }`}
          >
            {box.label}
          </span>
        </div>
      )}
    </div>
  );
}
