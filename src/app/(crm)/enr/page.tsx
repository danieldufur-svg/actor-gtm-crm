import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getEnrFirms } from "@/lib/queries";
import { ENR_MIN_SHARE, formatRevenue } from "@/lib/enr";
import { categoryLabel } from "@/lib/outreach";
import { STAGE_LABEL } from "@/lib/pipeline";
import { stageLabelOf } from "@/lib/rentals";
import { EnrImportForm } from "./enr-import-form";
import { moveEnrToSales } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";

type SearchParams = Promise<{ label?: string }>;

const FILTERS = [
  { id: "", label: "All" },
  { id: "petroleum", label: "Petroleum" },
  { id: "data_centers", label: "Data centers" },
];

export default function EnrPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl">ENR Top 400 · petroleum &amp; data centers</h1>
        <span className="text-sm text-muted max-w-[780px]">
          The largest US contractors by 2025 construction revenue, kept only when at least {ENR_MIN_SHARE}% of revenue is
          industrial/petroleum work (labelled <b className="text-ink">Petroleum</b>) or telecom work, which ENR counts as
          transmission lines, towers and data centers (labelled <b className="text-ink">Data centers</b>). Each one is a
          Prospect on the Sales pipeline.
        </span>
      </header>

      <section className="bg-card border border-line rounded-[4px] px-5 py-4 flex flex-col gap-3 max-w-[900px]">
        <h2 className="font-display text-[17px]">Import the list</h2>
        <p className="text-[13px] text-muted">
          Columns: <code>rank</code>, <code>firm</code>, <code>revenue</code>, <code>industrial_petroleum</code>, <code>telecom</code> (the other
          market columns are optional). Uploading again updates the firms and skips companies already in the CRM.
        </p>
        <EnrImportForm />
      </section>

      <Suspense fallback={<p className="text-muted text-sm">Loading…</p>}>
        <Firms searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Firms({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { label = "" } = await searchParams;
  const all = await getEnrFirms();
  const rows = label ? all.filter((r) => r.category === label) : all;
  if (all.length === 0) return <p className="text-sm text-muted">No list imported yet.</p>;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="flex gap-2">
          {FILTERS.map((f) => {
            const n = f.id ? all.filter((r) => r.category === f.id).length : all.length;
            const on = f.id === label;
            return (
              <Link key={f.id} href={f.id ? `/enr?label=${f.id}` : "/enr"} className={`h-8 px-3 inline-flex items-center rounded-full border text-[13px] ${on ? "bg-brand border-brand text-white" : "border-line bg-card hover:bg-soft"}`}>
                {f.label} <span className="ml-1.5 font-mono text-[12px] opacity-80">{n}</span>
              </Link>
            );
          })}
        </div>
        <div className="flex gap-3 items-center">
          {all.some((r) => r.pipeline === "demo") && (
            <form action={moveEnrToSales}><SubmitButton label="Move all to Sales pipeline" pendingLabel="Moving…" /></form>
          )}
          <a href="/enr/export" className="text-[13px] text-link underline">Download as spreadsheet (.csv)</a>
        </div>
      </div>
      <div className="bg-card border border-line rounded-[4px] overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-[11px] uppercase tracking-[.06em] text-muted">
            <tr className="border-b border-line text-left">
              <th className="px-3 py-2 font-medium">Rank</th>
              <th className="px-3 py-2 font-medium">Firm</th>
              <th className="px-3 py-2 font-medium">HQ</th>
              <th className="px-3 py-2 font-medium text-right">Revenue</th>
              <th className="px-3 py-2 font-medium text-right">Indus./pet.</th>
              <th className="px-3 py-2 font-medium text-right">Telecom</th>
              <th className="px-3 py-2 font-medium">Label</th>
              <th className="px-3 py-2 font-medium">Stage</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ f, stage, category, pipeline, salesStage }) => (
              <tr key={f.id} className="border-b border-line last:border-0">
                <td className="px-3 py-2 font-mono text-muted">{f.rank}</td>
                <td className="px-3 py-2">
                  {f.accountId ? <Link href={`/accounts/${f.accountId}`} className="hover:underline">{f.name}</Link> : f.name}
                </td>
                <td className="px-3 py-2 text-muted">{f.location}</td>
                <td className="px-3 py-2 font-mono text-right">{formatRevenue(f.revenueMil)}</td>
                <td className={`px-3 py-2 font-mono text-right ${f.industrialPetroleumPct >= ENR_MIN_SHARE ? "text-ink" : "text-muted"}`}>{f.industrialPetroleumPct}%</td>
                <td className={`px-3 py-2 font-mono text-right ${f.telecomPct >= ENR_MIN_SHARE ? "text-ink" : "text-muted"}`}>{f.telecomPct}%</td>
                <td className="px-3 py-2">{category && <span className="bg-blue-soft text-blue-text px-[7px] py-0.5 rounded text-xs">{categoryLabel(category)}</span>}</td>
                <td className="px-3 py-2 text-muted">{pipeline === "sales" ? `Sales · ${stageLabelOf("sales", salesStage ?? "prospect")}` : stage ? STAGE_LABEL[stage] : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted">Source: ENR Top 400 Contractors (Engineering News-Record), from the list you uploaded. For internal prospecting only.</p>
    </section>
  );
}
