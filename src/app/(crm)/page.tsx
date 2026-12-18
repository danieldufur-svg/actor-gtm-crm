import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getPipeline, type PipelineFilter } from "@/lib/queries";
import { CONTACT_MEDIUMS, PROSPECT_CATEGORIES } from "@/lib/outreach";
import { conversion, formatAgo, STAGE_ORDER } from "@/lib/pipeline";
import { syncPermitsNow } from "@/app/actions";
import { SyncButton } from "@/components/sync-button";
import { PipelineBoard } from "@/components/pipeline-board";
import { NewLeadButton } from "@/components/lead-controls";
import { TEMPERATURES, FITS } from "@/lib/outreach";

type SearchParams = Promise<{ category?: string; medium?: string; source?: string; temp?: string; qualified?: string; ctype?: string; fit?: string }>;

const TYPE_FILTERS = [
  { id: "general_contractor", label: "GC" },
  { id: "subcontractor", label: "Subcontractor" },
  { id: "warehouse", label: "Warehouse" },
  { id: "dealer", label: "Dealer" },
];

const CHANNELS = [
  { id: "website_demo", label: "Website demo" },
  { id: "instagram_ad", label: "Instagram ad" },
  { id: "enr_ad", label: "ENR ads" },
  { id: "enr_top_400", label: "ENR Top 400" },
  { id: "job_posting", label: "Operator job openings" },
  { id: "permit", label: "Permits" },
  { id: "cslb", label: "CSLB" },
  { id: "manual_import", label: "Imports & phone" },
];

