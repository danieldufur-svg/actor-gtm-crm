"use client";

import { useFormStatus } from "react-dom";

export function SyncButton({ label = "Sync now" }: { label?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-9 px-3 rounded-md border border-line bg-white text-[13px] font-medium hover:bg-ground disabled:opacity-60"
    >
      {pending ? "Syncing…" : label}
    </button>
  );
}
