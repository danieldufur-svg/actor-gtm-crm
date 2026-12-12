import { Suspense } from "react";
import { connection } from "next/server";
import { getPipeline, type PipelineCard } from "@/lib/queries";
import { conversion, formatAgo, STAGE_LABEL, STAGE_ORDER } from "@/lib/pipeline";

export default function PipelinePage() {
  return (
    <>
      <header className="flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-semibold">Pipeline</h1>
          <span className="text-sm text-muted">Bay Area · lead → live</span>
        </div>
      </header>
      <Suspense fallback={<p className="text-muted">Loading pipeline…</p>}>
        <PipelineData />
      </Suspense>
    </>
  );
}

async function PipelineData() {
  await connection(); // always fresh: heartbeats change by the minute
  const now = new Date();
  const p = await getPipeline(now);
  const f = p.funnel;

  return (
    <>
      {p.hasSample && (
        <p className="text-xs bg-amber-soft rounded-md px-3 py-2 self-start">
          Includes sample data (marked <b>Sample</b>). Real leads come in via <code>npm run import:leads</code>.
        </p>
      )}

      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        <Kpi label="Sourced" value={f.sourced} note={`${p.kpis.fromPermits} from permits`} />
        <Kpi label="Contacted" value={f.contacted} note={pct(f.sourced, f.contacted)} />
        <Kpi label="Site visits" value={f.site_visit} note={pct(f.contacted, f.site_visit)} />
        <Kpi label="Closed" value={f.closed} note={pct(f.site_visit, f.closed)} />
        <Kpi
          label="Live machines"
          value={p.kpis.liveMachines}
          note={p.kpis.quietMachines ? `${p.kpis.quietMachines} quiet > 48h` : "none quiet"}
          noteClass={p.kpis.quietMachines ? "text-quiet" : undefined}
        />
        <div className="bg-ink text-white rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
          <span className="text-xs text-[#C9CBD0]">Operator data · 7d</span>
          <span className="font-mono text-[26px] font-medium text-amber">{Math.round(p.kpis.dataHours7d)} h</span>
          <span className="text-xs text-[#C9CBD0]">across {p.kpis.liveMachines} machines</span>
        </div>
      </section>

      <section className="flex gap-3 overflow-x-auto pb-1" aria-label="Pipeline board">
        {STAGE_ORDER.map((s) => (
          <div key={s} className="flex-[1_0_170px] flex flex-col gap-2.5">
            <div className={`flex justify-between text-xs font-semibold tracking-[.06em] uppercase ${s === "live" ? "text-live" : "text-muted"}`}>
              <span>{STAGE_LABEL[s]}</span>
              <span>{p.byStage[s].length}</span>
            </div>
            {p.byStage[s].map((c) => (
              <Card key={c.id} c={c} />
            ))}
          </div>
        ))}
      </section>

      <section className="flex flex-wrap gap-4">
        <div className="flex-[3_1_520px] min-w-0 bg-white border border-line rounded-[10px]">
          <div className="flex justify-between items-center px-4 py-3.5">
            <h2 className="font-display text-[17px] font-semibold">New permit signals</h2>
            <span className="text-xs text-muted">City open data (sample until connected)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-separate border-spacing-0">
              <thead>
                <tr className="text-[11px] tracking-[.06em] uppercase text-muted bg-[#FAF9F6] text-left">
                  <th scope="col" className="px-3 py-2.5 font-semibold border-b border-line">Permit</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold border-b border-line">City</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold border-b border-line">Scope</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold border-b border-line">Contractor</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold border-b border-line">Status</th>
                </tr>
              </thead>
              <tbody>
                {p.permits.map((r) => (
                  <tr key={r.id} className="[&>td]:px-3 [&>td]:py-2.5 [&>td]:border-b [&>td]:border-line last:[&>td]:border-b-0">
                    <td className="font-mono">{r.permitNumber}</td>
                    <td>{r.city}</td>
                    <td>{r.scope}</td>
                    <td>
                      {r.contractorName} <span className="text-muted">· {r.contractorLicense}</span>
                    </td>
                    <td className={r.inPipeline ? "text-live" : "text-link"}>{r.inPipeline ? "In pipeline" : "New lead"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex-[2_1_320px] min-w-0 bg-white border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-3">
          <div className="flex justify-between items-center">
            <h2 className="font-display text-[17px] font-semibold">Machine health</h2>
            <span className="text-xs text-muted">Telematics: mock feed</span>
          </div>
          {p.health.map((h) => (
            <div
              key={h.id}
              className={`flex justify-between gap-3 text-[13px] ${h.quiet ? "bg-quiet-soft -mx-2 px-2 py-2 rounded-md" : ""}`}
            >
              <span>
                {h.label} · {h.account}
              </span>
              <span className={`font-mono ${h.quiet ? "text-quiet" : "text-live"}`}>
                ● {h.quiet ? `quiet ${formatAgo(h.lastHeartbeatAt, now)}` : formatAgo(h.lastHeartbeatAt, now)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function pct(from: number, to: number) {
  const c = conversion(from, to);
  return c === null ? "—" : `${c}% of previous`;
}

function Kpi({ label, value, note, noteClass }: { label: string; value: number; note: string; noteClass?: string }) {
  return (
    <div className="bg-white border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      <span className="font-mono text-[26px] font-medium">{value}</span>
      <span className={`text-xs ${noteClass ?? "text-muted"}`}>{note}</span>
    </div>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  permit: "Permit",
  cslb: "CSLB",
  places: "Places",
  dealer_network: "Dealer network",
  walk_up: "Walk-up",
  referral: "Referral",
  fleet_rental: "Fleet renter",
  manual_import: "Import",
};

function Card({ c }: { c: PipelineCard }) {
  const live = c.stage === "live";
  return (
    <article className={`bg-white border rounded-lg p-3 flex flex-col gap-2 ${live ? "border-[#BFE3CD]" : "border-line"}`}>
      <div className="flex justify-between gap-2 items-start">
        <b className="text-sm">{c.name}</b>
        {c.isSample && <span className="text-[10px] uppercase tracking-wide text-muted">Sample</span>}
      </div>
      <div className="flex gap-1.5 flex-wrap text-[11px]">
        <span className="bg-amber-soft px-[7px] py-0.5 rounded">
          {SOURCE_LABEL[c.source]}
          {c.city ? ` · ${c.city}` : ""}
        </span>
        <span className="bg-[#EEF1F6] px-[7px] py-0.5 rounded capitalize">{c.type.replace("_", " ")}</span>
        {c.streaming > 0 && <span className="bg-live-soft text-live px-[7px] py-0.5 rounded">● {c.streaming} streaming</span>}
        {c.quiet > 0 && <span className="bg-quiet-soft text-quiet px-[7px] py-0.5 rounded">● {c.quiet} quiet</span>}
      </div>
      {c.nextStep && <span className="text-xs text-muted">Next: {c.nextStep}</span>}
    </article>
  );
}