export default function PipelinePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-semibold">Demos pipeline</h1>
          <span className="text-sm text-muted">Lead → live · Actor hardware on their machines</span>
        </div>
        <NewLeadButton />
      </header>
      <Suspense fallback={<p className="text-muted">Loading pipeline…</p>}>
        <PipelineData searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PipelineData({ searchParams }: { searchParams: SearchParams }) {
  await connection(); // always fresh: heartbeats change by the minute
  const sp = await searchParams;
  const filter: PipelineFilter = {
    category: PROSPECT_CATEGORIES.some((c) => c.id === sp.category) ? sp.category : undefined,
    medium: CONTACT_MEDIUMS.some((m) => m.id === sp.medium) ? sp.medium : undefined,
    source: CHANNELS.some((c) => c.id === sp.source) ? sp.source : undefined,
    temp: TEMPERATURES.some((t) => t.id === sp.temp) ? sp.temp : undefined,
    qualified: sp.qualified === "yes" || sp.qualified === "no" ? sp.qualified : undefined,
    ctype: TYPE_FILTERS.some((t) => t.id === sp.ctype) ? sp.ctype : undefined,
    fit: FITS.some((f) => f.id === sp.fit) ? sp.fit : undefined,
  };
  const now = new Date();
  const p = await getPipeline(now, filter);
  const f = p.funnel;

  return (
    <>
      {p.hasSample && (
        <p className="text-xs bg-amber-soft rounded-md px-3 py-2 self-start">
          Includes sample data (marked <b>Sample</b>). Add real leads with <b>+ New lead</b> or the <Link href="/import" className="text-link underline">Import leads</Link> page.
        </p>
      )}

      <FilterBar filter={filter} mediumCounts={p.mediumCounts} />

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
        <div className="bg-inverse text-white rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
          <span className="text-xs text-[#C9CBD0]">Operator data · 7d</span>
          <span className="font-mono text-[26px] font-medium text-amber">{Math.round(p.kpis.dataHours7d)} h</span>
          <span className="text-xs text-[#C9CBD0]">across {p.kpis.liveMachines} machines</span>
        </div>
      </section>

      <PipelineBoard cards={STAGE_ORDER.flatMap((st) => p.byStage[st])} kind="demo" />

      <section className="flex flex-wrap gap-4">
        <div className="flex-[3_1_560px] min-w-0 bg-card border border-line rounded-[10px]">
          <div className="flex flex-wrap gap-3 justify-between items-center px-4 py-3.5">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-display text-[17px] font-semibold">Permit signals</h2>
              <span className="text-xs text-muted">SF DBI + San José open data, scored for excavator work · matched to CSLB</span>
            </div>
            <form action={syncPermitsNow}>
              <SyncButton />
            </form>
          </div>
          {p.permits.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted">No permits yet. Press Sync now or run <code>npm run sync:permits</code>.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-separate border-spacing-0">
                <thead>
                  <tr className="text-[11px] tracking-[.06em] uppercase text-muted bg-soft text-left [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-semibold [&>th]:border-b [&>th]:border-line">
                    <th scope="col" className="w-[9%]">Score</th>
                    <th scope="col" className="w-[33%]">Work</th>
                    <th scope="col" className="w-[24%]">Site</th>
                    <th scope="col" className="w-[34%]">Builder</th>
                  </tr>
                </thead>
                <tbody>
                  {p.permits.map((r) => (
                    <tr key={r.id} className="align-top [&>td]:px-3 [&>td]:py-2.5 [&>td]:border-b [&>td]:border-line last:[&>td]:border-b-0">
                      <td>
                        <span
                          className={`inline-block font-mono text-xs px-1.5 py-0.5 rounded ${r.tier === "lead" ? "bg-live-soft text-live" : "bg-amber-soft text-amber-text"}`}
                          title={r.reasons.join(" · ")}
                        >
                          {r.score}
                        </span>
                      </td>
                      <td>
                        <div className="line-clamp-2">{r.description}</div>
                        <div className="text-xs text-muted mt-0.5">{r.reasons.slice(0, 3).join(" · ")}</div>
                      </td>
                      <td>
                        <div>{r.address}</div>
                        <div className="text-xs text-muted mt-0.5">
                          {r.city} · {fmtDate(r.issuedOn)} ·{" "}
                          <a href={r.sourceUrl ?? "#"} className="text-link hover:underline" target="_blank" rel="noreferrer">
                            {r.permitNumber}
                          </a>
                        </div>
                      </td>
                      <td>
                        {r.ownerBuilder ? (
                          <>
                            <div className="text-amber-text">Owner-builder</div>
                            <div className="text-xs text-muted mt-0.5">Find who&apos;s doing the earthwork</div>
                          </>
                        ) : (
                          <>
                            <div>
                              {r.accountId ? (
                                <Link href={`/accounts/${r.accountId}`} className="text-link hover:underline">{r.accountName}</Link>
                              ) : (
                                r.contractorName
                              )}
                            </div>
                            <div className="text-xs text-muted mt-0.5">
                              {r.contractorLicense ? `CSLB ${r.contractorLicense}` : "license not in feed"}
                              {r.classes.length > 0 && ` · ${r.classes.join(", ")}`}
                              {r.accountId ? <span className="text-live"> · in pipeline</span> : r.tier === "watch" ? " · watching" : ""}
                            </div>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex-[2_1_320px] min-w-0 bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-3">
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

function fmtDate(d: string | null) {
  if (!d) return "—";
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function pct(from: number, to: number) {
  const c = conversion(from, to);
  return c === null ? "—" : `${c}% of previous`;
}

function Kpi({ label, value, note, noteClass }: { label: string; value: number; note: string; noteClass?: string }) {
  return (
    <div className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      <span className="font-mono text-[26px] font-medium">{value}</span>
      <span className={`text-xs ${noteClass ?? "text-muted"}`}>{note}</span>
    </div>
  );
}


function FilterBar({ filter, mediumCounts }: { filter: PipelineFilter; mediumCounts: Record<string, number> }) {
  const href = (next: PipelineFilter) => {
    const q = new URLSearchParams();
    if (next.category) q.set("category", next.category);
    if (next.medium) q.set("medium", next.medium);
    if (next.source) q.set("source", next.source);
    if (next.temp) q.set("temp", next.temp);
    if (next.qualified) q.set("qualified", next.qualified);
    if (next.ctype) q.set("ctype", next.ctype);
    if (next.fit) q.set("fit", next.fit);
    const s = q.toString();
    return s ? `/?${s}` : "/";
  };
  const chip = (active: boolean) =>
    `px-3 h-8 inline-flex items-center rounded-full border text-[13px] ${active ? "bg-brand text-white border-brand" : "bg-card border-line hover:bg-ground"}`;
  return (
    <section className="flex flex-wrap gap-x-8 gap-y-3" aria-label="Pipeline filters">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Lead channel</span>
        <Link href={href({ ...filter, source: undefined })} className={chip(!filter.source)}>All</Link>
        {CHANNELS.map((c) => (
          <Link key={c.id} href={href({ ...filter, source: c.id })} className={chip(filter.source === c.id)}>
            {c.label}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Prospect category</span>
        <Link href={href({ ...filter, category: undefined })} className={chip(!filter.category)}>All</Link>
        {PROSPECT_CATEGORIES.map((c) => (
          <Link key={c.id} href={href({ ...filter, category: c.id })} className={chip(filter.category === c.id)}>
            {c.label}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Medium of contact</span>
        <Link href={href({ ...filter, medium: undefined })} className={chip(!filter.medium)}>All</Link>
        {CONTACT_MEDIUMS.map((m) => (
          <Link key={m.id} href={href({ ...filter, medium: m.id })} className={chip(filter.medium === m.id)}>
            {m.label} <span className="ml-1.5 font-mono text-[11px] opacity-70">{mediumCounts[m.id] ?? 0}</span>
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Company type</span>
        <Link href={href({ ...filter, ctype: undefined })} className={chip(!filter.ctype)}>All</Link>
        {TYPE_FILTERS.map((t) => (
          <Link key={t.id} href={href({ ...filter, ctype: t.id })} className={chip(filter.ctype === t.id)}>{t.label}</Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Temperature</span>
        <Link href={href({ ...filter, temp: undefined })} className={chip(!filter.temp)}>All</Link>
        {TEMPERATURES.map((t) => (
          <Link key={t.id} href={href({ ...filter, temp: t.id })} className={chip(filter.temp === t.id)}>{t.label}</Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Fit</span>
        <Link href={href({ ...filter, fit: undefined })} className={chip(!filter.fit)}>All</Link>
        {FITS.map((f) => (
          <Link key={f.id} href={href({ ...filter, fit: f.id })} className={chip(filter.fit === f.id)}>{f.label}</Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Qualified</span>
        <Link href={href({ ...filter, qualified: undefined })} className={chip(!filter.qualified)}>All</Link>
        <Link href={href({ ...filter, qualified: "yes" })} className={chip(filter.qualified === "yes")}>Qualified</Link>
        <Link href={href({ ...filter, qualified: "no" })} className={chip(filter.qualified === "no")}>Not qualified</Link>
      </div>
    </section>
  );
}
