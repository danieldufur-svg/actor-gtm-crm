import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { addJobPostingAction, syncJobsFeedNow } from "@/app/actions";
import { SyncButton } from "@/components/sync-button";
import { isEquipmentOperatorTitle, namesActorMachine } from "@/lib/job-postings";
import { Field, ReachBadge } from "@/components/contact-item";
import { SubmitButton } from "@/components/submit-button";
import { getJobPostings } from "@/lib/queries";
import { isJobPostingType, JOB_POSTING_TYPES, jobTypeLabel } from "@/lib/job-postings";
import { STAGE_LABEL } from "@/lib/pipeline";

type SearchParams = Promise<{ type?: string; kind?: string }>;

const SEARCHES = [
  { label: "Forklift driver jobs, Bay Area", q: "forklift driver jobs bay area" },
  { label: "Heavy equipment operator, Bay Area", q: "heavy equipment operator jobs bay area" },
  { label: "Construction superintendent, Bay Area", q: "construction superintendent jobs bay area" },
  { label: "Grading foreman, Bay Area", q: "grading foreman jobs bay area" },
];

export default function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold">Operator job openings</h1>
        <span className="text-sm text-muted max-w-[760px]">
          A company hiring an equipment operator needs machines run now; one hiring a superintendent is a GC with
          active jobsites. Log the postings you find and reach out through them.
        </span>
      </header>

      <section className="flex flex-wrap gap-2 items-center text-[13px]">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Find postings</span>
        {SEARCHES.map((s) => (
          <a
            key={s.q}
            href={`https://www.google.com/search?q=${encodeURIComponent(s.q)}&ibp=htl;jobs`}
            target="_blank"
            rel="noreferrer"
            className="px-3 h-8 inline-flex items-center rounded-full border border-line bg-white hover:bg-ground"
          >
            {s.label} ↗
          </a>
        ))}
      </section>

      <section className="bg-white border border-line rounded-[10px] px-4 py-3.5 flex flex-wrap gap-3 items-center justify-between" aria-label="Equipment operator jobs feed">
        <div className="flex flex-col gap-0.5 max-w-[720px]">
          <h2 className="font-display text-[17px] font-semibold flex items-center gap-2">
            Equipment operator jobs feed
            {process.env.JOBS_FEED_MODE !== "live" && <span className="text-[10px] uppercase tracking-wide font-semibold bg-amber-soft px-1.5 py-0.5 rounded">Mock</span>}
          </h2>
          <span className="text-xs text-muted">
            Pulls Bay Area excavator, loader and heavy-equipment operator postings from a licensed jobs API (no scraping). Each new
            company lands on the Demos pipeline as a Sourced lead. Forklift jobs and postings outside the Bay Area are skipped.
          </span>
        </div>
        <form action={syncJobsFeedNow}>
          <SyncButton label="Pull operator jobs" />
        </form>
      </section>

      <details className="bg-white border border-line rounded-[10px] px-4 py-3 group">
        <summary className="cursor-pointer text-sm font-semibold list-none flex items-center gap-2">
          <span className="text-lg leading-none group-open:rotate-45 transition-transform">+</span> Log a job opening
        </summary>
        <form action={addJobPostingAction} className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 items-end">
          <Field name="company" label="Company" required />
          <Field name="title" label="Job title" required />
          <label className="flex flex-col gap-1 text-xs text-muted">
            Type
            <select name="type" defaultValue="" className="h-9 rounded-md border border-line bg-white px-2 text-sm text-ink">
              <option value="">Detect from title</option>
              {JOB_POSTING_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </label>
          <Field name="city" label="City" />
          <Field name="url" label="Link to posting" type="url" />
          <Field name="postedOn" label="Posted on" type="date" />
          <label className="flex flex-col gap-1 text-xs text-muted col-span-full">
            Notes (who to contact, how to apply)
            <textarea name="notes" rows={2} className="rounded-md border border-line bg-white px-2 py-1.5 text-sm text-ink" />
          </label>
          <SubmitButton label="Add to CRM" pendingLabel="Adding…" primary />
        </form>
      </details>

      <Suspense fallback={<p className="text-muted">Loading job openings…</p>}>
        <JobsData searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function JobsData({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const type = isJobPostingType(sp.type) ? sp.type : undefined;
  const equipment = sp.kind === "equipment";
  const { postings: all, counts } = await getJobPostings(type);
  const postings = equipment ? all.filter((p) => isEquipmentOperatorTitle(p.title)) : all;
  const equipmentCount = (await getJobPostings()).postings.filter((p) => isEquipmentOperatorTitle(p.title)).length;
  const chip = (active: boolean) =>
    `px-3 h-8 inline-flex items-center rounded-full border text-[13px] ${active ? "bg-brand text-white border-brand" : "bg-white border-line hover:bg-ground"}`;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <>
      <section className="flex flex-wrap gap-2 items-center">
        <span className="text-xs font-semibold tracking-[.06em] uppercase text-muted mr-1">Type</span>
        <Link href="/jobs" className={chip(!type && !equipment)}>All <span className="ml-1.5 font-mono text-[11px] opacity-70">{total}</span></Link>
        {JOB_POSTING_TYPES.map((t) => (
          <Link key={t.id} href={`/jobs?type=${t.id}`} className={chip(type === t.id && !equipment)}>
            {t.label} <span className="ml-1.5 font-mono text-[11px] opacity-70">{counts[t.id] ?? 0}</span>
          </Link>
        ))}
        <Link href="/jobs?kind=equipment" className={chip(equipment)}>
          Equipment operators <span className="ml-1.5 font-mono text-[11px] opacity-70">{equipmentCount}</span>
        </Link>
      </section>

      <div className="bg-white border border-line rounded-[10px] overflow-x-auto">
        {postings.length === 0 ? (
          <p className="p-4 text-sm text-muted">No job openings logged yet. Use the searches above, then add what you find.</p>
        ) : (
          <table className="w-full text-[13px] border-separate border-spacing-0">
            <thead>
              <tr className="text-[11px] tracking-[.06em] uppercase text-muted bg-[#FAF9F6] text-left [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-semibold [&>th]:border-b [&>th]:border-line">
                <th scope="col" className="w-[30%]">Opening</th>
                <th scope="col" className="w-[26%]">Company</th>
                <th scope="col" className="w-[24%]">Outreach</th>
                <th scope="col" className="w-[20%]">Posting</th>
              </tr>
            </thead>
            <tbody>
              {postings.map((p) => {
                const reached = p.contactCount - p.reach.not_contacted;
                return (
                  <tr key={p.id} className="align-top [&>td]:px-4 [&>td]:py-3 [&>td]:border-b [&>td]:border-line last:[&>td]:border-b-0">
                    <td>
                      <div className="font-medium">{p.title}</div>
                      <span className={`inline-block mt-1 text-[11px] px-1.5 py-0.5 rounded ${p.type === "operator" ? "bg-amber-soft text-[#7A5600]" : "bg-[#E7EEFB] text-[#1E3F94]"}`}>
                        {jobTypeLabel(p.type)}
                      </span>
                      {namesActorMachine(p.title) && (
                        <span className="inline-block mt-1 ml-1 text-[11px] px-1.5 py-0.5 rounded bg-live-soft text-live">Actor machine</span>
                      )}
                      {p.notes && <div className="text-xs text-muted mt-1">{p.notes}</div>}
                    </td>
                    <td>
                      <Link href={`/accounts/${p.accountId}`} className="text-link hover:underline font-medium">{p.accountName}</Link>
                      <div className="text-xs text-muted mt-0.5">{[p.city, STAGE_LABEL[p.stage]].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td>
                      {p.contactCount === 0 ? (
                        <div className="flex flex-col gap-1">
                          <ReachBadge reach="not_contacted" />
                          <Link href={`/accounts/${p.accountId}`} className="text-xs text-link hover:underline">Add the hiring contact →</Link>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <ReachBadge reach={p.reach.talked ? "talked" : reached ? "reached_out" : "not_contacted"} />
                          <span className="text-xs text-muted">{reached} of {p.contactCount} people reached</span>
                        </div>
                      )}
                    </td>
                    <td>
                      {p.url ? (
                        <a href={p.url} target="_blank" rel="noreferrer" className="text-link hover:underline">{p.board ?? "Open posting"} ↗</a>
                      ) : (
                        <span className="text-muted">{p.board ?? "No link"}</span>
                      )}
                      <div className="text-xs text-muted mt-0.5">{p.postedOn ? `Posted ${p.postedOn}` : `Logged ${p.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
