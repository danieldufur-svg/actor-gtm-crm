import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getPipeline, type PipelineFilter } from "@/lib/queries";
import { COMPANY_SIZES, CONTACT_MEDIUMS, PROSPECT_CATEGORIES } from "@/lib/outreach";
import { activeFilterCount, filterQuery, parseFilter, toggleValue, type FilterKey } from "@/lib/filters";
import { conversion, formatAgo, STAGE_ORDER } from "@/lib/pipeline";
import { syncPermitsNow } from "@/app/actions";
import { SyncButton } from "@/components/sync-button";
import { PipelineBoard } from "@/components/pipeline-board";
import { NewLeadButton } from "@/components/lead-controls";
import { TEMPERATURES, FITS } from "@/lib/outreach";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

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
  const filter: PipelineFilter = parseFilter(sp, FILTER_OPTIONS);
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

      <FilterBar filter={filter} facets={p.facets} shown={p.shownCount} total={p.totalCount} />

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


const QUALIFIED = [{ id: "yes", label: "Qualified" }, { id: "no", label: "Not qualified" }];

/** Filter groups, in the order they show. Pick several chips in a group to see them together. */
const GROUPS: { key: FilterKey; label: string; options: readonly { id: string; label: string }[] }[] = [
  { key: "source", label: "Lead channel", options: CHANNELS },
  { key: "category", label: "Prospect category", options: PROSPECT_CATEGORIES },
  { key: "medium", label: "Medium of contact", options: CONTACT_MEDIUMS },
  { key: "ctype", label: "Company type", options: TYPE_FILTERS },
  { key: "size", label: "Company size", options: COMPANY_SIZES.map((z) => ({ id: z, label: `${z} people` })) },
  { key: "temp", label: "Temperature", options: TEMPERATURES },
  { key: "fit", label: "Fit", options: FITS },
  { key: "qualified", label: "Qualified", options: QUALIFIED },
];
const FILTER_OPTIONS = Object.fromEntries(GROUPS.map((g) => [g.key, g.options.map((o) => o.id)])) as Record<FilterKey, string[]>;

function FilterBar({ filter, facets, shown, total }: { filter: PipelineFilter; facets: Record<FilterKey, Record<string, number>>; shown: number; total: number }) {
  const href = (next: PipelineFilter) => {
    const s = filterQuery(next);
    return s ? `/?${s}` : "/";
  };
  const chip = (active: boolean, empty = false) =>
    `px-3 h-8 inline-flex items-center rounded-full border text-[13px] ${active ? "bg-brand text-white border-brand" : `bg-card border-line hover:bg-ground ${empty ? "opacity-50" : ""}`}`;
  const n = activeFilterCount(filter);
  return (
    <section className="flex flex-col gap-3" aria-label="Pipeline filters">
      <div className="flex flex-wrap items-baseline gap-3 text-[13px]">
        <span className="text-muted">
          Showing <b className="text-ink font-mono">{shown}</b> of <span className="font-mono">{total}</span> companies.
          {" "}Tap several chips in a row to see them side by side (Walk-in + Cold call); rows narrow each other (Permits + Good fit).
        </span>
        {n > 0 && <Link href="/" className="text-link underline">Clear {n} filter{n === 1 ? "" : "s"}</Link>}
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        {GROUPS.map((g) => {
          const picked = filter[g.key] ?? [];
          return (
            <div key={g.key} className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">{g.label}</span>
              <Link href={href(toggleValue(filter, g.key, null))} className={chip(picked.length === 0)}>All</Link>
              {g.options.map((o) => {
                const on = picked.includes(o.id);
                const count = facets[g.key]?.[o.id] ?? 0;
                return (
                  <Link key={o.id} href={href(toggleValue(filter, g.key, o.id))} aria-pressed={on} className={chip(on, count === 0)}>
                    {on && <span aria-hidden="true" className="mr-1">✓</span>}
                    {o.label} <span className="ml-1.5 font-mono text-[11px] opacity-70">{count}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
