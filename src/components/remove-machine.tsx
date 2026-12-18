"use client";

import { useState, useTransition } from "react";
import { removeMachine } from "@/app/actions";

/** Two clicks to remove a machine: the first asks, the second removes. */
export function RemoveMachineButton({ id, name }: { id: string; name: string }) {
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
        start(async () => { await removeMachine(id); });
      }}
      className={`text-xs ${armed ? "text-quiet font-semibold" : "text-muted hover:text-quiet"}`}
    >
      {pending ? "Removing…" : armed ? "Click again to remove" : "Remove"}
    </button>
  );
}
