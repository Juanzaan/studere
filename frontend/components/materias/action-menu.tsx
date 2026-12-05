"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

export type ActionMenuItem = {
  label: string;
  onSelect: () => void;
  /** Red, for destructive actions. */
  danger?: boolean;
  /** Set for an on/off item (`menuitemcheckbox`). */
  checked?: boolean;
};

/**
 * A "⋯" button that opens a small menu. Keyboard: Enter/Space/ArrowDown open
 * it on the first item, arrows/Home/End move, Escape closes and returns to the
 * button, Tab closes. A click outside closes it.
 */
export function ActionMenu({ label, items, align = "right" }: { label: string; items: ActionMenuItem[]; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const itemsOf = () => Array.from(rootRef.current?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? []);

  useEffect(() => {
    if (!open) return;
    itemsOf()[0]?.focus();
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  function onMenuKey(e: React.KeyboardEvent) {
    const list = itemsOf();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const focus = (i: number) => list[(i + list.length) % list.length]?.focus();
    if (e.key === "ArrowDown") { e.preventDefault(); focus(index + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); focus(index - 1); }
    else if (e.key === "Home") { e.preventDefault(); focus(0); }
    else if (e.key === "End") { e.preventDefault(); focus(list.length - 1); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); buttonRef.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); }
        }}
        className="tap flex h-8 w-8 items-center justify-center rounded-btn border border-c-border bg-c-surface text-c-muted transition-colors hover:bg-c-surface-2 hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className={`absolute top-full z-40 mt-1 min-w-[200px] rounded-card border border-c-border bg-c-surface p-1 shadow-card animate-fade-in-scale ${align === "right" ? "right-0" : "left-0"}`}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              data-menu-item
              role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={item.checked}
              tabIndex={-1}
              onClick={() => {
                setOpen(false);
                buttonRef.current?.focus();
                item.onSelect();
              }}
              className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-btn px-3 text-left text-[13px] outline-hidden transition-colors focus-visible:bg-c-surface-2 lg:min-h-9 lg:text-[12px] ${
                item.danger ? "text-c-red hover:bg-c-red-soft focus-visible:bg-c-red-soft" : "text-c-text hover:bg-c-surface-2"
              }`}
            >
              {item.label}
              {item.checked !== undefined && (
                <span aria-hidden="true" className={`h-3.5 w-3.5 rounded-[4px] border ${item.checked ? "border-c-blue bg-c-blue" : "border-c-border"}`} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
