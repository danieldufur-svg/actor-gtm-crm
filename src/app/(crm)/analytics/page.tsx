import { Suspense } from "react";
import { connection } from "next/server";
import { getAnalytics } from "@/lib/queries";
import { rate } from "@/lib/analytics";
import { STAGE_LABEL, STAGE_ORDER } from "@/lib/pipeline";
import { RENTAL_STAGES } from "@/lib/rentals";
import { BarChart, LineChart } from "@/components/charts";

const SOURCE: Record<string, string> = {
  permit: "City permits", cslb: "CSLB list", places: "Places", dealer_network: "Dealer network", walk_up: "Walk-up",
  referral: "Referral", fleet_rental: "Fleet rental", manual_import: "Imports & phone", job_posting: "Operator job openings",
  website_demo: "Website demo", instagram_ad: "Instagram ad", enr_ad: "ENR ad", enr_top_400: "ENR Top 400",
};

export default function AnalyticsPage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold">Analytics</h1>
        <span className="text-sm text-muted">What the founders ask about: is the funnel converting, which channels work, and how many machines are sending data</span>
      </header>
      <Suspense fallback={<p className="text-muted">Loading analytics…</p>}>
        <AnalyticsData />
      </Suspense>
    </>
  );
}

function Mock() {
  return <span className="text-[10px] uppercase tracking-wide font-semibold bg-amber-soft px-1.5 py-0.5 rounded">Mock</span>;
}

function Tile({ label, value, note, dark, mock }: { label: string; value: string | number; note?: string; dark?: boolean; mock?: boolean }) {
  return (
    <div className={`rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5 ${dark ? "bg-inverse text-white" : "bg-card border border-line"}`}>
      <span className={`text-xs flex items-center gap-1.5 ${dark ? "text-[#C9CBD0]" : "text-muted"}`}>{label}{mock && <Mock />}</span>
      <span className={`font-mono text-[26px] font-medium ${dark ? "text-amber" : ""}`}>{value}</span>
      {note && <span className={`text-xs ${dark ? "text-[#C9CBD0]" : "text-muted"}`}>{note}</span>}
    </div>
  );
}

function Card({ title, sub, mock, children }: { title: string; sub?: string; mock?: boolean; children: React.ReactNode }) {
  return (
    <section className="bg-card border border-line rounded-[10px] p-4 flex flex-col gap-3 min-w-0">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-display text-[17px] font-semibold flex items-center gap-2">{title}{mock && <Mock />}</h2>
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </div>
      {children}
    </section>
  );
}

const pct = (v: number | null) => (v === null ? "—" : `${v}%`);

