"use client";

import { useState, useTransition } from "react";
import { deleteCompany } from "@/app/actions";

/** Two clicks to delete a company and everything on it (people, machines, timeline). It can't be undone. */
export function DeleteCompanyButton({ id, name }: { id: string; name: string }) {
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          setTimeout(() => setArmed(false), 5000);
          return;
        }
        start(async () => { await deleteCompany(id); });
      }}
      className={`h-9 px-3 rounded-md border text-[13px] ${armed ? "border-quiet text-quiet font-semibold" : "border-line text-muted hover:text-quiet"}`}
    >
      {pending ? "Deleting…" : armed ? `Click again to delete ${name} for good` : "Delete company"}
    </button>
  );
}
