"use client";

import { useEffect, useRef, useState } from "react";
import { isWidgetElement, WIDGET_ATTR } from "./dom";

/** An element whose own text can be edited in place (no nested elements with text of their own). */
function editableTarget(el: Element | null): HTMLElement | null {
  let node = el as HTMLElement | null;
  while (node && node !== document.body) {
    if (isWidgetElement(node)) return null;
    const text = node.innerText?.trim();
    const hasOwnText = Array.from(node.childNodes).some((c) => c.nodeType === Node.TEXT_NODE && c.textContent?.trim());
    if (text && hasOwnText && text.length <= 600) return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * "Edit text" mode: click any text on the page, type the new wording, save.
 * The exact before → after goes to the AI, so no conversation is needed.
 */
export function TextEditor({
  onSave,
  onExit,
}: {
  onSave: (el: HTMLElement, before: string, after: string) => void;
  onExit: () => void;
}) {
  const [editing, setEditing] = useState<{ el: HTMLElement; before: string } | null>(null);
  const editingRef = useRef(editing);
  useEffect(() => {
    editingRef.current = editing;
  });

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const current = editingRef.current;
      if (current && current.el.contains(e.target as Node)) return; // clicking inside the text being edited
      if (isWidgetElement(e.target as Element)) return;
      const el = editableTarget(e.target as Element);
      e.preventDefault();
      e.stopPropagation();
      if (!el || current) return;
      el.contentEditable = "true";
      el.dataset.vitamirEditing = "";
      el.focus();
      setEditing({ el, before: el.innerText.trim() });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") (editingRef.current ? cancel : onExit)();
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    document.body.classList.add("vitamir-text-mode");
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("vitamir-text-mode");
      stopEditing();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once per mode
  }, []);

  function stopEditing() {
    const current = editingRef.current;
    if (!current) return;
    current.el.contentEditable = "inherit";
    delete current.el.dataset.vitamirEditing;
  }

  function cancel() {
    const current = editingRef.current;
    if (!current) return;
    current.el.innerText = current.before;
    stopEditing();
    setEditing(null);
  }

  function save() {
    const current = editingRef.current;
    if (!current) return;
    const after = current.el.innerText.trim();
    stopEditing();
    setEditing(null);
    if (after && after !== current.before) onSave(current.el, current.before, after);
  }

  return (
    <div {...{ [WIDGET_ATTR]: "" }} className="fixed inset-x-0 top-4 z-[2147483646] flex justify-center px-4">
      <div className="flex items-center gap-2 rounded-full bg-zinc-900 px-4 py-2 text-sm text-white shadow-lg">
        {editing ? (
          <>
            <span>Type the new text, then</span>
            <button onClick={save} className="rounded-full bg-emerald-500 px-3 py-1 font-medium hover:bg-emerald-400">
              Save
            </button>
            <button onClick={cancel} className="rounded-full bg-white/15 px-3 py-1 hover:bg-white/25">
              Cancel
            </button>
          </>
        ) : (
          <>
            <span>Click any text to edit it</span>
            <button onClick={onExit} className="rounded-full bg-white/15 px-3 py-1 hover:bg-white/25">
              Done (Esc)
            </button>
          </>
        )}
      </div>
    </div>
  );
}
