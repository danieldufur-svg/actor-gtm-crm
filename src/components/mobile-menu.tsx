"use client";

import { useState } from "react";

/** Phones: a slim top bar; the links open under a Menu button and close after you pick one. */
export function MobileMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-6 shrink-0 rounded-md bg-ink" aria-hidden="true" />
          <div className="flex flex-col leading-tight min-w-0">
            <span className="font-display text-[16px] truncate">Actor Labs GTM CRM</span>
            <span className="text-[11px] text-muted truncate">Prototype · not an official Actor product</span>
          </div>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="h-10 px-4 shrink-0 rounded-md border border-line bg-card text-sm font-semibold"
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>
      {open && (
        <div onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>{children}</div>
      )}
    </div>
  );
}
