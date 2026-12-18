"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({ label, pendingLabel, primary }: { label: string; pendingLabel?: string; primary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`h-9 px-4 rounded-md text-sm font-semibold disabled:opacity-60 ${primary ? "bg-brand hover:bg-brand-dark text-white" : "border border-line bg-white"}`}
    >
      {pending ? pendingLabel ?? "Saving…" : label}
    </button>
  );
}