async function AnalyticsData() {
  await connection();
  const a = await getAnalytics(new Date());
  const f = a.funnel;
  const top = Math.max(f.sourced, 1);
  const totalOutreach = a.outreach.reduce((n, p) => n + p.value, 0);

  return (
    <>
      <p className="text-xs bg-amber-soft rounded-md px-3 py-2 self-start">
        Current counts come from the CRM (including Sample companies). Charts marked <b>Mock</b> show made-up history
        until there&apos;s enough real activity to plot.
      </p>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        <Tile label="Lead → live" value={pct(rate(f.live, f.sourced))} note={`${f.live} of ${f.sourced} leads have a machine sending data`} />
        <Tile label="Machines in play" value={a.machinesInPlay} note="at site visit or closed" />
        <Tile label="Machines installed" value={a.machinesInstalled} note={`${a.liveMachines} live · ${a.quietMachines} quiet > 48h`} />
        <Tile label="Connect rate" value={pct(a.connectRate)} note="outreach where you talked to someone" mock={a.outreachIsMock} />
        <Tile label="Deals gone quiet" value={a.quietDeals} note="no touch in 14+ days" />
        <Tile dark label="Operator data · 7d" value={`${Math.round(a.dataHours7d)} h`} note={`from ${a.liveMachines} live machines`} />
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(420px,1fr))] max-sm:grid-cols-1 gap-4">
        <Card title="Funnel: lead → live" sub={`Demos pipeline · ${a.leads} companies · each bar counts everyone who reached that stage`}>
          <ul className="flex flex-col gap-2.5">
            {STAGE_ORDER.map((s, i) => {
              const n = f[s], prev = i ? f[STAGE_ORDER[i - 1]] : null;
              return (
                <li key={s} className="grid grid-cols-[92px_1fr_92px] items-center gap-3 text-sm">
                  <span className={s === "live" ? "text-live font-semibold" : ""}>{STAGE_LABEL[s]}</span>
                  <span className="h-5 bg-ground rounded overflow-hidden" title={`${n} reached ${STAGE_LABEL[s]}`}>
                    <span className={`block h-full rounded ${s === "live" ? "bg-live" : "bg-amber"}`} style={{ width: `${(n / top) * 100}%`, minWidth: n ? 4 : 0 }} />
                  </span>
                  <span className="font-mono text-right">
                    {n}
                    {prev !== null && <span className="text-xs text-muted"> · {pct(rate(n, prev))}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <span className="text-xs text-muted">The % is the step conversion from the stage above.</span>
        </Card>

        <Card title="Days spent per stage" sub="Median days from one stage to the next" mock>
          <ul className="flex flex-col gap-2.5">
            {a.mock.daysToStage.map((d) => (
              <li key={d.stage} className="grid grid-cols-[1fr_auto] gap-3 items-center text-sm border-b border-line pb-2 last:border-0">
                <span>{d.label}</span>
                <span className="font-mono">{d.days} d</span>
              </li>
            ))}
            <li className="grid grid-cols-[1fr_auto] gap-3 text-sm font-semibold">
              <span>Lead to live, end to end</span>
              <span className="font-mono">{a.mock.daysToStage.reduce((n, d) => n + d.days, 0)} d</span>
            </li>
          </ul>
          <span className="text-xs text-muted">Real numbers come from stage-move history once deals have moved through.</span>
        </Card>
      </div>

      <Card title="Which channels turn into deals" sub="Leads per channel, and how far they got. Sorted by volume.">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-separate border-spacing-0">
            <thead>
              <tr className="text-left text-xs text-muted">
                {["Channel", "Leads", "Contacted", "Site visit", "Closed", "Live"].map((h, i) => (
                  <th key={h} className={`font-medium py-2 border-b border-line ${i ? "text-right px-3" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.channels.map((r) => (
                <tr key={r.source}>
                  <td className="py-2 border-b border-line">{SOURCE[r.source] ?? r.source}</td>
                  <td className="py-2 border-b border-line text-right px-3 font-mono">{r.leads}</td>
                  {[r.contacted, r.siteVisit, r.closed, r.live].map((n, i) => (
                    <td key={i} className="py-2 border-b border-line text-right px-3 font-mono">
                      {n} <span className="text-muted text-xs">{pct(rate(n, r.leads))}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(420px,1fr))] max-sm:grid-cols-1 gap-4">
        <Card title="Outreach per week" sub={`Calls, cold emails, gift baskets and job-post replies · ${totalOutreach} in 8 weeks`} mock={a.outreachIsMock}>
          <BarChart data={a.outreach} unit="touches" />
        </Card>
        <Card title="Live machines" sub="Machines sending data each week, the number that matters most" mock>
          <LineChart data={a.mock.liveMachines} unit="live machines" />
        </Card>
        <Card title="Operator data collected" sub="Hours of operator data per week from live machines" mock>
          <BarChart data={a.mock.dataHours} unit="hours" color="#5FD39A" />
        </Card>
        <Card title="Machine rental pipeline" sub={`Actor Fleet · ${a.rentals.total} customers · ${a.rentals.machinesOut} machine${a.rentals.machinesOut === 1 ? "" : "s"} out on rent`}>
          <ul className="flex flex-col gap-2.5">
            {RENTAL_STAGES.map((s) => {
              const n = a.rentals.counts[s.id] ?? 0;
              return (
                <li key={s.id} className="grid grid-cols-[92px_1fr_40px] items-center gap-3 text-sm">
                  <span className={s.id === "on_rent" ? "text-live font-semibold" : ""}>{s.label}</span>
                  <span className="h-5 bg-ground rounded overflow-hidden">
                    <span className={`block h-full rounded ${s.id === "on_rent" ? "bg-live" : "bg-amber"}`} style={{ width: `${(n / Math.max(a.rentals.total, 1)) * 100}%`, minWidth: n ? 4 : 0 }} />
                  </span>
                  <span className="font-mono text-right">{n}</span>
                </li>
              );
            })}
          </ul>
          <span className="text-xs text-muted">Booking rate: {pct(rate(a.rentals.booked, a.rentals.total))} of rental customers have booked a machine.</span>
        </Card>
      </div>
    </>
  );
}
