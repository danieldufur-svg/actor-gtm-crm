import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getPipeline } from "@/lib/queries";
import { PipelineBoard } from "@/components/pipeline-board";
import { NewLeadButton } from "@/components/lead-controls";
import { RENTAL_STAGES } from "@/lib/rentals";

export default function RentalsPage() {
  return (
    <>
      <header className="flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-semibold">Machine rental pipeline</h1>
          <span className="text-sm text-muted">Actor Fleet · contractors renting Actor-equipped machines · inquiry → on rent</span>
        </div>
        <NewLeadButton pipeline="rental" />
      </header>
      <Suspense fallback={<p className="text-muted">Loading rentals…</p>}>
        <RentalData />
      </Suspense>
    </>
  );
}

async function RentalData() {
  await connection();
  const p = await getPipeline(new Date(), {}, "rental");
  const machinesOut = p.cards.filter((c) => c.stage === "on_rent").reduce((n, c) => n + c.machines, 0);
  return (
    <>
      {p.hasSample && (
        <p className="text-xs bg-amber-soft rounded-md px-3 py-2 self-start">
          Includes sample data (marked <b>Sample</b>). Move a company here from its page (<b>Pipeline</b> dropdown) or add one with <b>+ New rental customer</b>.
        </p>
      )}
      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {RENTAL_STAGES.map((s) => (
          <div key={s.id} className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
            <span className="text-xs text-muted">{s.label}</span>
            <span className="font-mono text-[26px] font-medium">{p.rentalCounts[s.id] ?? 0}</span>
          </div>
        ))}
        <div className="bg-inverse text-white rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
          <span className="text-xs text-[#C9CBD0]">Machines out on rent</span>
          <span className="font-mono text-[26px] font-medium text-amber">{machinesOut}</span>
          <span className="text-xs text-[#C9CBD0]">each one is a demo on a real site</span>
        </div>
      </section>
      {p.cards.length === 0 ? (
        <p className="text-sm text-muted">
          No rental customers yet. Add one with <b>+ New rental customer</b>, or open any company and set its pipeline to Machine rental pipeline.{" "}
          <Link href="/" className="text-link underline">Back to the Demos pipeline</Link>
        </p>
      ) : (
        <PipelineBoard cards={p.cards} kind="rental" />
      )}
    </>
  );
}
