"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importLeadsAction, type ImportResult } from "@/app/actions";

export function ImportForm({ channel, label = "Import leads" }: { channel?: string; label?: string }) {
  const [state, action, pending] = useActionState<ImportResult, FormData>(importLeadsAction, { status: "idle" });
  return (
    <>
      <form action={action} className="flex flex-wrap gap-3 items-end">
        {channel && <input type="hidden" name="channel" value={channel} />}
        <label className="flex flex-col gap-1 text-xs text-muted">
          Spreadsheet (.csv or .xlsx)
          <input
            type="file"
            name="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            className="text-sm text-ink file:mr-3 file:h-10 file:px-4 file:rounded-md file:border file:border-line file:bg-card file:font-semibold"
          />
        </label>
        <button disabled={pending} className="h-10 px-5 rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold disabled:opacity-60">
          {pending ? "Importing…" : label}
        </button>
      </form>

      {state.status === "error" && <p role="alert" className="text-sm text-quiet">{state.message}</p>}
      {state.status === "done" && (
        <div role="status" className="flex flex-col gap-2 text-sm">
          <p>
            <b className="text-live">{state.created} new {state.created === 1 ? "company" : "companies"}</b> added
            {state.contactsAdded > 0 && `, with ${state.contactsAdded} contacts`}. {state.matched > 0 && `${state.matched} were already in the CRM and left as they are.`}
          </p>
          {state.names.length > 0 && (
            <p className="text-muted text-[13px]">
              {state.names.slice(0, 12).join(" · ")}
              {state.names.length > 12 && ` and ${state.names.length - 12} more`}
            </p>
          )}
          {state.skipped.length > 0 && (
            <p className="text-[13px] text-amber-text">
              Skipped {state.skipped.length} rows: {state.skipped.slice(0, 5).map((s) => `line ${s.line} (${s.reason})`).join(", ")}
            </p>
          )}
          {state.unmapped.length > 0 && <p className="text-[13px] text-muted">Columns not used: {state.unmapped.join(", ")}</p>}
          <Link href="/accounts" className="text-link hover:underline text-[13px] self-start">See them in Companies →</Link>
        </div>
      )}
    </>
  );
}
