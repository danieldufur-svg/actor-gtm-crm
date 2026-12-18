import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { runEnrichColumnAction } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { getEnrichTable } from "@/lib/queries";
import { ENRICH_COLUMNS } from "@/lib/enrich";
import { enrichMode } from "@/integrations/enrich";

type SearchParams = Promise<{ pipeline?: string }>;
const PIPES = [
  { id: "", label: "All" },
  { id: "demo", label: "Demos" },
  { id: "sales", label: "Sales" },
  { id: "rental", label: "Rental" },
];

export default function EnrichPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl">Enrich (Clay)</h1>
        <span className="text-sm text-muted max-w-[780px]">
          A table of your companies with columns you run, Clay-style. Press <b className="text-ink">Run</b> on a column to fill it for every
          company. The <b className="text-ink">First line</b> column goes straight into the automation emails as <code>{"{first_line}"}</code>.
        </span>
      </header>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Table searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Table({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { pipeline = "" } = await searchParams;
  const rows = await getEnrichTable(pipeline || undefined);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex gap-2">
        {PIPES.map((p) => (
          <Link key={p.id} href={p.id ? `/enrich?pipeline=${p.id}` : "/enrich"} className={`h-8 px-3 inline-flex items-center rounded-full border text-[13px] ${pipeline === p.id ? "bg-brand border-brand text-white" : "border-line bg-card hover:bg-soft"}`}>
            {p.label}
          </Link>
        ))}
        <span className="text-[13px] text-muted self-center ml-2 font-mono">{rows.length} companies</span>
      </div>
      <div className="bg-card border border-line rounded-[4px] overflow-x-auto">
        <table className="w-full text-[13px] min-w-[1100px]">
          <thead>
            <tr className="border-b border-line text-left align-top">
              <th className="px-3 py-2.5 font-medium text-[11px] uppercase tracking-[.06em] text-muted w-[200px]">Company</th>
              {ENRICH_COLUMNS.map((c) => {
                const mode = enrichMode(c.id);
                return (
                  <th key={c.id} className="px-3 py-2.5 font-normal">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] uppercase tracking-[.06em] text-muted font-medium flex items-center gap-1.5">
                        {c.label}
                        <span className={`text-[10px] normal-case tracking-normal px-1.5 rounded ${mode === "mock" ? "bg-amber-soft text-amber-text" : "bg-live-soft text-live"}`}>
                          {mode === "mock" ? "Mock" : c.live}
                        </span>
                      </span>
                      <form action={runEnrichColumnAction.bind(null, c.id)}>
                        <SubmitButton label="Run" pendingLabel="Running…" />
                      </form>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 align-top">
                <td className="px-3 py-2">
                  <Link href={`/accounts/${r.id}`} className="hover:underline">{r.name}</Link>
                  {r.city && <div className="text-[11px] text-muted">{r.city}</div>}
                </td>
                {ENRICH_COLUMNS.map((c) => {
                  const cell = r.cells[c.id];
                  return (
                    <td key={c.id} className={`px-3 py-2 ${c.id === "research" || c.id === "first_line" ? "max-w-[280px]" : ""}`}>
                      {cell?.value ? (
                        <span className={c.id === "website" || c.id === "email_pattern" ? "font-mono text-[12px]" : ""}>
                          {cell.value}
                          {cell.mode === "mock" && (c.id === "website" || c.id === "email_pattern") && <span className="text-amber-text"> (guess)</span>}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted">
        Mock columns use only what the CRM already knows (category, city, machines, notes) and guess websites from the name. Add
        HUNTER_API_KEY (website, email pattern) and ANTHROPIC_API_KEY (research, first line) in Vercel to switch them to live.
      </p>
    </section>
  );
}
