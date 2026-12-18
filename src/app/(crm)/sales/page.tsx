import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getPipeline } from "@/lib/queries";
import { PipelineBoard } from "@/components/pipeline-board";
import { NewLeadButton } from "@/components/lead-controls";
import { SALES_STAGES } from "@/lib/rentals";

export default function SalesPage() {
  return (
    <>
      <header className="flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-semibold">Sales pipeline</h1>
          <span className="text-sm text-muted">Selling Actor units · prospect → won</span>
        </div>
        <NewLeadButton pipeline="sales" />
      </header>
      <Suspense fallback={<p className="text-muted">Loading sales…</p>}>
        <SalesData />
      </Suspense>
    </>
  );
}

async function SalesData() {
  await connection();
  const p = await getPipeline(new Date(), {}, "sales");
  const unitsWon = p.cards.filter((c) => c.stage === "won").reduce((n, c) => n + c.machines, 0);
  const open = p.cards.filter((c) => !["won", "lost"].includes(c.stage)).reduce((n, c) => n + c.machines, 0);
  return (
    <>
      {p.hasSample && (
        <p className="text-xs bg-amber-soft rounded-md px-3 py-2 self-start">
          Includes sample data (marked <b>Sample</b>). Move a company here from its page (<b>Pipeline</b> dropdown) or add one with <b>+ New sales deal</b>.
        </p>
      )}
      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {SALES_STAGES.map((s) => (
          <div key={s.id} className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
            <span className="text-xs text-muted">{s.label}</span>
            <span className="font-mono text-[26px] font-medium">{p.rentalCounts[s.id] ?? 0}</span>
          </div>
        ))}
        <div className="bg-inverse text-white rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
          <span className="text-xs text-[#C9CBD0]">Machines in won deals</span>
          <span className="font-mono text-[26px] font-medium text-amber">{unitsWon}</span>
          <span className="text-xs text-[#C9CBD0]">{open} more in open deals</span>
        </div>
      </section>
      {p.cards.length === 0 ? (
        <p className="text-sm text-muted">
          No sales deals yet. Add one with <b>+ New sales deal</b>, or open any company and set its pipeline to Sales pipeline.{" "}
          <Link href="/" className="text-link underline">Back to the Demos pipeline</Link>
        </p>
      ) : (
        <PipelineBoard cards={p.cards} kind="sales" />
      )}
    </>
  );
}
