"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importEnrAction, type EnrImportResult } from "@/app/actions";

export function EnrImportForm() {
  const [state, action, pending] = useActionState<EnrImportResult, FormData>(importEnrAction, { status: "idle" });
  return (
    <>
      <form action={action} className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3 items-end">
          <label className="flex flex-col gap-1 text-xs text-muted">
            ENR spreadsheet (.csv or .xlsx)
            <input type="file" name="file" accept=".csv,.xlsx" className="text-sm text-ink file:mr-3 file:h-10 file:px-4 file:rounded-md file:border file:border-line file:bg-card file:text-ink file:font-semibold" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            List year
            <input name="year" type="number" defaultValue={2026} className="h-10 w-24 rounded-md border border-line bg-ground px-3 text-sm text-ink" />
          </label>
          <button disabled={pending} className="h-10 px-5 rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold disabled:opacity-60">
            {pending ? "Importing…" : "Import petroleum + data center firms"}
          </button>
        </div>
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">or paste the CSV</summary>
          <textarea name="csv" rows={4} className="mt-2 w-full rounded-md border border-line bg-ground p-2 font-mono text-[12px] text-ink" />
        </details>
      </form>
      {state.status === "error" && <p role="alert" className="text-sm text-quiet">{state.message}</p>}
      {state.status === "done" && (
        <p role="status" className="text-sm">
          Read {state.read} firms; kept <b className="text-live">{state.kept}</b> with petroleum or telecom work.{" "}
          {state.leadsCreated} new leads on the Demos pipeline{state.labelled > 0 && `, ${state.labelled} existing companies labelled`}.{" "}
          <Link href="/?source=enr_top_400" className="text-link underline">See them on the pipeline →</Link>
        </p>
      )}
    </>
  );
}
