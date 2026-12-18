"use client";

import { useState, useTransition } from "react";
import { removeContact } from "@/app/actions";

/** Two clicks to remove a person: the first asks, the second removes. Their past calls stay on the company timeline. */
export function RemoveContactButton({ id, name }: { id: string; name: string }) {
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-label={armed ? `Confirm removing ${name}` : `Remove ${name}`}
      disabled={pending}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          setTimeout(() => setArmed(false), 4000);
          return;
        }
        start(async () => { await removeContact(id); });
      }}
      className={`text-xs self-start ${armed ? "text-quiet font-semibold" : "text-muted hover:text-quiet"}`}
    >
      {pending ? "Removing…" : armed ? `Click again to remove ${name}` : "Remove"}
    </button>
  );
}
